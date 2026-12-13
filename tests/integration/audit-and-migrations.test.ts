import { randomUUID } from "node:crypto";
import { afterAll, describe, expect, it } from "vitest";
import { deleteApp, initializeApp } from "firebase-admin/app";
import { getFirestore } from "firebase-admin/firestore";
import { assertEmulatorOnly, emulatorProjectId } from "@/lib/firebase/emulator-safety";
import { appendAuditLog } from "@/server/repositories/audit-logs";
import { runMigration } from "@/server/db/migrations/runner";

assertEmulatorOnly({ projectId: emulatorProjectId, firestoreHost: process.env.FIRESTORE_EMULATOR_HOST });
const app = initializeApp({ projectId: emulatorProjectId }, "audit-migration-integration");
const database = getFirestore(app);

afterAll(async () => deleteApp(app));

describe("audit and migration foundation", () => {
  it("appends a sanitized audit event in the caller transaction", async () => {
    const requestId = randomUUID();
    const eventId = await database.runTransaction(async (transaction) => appendAuditLog(transaction, {
      actorId: "integration-test", actorType: "system", action: "test.database.write", resourceType: "test", resourceId: null, requestId,
      changeSummary: { changedFields: ["status"] }, metadata: { testRun: "emulator" },
    }));
    const reference = database.collection("auditLogs").doc(eventId);
    const event = (await reference.get()).data();
    expect(event?.requestId).toBe(requestId);
    expect(event?.timestamp.toDate()).toBeInstanceOf(Date);
    expect(event?.changeSummary).toEqual({ changedFields: ["status"] });
    await reference.delete();
  });

  it("supports dry run, checkpoints, idempotent completion, and exclusive leases", async () => {
    const migrationId = `IT_${randomUUID().replaceAll("-", "").slice(0, 20).toUpperCase()}`;
    const effect = database.collection("migrationTestRuns").doc(migrationId);
    let upCalls = 0;
    const migration = {
      id: migrationId, version: 1, description: "Integration-only migration runner check",
      up: async ({ database: migrationDb, saveCheckpoint }: { database: typeof database; saveCheckpoint: (value: string | null) => Promise<void> }) => {
        upCalls += 1;
        await migrationDb.runTransaction(async (transaction) => {
          const snapshot = await transaction.get(effect);
          if (!snapshot.exists) transaction.create(effect, { runs: 1 });
        });
        await saveCheckpoint("complete");
      },
    };

    expect(await runMigration(database, migration, { dryRun: true })).toMatchObject({ status: "planned", wroteData: false });
    expect(upCalls).toBe(0);
    expect(await runMigration(database, migration)).toMatchObject({ status: "completed", wroteData: true });
    expect(await runMigration(database, migration)).toMatchObject({ status: "already_completed", wroteData: false });
    expect(upCalls).toBe(1);
    expect((await effect.get()).data()?.runs).toBe(1);

    const leasedId = `IT_${randomUUID().replaceAll("-", "").slice(0, 20).toUpperCase()}`;
    let signalEntered!: () => void;
    let releaseWork!: () => void;
    const entered = new Promise<void>((resolve) => { signalEntered = resolve; });
    const gate = new Promise<void>((resolve) => { releaseWork = resolve; });
    const leasedMigration = { ...migration, id: leasedId, up: async () => { signalEntered(); await gate; } };
    const first = runMigration(database, leasedMigration);
    await entered;
    await expect(runMigration(database, leasedMigration)).rejects.toMatchObject({ code: "LEASE_HELD" });
    releaseWork();
    await first;

    await Promise.all([
      database.collection("migrations").doc(migrationId).delete(),
      database.collection("migrations").doc(leasedId).delete(),
      effect.delete(),
    ]);
  }, 60_000);
});
