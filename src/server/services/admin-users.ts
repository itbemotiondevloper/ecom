import "server-only";
import { randomBytes } from "node:crypto";
import { FieldValue, type Transaction } from "firebase-admin/firestore";
import { AppError } from "@/lib/api/errors";
import { getAdminAuth } from "@/lib/firebase/auth-admin";
import { getServerEnv } from "@/config/env";
import { getDatabase } from "@/server/db/firestore";
import { adminRoleDocumentSchema, adminUserDocumentSchema, adminUserInviteSchema, type adminUserPatchSchema } from "@/server/db/schemas/admin";
import { queryPage } from "@/server/db/pagination";
import { appendAuditLog } from "@/server/repositories/audit-logs";
import { canDelegatePermissions, permissionKeys } from "@/server/security/permissions";
import type { CurrentAdmin } from "@/server/services/admin-auth";
import type { z } from "zod";

type InviteInput = z.infer<typeof adminUserInviteSchema>;
type PatchInput = z.infer<typeof adminUserPatchSchema>;

async function transactionActor(transaction: Transaction, actor: CurrentAdmin, required: string) {
  const snapshot = await transaction.get(getDatabase().collection("adminUsers").doc(actor.uid));
  const parsed = snapshot.exists ? adminUserDocumentSchema.safeParse(snapshot.data()) : null;
  if (!parsed?.success || parsed.data.status !== "active" || parsed.data.securityVersion !== actor.securityVersion) throw new AppError("UNAUTHENTICATED", "Authentication is required", 401);
  const roleSnapshots = await Promise.all(parsed.data.roleIds.map((id) => transaction.get(getDatabase().collection("roles").doc(id))));
  const roles = roleSnapshots.flatMap((item) => item.exists ? [adminRoleDocumentSchema.safeParse(item.data())] : []);
  if (roles.some((item) => !item.success)) throw new AppError("FORBIDDEN", "Authorization could not be verified", 403);
  const active = roles.flatMap((item) => item.success && item.data.status === "active" ? [item.data] : []);
  const isSuperAdmin = active.some((role) => role.isSystemRole && role.slug === "super-admin");
  const permissions = new Set<string>(isSuperAdmin ? permissionKeys : active.flatMap((role) => role.permissionKeys));
  if (!isSuperAdmin && !permissions.has(required)) throw new AppError("FORBIDDEN", "You do not have permission to perform this action", 403);
  return { permissions, isSuperAdmin };
}

async function roleRecords(transaction: Transaction, roleIds: readonly string[]) {
  const snapshots = await Promise.all(roleIds.map((id) => transaction.get(getDatabase().collection("roles").doc(id))));
  const records = snapshots.map((snapshot) => snapshot.exists ? adminRoleDocumentSchema.safeParse(snapshot.data()) : null);
  if (records.some((record) => !record?.success || record.data.status !== "active")) throw new AppError("VALIDATION_ERROR", "One or more selected roles are unavailable", 400);
  return records.flatMap((record) => record?.success ? [record.data] : []);
}

function ensureDelegation(actor: Awaited<ReturnType<typeof transactionActor>>, roles: Awaited<ReturnType<typeof roleRecords>>) {
  if (roles.some((role) => role.isSystemRole) && !actor.isSuperAdmin) throw new AppError("FORBIDDEN", "Only a Super Admin may assign system roles", 403);
  const granted = roles.flatMap((role) => role.permissionKeys);
  if (!canDelegatePermissions(actor.permissions, granted, actor.isSuperAdmin)) throw new AppError("FORBIDDEN", "You cannot delegate permissions you do not hold", 403);
}

async function effectiveTarget(transaction: Transaction, profile: z.infer<typeof adminUserDocumentSchema>) {
  const roles = await roleRecords(transaction, profile.roleIds);
  const isSuperAdmin = roles.some((role) => role.isSystemRole && role.slug === "super-admin");
  return { roles, isSuperAdmin, permissions: new Set<string>(isSuperAdmin ? permissionKeys : roles.flatMap((role) => role.permissionKeys)) };
}

async function protectMorePrivilegedTarget(actor: Awaited<ReturnType<typeof transactionActor>>, target: Awaited<ReturnType<typeof effectiveTarget>>) {
  if (!actor.isSuperAdmin && (target.isSuperAdmin || [...target.permissions].some((permission) => !actor.permissions.has(permission)))) {
    throw new AppError("FORBIDDEN", "You cannot modify an administrator with greater access", 403);
  }
}

