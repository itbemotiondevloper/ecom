import { afterEach, describe, expect, it } from "vitest";
import { getAdminAuth } from "@/lib/firebase/auth-admin";
import { bootstrapEmulatorSuperAdmin } from "@/server/services/admin-bootstrap";
import { establishAdminSession, getCurrentAdminFromCookie } from "@/server/services/admin-auth";
import { getDatabase } from "@/server/db/firestore";

const email = `phase03-${crypto.randomUUID()}@example.test`;
const password = "Local-Emulator-Only-Password-9021!";
let uid: string | undefined;

afterEach(async () => {
  if (!uid) return;
  const db = getDatabase();
  const sessions = await db.collection("adminSessions").where("uid", "==", uid).get();
  const batch = db.batch();
  sessions.docs.forEach((session) => batch.delete(session.ref));
  batch.delete(db.collection("adminUsers").doc(uid!));
  await batch.commit();
  await getAdminAuth().deleteUser(uid!).catch(() => undefined);
  uid = undefined;
});

describe("administrator emulator authentication", () => {
  it("bootstraps a protected Super Admin, exchanges credentials, and validates its session", async () => {
    const provisioned = await bootstrapEmulatorSuperAdmin(email, "Phase 03 Test Admin", password, false);
    uid = provisioned.uid;
    expect(provisioned.alreadyProvisioned).toBe(false);
    expect(await bootstrapEmulatorSuperAdmin(email, "Phase 03 Test Admin", password, false)).toMatchObject({ uid, alreadyProvisioned: true });

    const session = await establishAdminSession(email, password, crypto.randomUUID());
    expect(session.admin.uid).toBe(uid);
    const current = await getCurrentAdminFromCookie(session.cookie);
    expect(current?.isSuperAdmin).toBe(true);
    expect(current?.permissions.has("admin_users.assign_roles")).toBe(true);
  });
});
