import "server-only";
import { randomUUID } from "node:crypto";
import { FieldValue } from "firebase-admin/firestore";
import { AppError } from "@/lib/api/errors";
import { getAdminAuth } from "@/lib/firebase/auth-admin";
import { assertEmulatorOnly, emulatorProjectId } from "@/lib/firebase/emulator-safety";
import { getServerEnv } from "@/config/env";
import { getDatabase } from "@/server/db/firestore";
import { adminUserDocumentSchema } from "@/server/db/schemas/admin";
import { appendAuditLog } from "@/server/repositories/audit-logs";
import { hashPassword } from "@/server/security/password";
import { initializeDefaultRoles } from "@/server/services/admin-roles";

export async function bootstrapEmulatorSuperAdmin(emailInput: string, displayNameInput: string, password: string, confirmExisting: boolean): Promise<{ uid: string; alreadyProvisioned: boolean }> {
  const env = getServerEnv();
  if (env.NODE_ENV === "production") throw new AppError("EMULATOR_ONLY", "Super Admin bootstrap is emulator-only in this phase", 403);
  assertEmulatorOnly({ projectId: process.env.GCLOUD_PROJECT ?? process.env.GOOGLE_CLOUD_PROJECT ?? emulatorProjectId, firestoreHost: env.FIRESTORE_EMULATOR_HOST, authHost: env.FIREBASE_AUTH_EMULATOR_HOST });
  if (env.FIREBASE_PROJECT_ID && env.FIREBASE_PROJECT_ID !== emulatorProjectId) throw new AppError("EMULATOR_ONLY", "Firebase project is not the demo emulator project", 403);
  const email = emailInput.trim().normalize("NFKC");
  const normalizedEmail = email.toLowerCase();
  const displayName = displayNameInput.trim();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254 || !displayName || displayName.length > 120 || password.length < 12 || password.length > 256) {
    throw new AppError("VALIDATION_ERROR", "Provide a valid email, display name and password of at least 12 characters", 400);
  }
  await initializeDefaultRoles("system-bootstrap");
  const auth = getAdminAuth();
  const db = getDatabase();
  let user = await auth.getUserByEmail(email).catch((error: unknown) => {
    const code = error && typeof error === "object" && "code" in error ? String(error.code) : "";
    if (code === "auth/user-not-found") return null;
    throw new AppError("AUTH_PROVIDER_ERROR", "Unable to inspect the Firebase identity", 502);
  });
  let createdByThisRun = false;
  if (!user) {
    user = await auth.createUser({ email, displayName, password, emailVerified: true, disabled: false });
    createdByThisRun = true;
  } else if (!confirmExisting) {
    const existingProfile = await db.collection("adminUsers").doc(user.uid).get();
    const parsedProfile = existingProfile.exists ? adminUserDocumentSchema.safeParse(existingProfile.data()) : null;
    if (parsedProfile?.success && parsedProfile.data.status === "active" && parsedProfile.data.roleIds.includes("super-admin")) {
      return { uid: user.uid, alreadyProvisioned: true };
    }
    throw new AppError("EXPLICIT_CONFIRMATION_REQUIRED", "This Firebase identity already exists. Rerun and confirm deliberate linking.", 409);
  }
  const profileRef = db.collection("adminUsers").doc(user.uid);
  try {
    const existing = await profileRef.get();
    if (existing.exists) {
      const profile = adminUserDocumentSchema.safeParse(existing.data());
      if (profile.success && profile.data.status === "active" && profile.data.roleIds.includes("super-admin")) return { uid: user.uid, alreadyProvisioned: true };
      if (!confirmExisting) throw new AppError("EXPLICIT_CONFIRMATION_REQUIRED", "An administrator profile already exists; explicit confirmation is required to link or elevate it", 409);
    }
    if (!user.emailVerified || user.disabled) throw new AppError("VALIDATION_ERROR", "The linked Firebase identity must be enabled and email-verified", 400);
    await db.runTransaction(async (transaction) => {
      const [profileSnapshot, roleSnapshot] = await Promise.all([
        transaction.get(profileRef),
        transaction.get(db.collection("roles").doc("super-admin")),
      ]);
      if (!roleSnapshot.exists) throw new AppError("DATA_INTEGRITY_ERROR", "The protected Super Admin role is missing", 500);
      const current = profileSnapshot.exists ? adminUserDocumentSchema.parse(profileSnapshot.data()) : null;
      const now = FieldValue.serverTimestamp();
      if (current) transaction.update(profileRef, { email, normalizedEmail, displayName, status: "active", roleIds: [...new Set([...current.roleIds, "super-admin"])], securityVersion: current.securityVersion + 1, passwordHash: hashPassword(password), updatedAt: now, updatedBy: "system-bootstrap" });
      else transaction.create(profileRef, { schemaVersion: 1, authUid: user.uid, email, normalizedEmail, displayName, status: "active", roleIds: ["super-admin"], lastLoginAt: null, securityVersion: 1, passwordHash: hashPassword(password), createdAt: now, updatedAt: now, createdBy: "system-bootstrap", updatedBy: "system-bootstrap" });
      appendAuditLog(transaction, { actorId: "system-bootstrap", actorType: "system", action: "admin.super_admin.bootstrapped", resourceType: "adminUser", resourceId: user.uid, requestId: randomUUID(), changeSummary: { changedFields: ["status", "roleIds"] }, metadata: { project: emulatorProjectId } });
    });
    return { uid: user.uid, alreadyProvisioned: false };
  } catch (error) {
    if (createdByThisRun) await auth.deleteUser(user.uid).catch(() => undefined);
    throw error;
  }
}