export interface AdminListOptions { limit: number; cursor?: string; status?: string; roleId?: string; email?: string; from?: string; to?: string; }

export async function listAdministrators(options: AdminListOptions) {
  const filters = [];
  if (options.status) filters.push({ field: "status", operator: "==" as const, value: options.status });
  if (options.roleId) filters.push({ field: "roleIds", operator: "array-contains" as const, value: options.roleId });
  if (options.email) filters.push({ field: "normalizedEmail", operator: "==" as const, value: options.email.toLowerCase() });
  if (options.from) { const date = new Date(options.from); const timestamp = Math.floor(date.getTime() / 1000); filters.push({ field: "createdAt", operator: ">=" as const, value: { seconds: timestamp, nanoseconds: (date.getTime() % 1000) * 1_000_000 } }); }
  if (options.to) { const date = new Date(options.to); const timestamp = Math.floor(date.getTime() / 1000); filters.push({ field: "createdAt", operator: "<=" as const, value: { seconds: timestamp, nanoseconds: (date.getTime() % 1000) * 1_000_000 } }); }
  const result = await queryPage(getDatabase().collection("adminUsers"), adminUserDocumentSchema, {
    limit: options.limit, cursor: options.cursor, sortField: "createdAt", direction: "desc",
    allowedSortFields: ["createdAt"], allowedFilters: ["status", "roleIds", "normalizedEmail", "createdAt"], filters,
  });
  const items = await Promise.all(result.items.map(async ({ id, data }) => {
    const roles = await Promise.all(data.roleIds.map(async (roleId) => {
      const role = await getDatabase().collection("roles").doc(roleId).get();
      return role.exists ? { id: roleId, name: String(role.data()?.name ?? "Unavailable") } : { id: roleId, name: "Unavailable" };
    }));
    return { id, authUid: data.authUid, email: data.email, displayName: data.displayName, phoneNumber: data.phoneNumber ?? null, status: data.status, roles, roleIds: data.roleIds, lastLoginAt: data.lastLoginAt?.toDate().toISOString() ?? null, createdAt: data.createdAt.toDate().toISOString(), updatedAt: data.updatedAt.toDate().toISOString(), securityVersion: data.securityVersion };
  }));
  return { items, nextCursor: result.nextCursor };
}

export async function getAdministrator(id: string) {
  const snapshot = await getDatabase().collection("adminUsers").doc(id).get();
  if (!snapshot.exists) throw new AppError("NOT_FOUND", "Administrator was not found", 404);
  const parsed = adminUserDocumentSchema.safeParse(snapshot.data());
  if (!parsed.success) throw new AppError("DATA_INTEGRITY_ERROR", "Stored administrator data is invalid", 500);
  const roles = await Promise.all(parsed.data.roleIds.map(async (roleId) => {
    const role = await getDatabase().collection("roles").doc(roleId).get();
    return role.exists ? { id: roleId, name: String(role.data()?.name ?? "Unavailable") } : { id: roleId, name: "Unavailable" };
  }));
  const user = await getAdminAuth().getUser(id);
  return { id, authUid: parsed.data.authUid, email: parsed.data.email, emailVerified: user.emailVerified, displayName: parsed.data.displayName, phoneNumber: parsed.data.phoneNumber ?? null, status: parsed.data.status, roles, roleIds: parsed.data.roleIds, lastLoginAt: parsed.data.lastLoginAt?.toDate().toISOString() ?? null, createdAt: parsed.data.createdAt.toDate().toISOString(), updatedAt: parsed.data.updatedAt.toDate().toISOString(), securityVersion: parsed.data.securityVersion };
}

