import "server-only";
import { randomUUID } from "node:crypto";
import { FieldValue, Timestamp, type Firestore } from "firebase-admin/firestore";
import { migrationDocumentSchema } from "@/server/db/schemas/operations";
import { DatabaseConflictError } from "@/server/db/errors";

export interface DatabaseMigrationContext {
  database: Firestore;
  dryRun: false;
  checkpoint: string | null;
  saveCheckpoint: (checkpoint: string | null) => Promise<void>;
}

export interface DatabaseMigration {
  id: string;
  version: number;
  description: string;
  up: (context: DatabaseMigrationContext) => Promise<void>;
}

export interface MigrationRunOptions {
  dryRun?: boolean;
  leaseDurationMs?: number;
}

const migrationIdPattern = /^[A-Z0-9][A-Z0-9_-]{2,100}$/;
const defaultLeaseDurationMs = 60_000;

export async function runMigration(database: Firestore, migration: DatabaseMigration, options: MigrationRunOptions = {}) {
  if (!migrationIdPattern.test(migration.id)) throw new Error("Migration ID must be stable, uppercase, and versioned");
  if (!Number.isSafeInteger(migration.version) || migration.version < 1) throw new Error("Migration version must be a positive integer");
  if (!migration.description.trim() || migration.description.length > 300) throw new Error("Migration description must contain 1–300 characters");
  const leaseDurationMs = options.leaseDurationMs ?? defaultLeaseDurationMs;
  if (!Number.isSafeInteger(leaseDurationMs) || leaseDurationMs < 10_000 || leaseDurationMs > 3_600_000) throw new Error("Migration lease must be between 10 seconds and 1 hour");

  const reference = database.collection("migrations").doc(migration.id);
  if (options.dryRun) {
    const snapshot = await reference.get();
    const current = snapshot.exists ? migrationDocumentSchema.parse(snapshot.data()) : null;
    return { migrationId: migration.id, status: current?.status === "completed" ? "already_completed" as const : "planned" as const, wroteData: false };
  }

  const leaseOwner = randomUUID();
  const acquired = await database.runTransaction(async (transaction) => {
    const snapshot = await transaction.get(reference);
    const existing = snapshot.exists ? migrationDocumentSchema.parse(snapshot.data()) : null;
    if (existing?.status === "completed") return { complete: true as const, checkpoint: existing.checkpoint };
    if (existing?.status === "running" && existing.leaseExpiresAt && existing.leaseExpiresAt.toMillis() > Date.now()) {
      throw new DatabaseConflictError("Migration is already leased by another runner", "LEASE_HELD");
    }
    const nextAttempt = (existing?.attempt ?? 0) + 1;
    transaction.set(reference, {
      schemaVersion: 1,
      migrationId: migration.id,
      version: migration.version,
      description: migration.description,
      status: "running",
      attempt: nextAttempt,
      createdAt: existing?.createdAt ?? FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp(),
      startedAt: FieldValue.serverTimestamp(),
      completedAt: FieldValue.delete(),
      checkpoint: existing?.checkpoint ?? null,
      leaseOwner,
      leaseExpiresAt: Timestamp.fromMillis(Date.now() + leaseDurationMs),
      failureCode: FieldValue.delete(),
    }, { merge: true });
    return { complete: false as const, checkpoint: existing?.checkpoint ?? null };
  });
  if (acquired.complete) return { migrationId: migration.id, status: "already_completed" as const, wroteData: false };

  const saveCheckpoint = async (checkpoint: string | null) => {
    if (checkpoint !== null && checkpoint.length > 500) throw new Error("Migration checkpoint exceeds 500 characters");
    await database.runTransaction(async (transaction) => {
      const snapshot = await transaction.get(reference);
      const current = snapshot.exists ? migrationDocumentSchema.parse(snapshot.data()) : null;
      if (!current || current.status !== "running" || current.leaseOwner !== leaseOwner) throw new DatabaseConflictError("Migration lease was lost", "LEASE_HELD");
      transaction.update(reference, { checkpoint, updatedAt: FieldValue.serverTimestamp(), leaseExpiresAt: Timestamp.fromMillis(Date.now() + leaseDurationMs) });
    });
  };

  try {
    await migration.up({ database, dryRun: false, checkpoint: acquired.checkpoint, saveCheckpoint });
    await database.runTransaction(async (transaction) => {
      const snapshot = await transaction.get(reference);
      const current = snapshot.exists ? migrationDocumentSchema.parse(snapshot.data()) : null;
      if (!current || current.status !== "running" || current.leaseOwner !== leaseOwner) throw new DatabaseConflictError("Migration lease was lost before completion", "LEASE_HELD");
      transaction.update(reference, { status: "completed", completedAt: FieldValue.serverTimestamp(), updatedAt: FieldValue.serverTimestamp(), leaseOwner: FieldValue.delete(), leaseExpiresAt: FieldValue.delete(), failureCode: FieldValue.delete() });
    });
    return { migrationId: migration.id, status: "completed" as const, wroteData: true };
  } catch (error) {
    await database.runTransaction(async (transaction) => {
      const snapshot = await transaction.get(reference);
      const current = snapshot.exists ? migrationDocumentSchema.parse(snapshot.data()) : null;
      if (current?.status === "running" && current.leaseOwner === leaseOwner) {
        transaction.update(reference, { status: "failed", failureCode: "MIGRATION_FAILED", updatedAt: FieldValue.serverTimestamp(), leaseOwner: FieldValue.delete(), leaseExpiresAt: FieldValue.delete() });
      }
    });
    throw error;
  }
}

export async function runMigrations(database: Firestore, migrations: readonly DatabaseMigration[], options: MigrationRunOptions = {}) {
  const ids = migrations.map((migration) => migration.id);
  if (new Set(ids).size !== ids.length) throw new Error("Migration registry contains duplicate IDs");
  const results = [];
  for (const migration of migrations) results.push(await runMigration(database, migration, options));
  return results;
}