export async function inviteAdministrator(actor: CurrentAdmin, input: InviteInput, requestId: string) {
  const email = input.email.normalize("NFKC").trim();
  const normalizedEmail = email.toLowerCase();
  const auth = getAdminAuth();
  const db = getDatabase();
  let firebaseUser;
  try {
    firebaseUser = await auth.createUser({ email, displayName: input.displayName, password: randomBytes(48).toString("base64url"), emailVerified: false, disabled: false });
  } catch (error) {
    const code = error && typeof error === "object" && "code" in error ? String(error.code) : "";
    if (code === "auth/email-already-exists") throw new AppError("CONFLICT", "This email already belongs to a Firebase identity", 409);
    throw new AppError("AUTH_PROVIDER_ERROR", "Unable to create the administrator identity", 502);
  }
  try {
    const actionCodeSettings = { url: `${getServerEnv().APP_URL}/admin/login`, handleCodeInApp: false };
    const [passwordResetLink, emailVerificationLink] = await Promise.all([
      auth.generatePasswordResetLink(email, actionCodeSettings),
      auth.generateEmailVerificationLink(email, actionCodeSettings),
    ]);
    const profileRef = db.collection("adminUsers").doc(firebaseUser.uid);
    await db.runTransaction(async (transaction) => {
      const authz = await transactionActor(transaction, actor, "admin_users.create");
      if (input.roleIds.length > 0 && (!authz.isSuperAdmin && !authz.permissions.has("admin_users.assign_roles"))) throw new AppError("FORBIDDEN", "You cannot assign administrator roles", 403);
      const [profileSnapshot, roles] = await Promise.all([
        transaction.get(profileRef),
        roleRecords(transaction, input.roleIds),
      ]);
      if (profileSnapshot.exists) throw new AppError("CONFLICT", "Administrator profile already exists", 409);
      ensureDelegation(authz, roles);
      transaction.create(profileRef, {
        schemaVersion: 1, authUid: firebaseUser.uid, email, normalizedEmail, displayName: input.displayName, status: "invited", roleIds: input.roleIds,
        lastLoginAt: null, securityVersion: 1, createdAt: FieldValue.serverTimestamp(), updatedAt: FieldValue.serverTimestamp(), createdBy: actor.uid, updatedBy: actor.uid,
      });
      appendAuditLog(transaction, { actorId: actor.uid, actorType: "admin", action: "admin.user.invited", resourceType: "adminUser", resourceId: firebaseUser.uid, requestId, changeSummary: { changedFields: ["email", "displayName", "status", "roleIds"] }, metadata: { status: "invited", roleCount: input.roleIds.length } });
    });
    return { user: await getAdministrator(firebaseUser.uid), invitation: { emailVerificationLink, passwordResetLink } };
  } catch (error) {
    await auth.deleteUser(firebaseUser.uid).catch(() => undefined);
    throw error;
  }
}

export async function updateAdministrator(actor: CurrentAdmin, id: string, input: PatchInput, requestId: string) {
  if (actor.uid === id) {
    // Self-service profile edits are allowed; authorization metadata is intentionally excluded from this DTO.
  }
  const ref = getDatabase().collection("adminUsers").doc(id);
  await getDatabase().runTransaction(async (transaction) => {
    const authz = await transactionActor(transaction, actor, "admin_users.update");
    const snapshot = await transaction.get(ref);
    if (!snapshot.exists) throw new AppError("NOT_FOUND", "Administrator was not found", 404);
    const current = adminUserDocumentSchema.parse(snapshot.data());
    await protectMorePrivilegedTarget(authz, await effectiveTarget(transaction, current));
    transaction.update(ref, { ...input, updatedAt: FieldValue.serverTimestamp(), updatedBy: actor.uid });
    appendAuditLog(transaction, { actorId: actor.uid, actorType: "admin", action: "admin.user.updated", resourceType: "adminUser", resourceId: id, requestId, changeSummary: { changedFields: Object.keys(input) }, metadata: {} });
  });
  return getAdministrator(id);
}

export async function assignAdministratorRoles(actor: CurrentAdmin, id: string, roleIds: string[], requestId: string) {
  if (id === actor.uid) throw new AppError("FORBIDDEN", "Administrators cannot change their own role assignments", 403);
  const ref = getDatabase().collection("adminUsers").doc(id);
  await getDatabase().runTransaction(async (transaction) => {
    const authz = await transactionActor(transaction, actor, "admin_users.assign_roles");
    const snapshot = await transaction.get(ref);
    if (!snapshot.exists) throw new AppError("NOT_FOUND", "Administrator was not found", 404);
    const current = adminUserDocumentSchema.parse(snapshot.data());
    await protectMorePrivilegedTarget(authz, await effectiveTarget(transaction, current));
    const [rolesToGrant, currentRoles] = await Promise.all([roleRecords(transaction, roleIds), roleRecords(transaction, current.roleIds)]);
    ensureDelegation(authz, rolesToGrant);
    const keepSuperAdmin = rolesToGrant.some((role) => role.slug === "super-admin" && role.isSystemRole);
    const currentlySuperAdmin = currentRoles.some((role) => role.slug === "super-admin" && role.isSystemRole);
    if (currentlySuperAdmin && current.status === "active" && !keepSuperAdmin) {
      const remaining = await transaction.get(getDatabase().collection("adminUsers").where("status", "==", "active").where("roleIds", "array-contains", "super-admin").limit(2));
      if (remaining.size <= 1) throw new AppError("CONFLICT", "The last active Super Admin cannot lose administrative access", 409);
    }
    transaction.update(ref, { roleIds, securityVersion: current.securityVersion + 1, updatedAt: FieldValue.serverTimestamp(), updatedBy: actor.uid });
    appendAuditLog(transaction, { actorId: actor.uid, actorType: "admin", action: "admin.user.roles_changed", resourceType: "adminUser", resourceId: id, requestId, changeSummary: { changedFields: ["roleIds", "securityVersion"] }, metadata: { roleCount: roleIds.length } });
  });
  return getAdministrator(id);
}

export async function updateAdministratorStatus(actor: CurrentAdmin, id: string, status: "invited" | "active" | "suspended" | "disabled", requestId: string) {
  if (id === actor.uid) throw new AppError("FORBIDDEN", "You cannot change your own administrative status", 403);
  const auth = getAdminAuth();
  const ref = getDatabase().collection("adminUsers").doc(id);
  if (status === "active") {
    const user = await auth.getUser(id).catch(() => null);
    if (!user?.emailVerified || user.disabled) throw new AppError("CONFLICT", "Verify the account email before activating this administrator", 409);
  }
  await getDatabase().runTransaction(async (transaction) => {
    const authz = await transactionActor(transaction, actor, status === "active" || status === "invited" ? "admin_users.update" : "admin_users.suspend");
    const snapshot = await transaction.get(ref);
    if (!snapshot.exists) throw new AppError("NOT_FOUND", "Administrator was not found", 404);
    const current = adminUserDocumentSchema.parse(snapshot.data());
    await protectMorePrivilegedTarget(authz, await effectiveTarget(transaction, current));
    const targetRoles = await roleRecords(transaction, current.roleIds);
    const isTargetSuperAdmin = targetRoles.some((role) => role.isSystemRole && role.slug === "super-admin");
    if (isTargetSuperAdmin && current.status === "active" && status !== "active") {
      const remaining = await transaction.get(getDatabase().collection("adminUsers").where("status", "==", "active").where("roleIds", "array-contains", "super-admin").limit(2));
      if (remaining.size <= 1) throw new AppError("CONFLICT", "The last active Super Admin cannot be suspended or disabled", 409);
    }
    const securityVersion = status === current.status ? current.securityVersion : current.securityVersion + 1;
    transaction.update(ref, { status, securityVersion, updatedAt: FieldValue.serverTimestamp(), updatedBy: actor.uid });
    appendAuditLog(transaction, { actorId: actor.uid, actorType: "admin", action: "admin.user.status_changed", resourceType: "adminUser", resourceId: id, requestId, changeSummary: { changedFields: ["status", "securityVersion"] }, metadata: { from: current.status, to: status } });
  });
  return getAdministrator(id);
}

export async function revokeAdministratorSessions(actor: CurrentAdmin, id: string, requestId: string): Promise<void> {
  if (id === actor.uid) throw new AppError("FORBIDDEN", "Use logout to end your current session", 403);
  const ref = getDatabase().collection("adminUsers").doc(id);
  await getDatabase().runTransaction(async (transaction) => {
    const authz = await transactionActor(transaction, actor, "admin_users.revoke_sessions");
    const snapshot = await transaction.get(ref);
    if (!snapshot.exists) throw new AppError("NOT_FOUND", "Administrator was not found", 404);
    const current = adminUserDocumentSchema.parse(snapshot.data());
    await protectMorePrivilegedTarget(authz, await effectiveTarget(transaction, current));
    transaction.update(ref, { securityVersion: current.securityVersion + 1, updatedAt: FieldValue.serverTimestamp(), updatedBy: actor.uid });
    appendAuditLog(transaction, { actorId: actor.uid, actorType: "admin", action: "admin.user.sessions_revoked", resourceType: "adminUser", resourceId: id, requestId, changeSummary: { changedFields: ["securityVersion"] }, metadata: {} });
  });
}
