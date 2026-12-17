import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { FieldValue, Timestamp } from "firebase-admin/firestore";
import type { NextRequest } from "next/server";
import { getServerEnv } from "@/config/env";
import { AppError } from "@/lib/api/errors";
import { getDatabase } from "@/server/db/firestore";
import { adminRoleDocumentSchema, adminSessionDocumentSchema, adminUserDocumentSchema } from "@/server/db/schemas/admin";
import { appendAuditLog } from "@/server/repositories/audit-logs";
import { verifyPassword } from "@/server/security/password";
import { permissionKeys, type PermissionKey } from "@/server/security/permissions";

const systemActor = "system-auth";

export interface CurrentAdmin {
  uid: string;
  email: string;
  displayName: string;
  status: "active";
  roleIds: string[];
  securityVersion: number;
  permissions: ReadonlySet<string>;
  isSuperAdmin: boolean;
  sessionDigest: string;
}

function parseTimestamps(data: Record<string, unknown> | undefined): Record<string, unknown> {
  return { ...data, createdAt: data?.createdAt ?? new Timestamp(0, 0), updatedAt: data?.updatedAt ?? new Timestamp(0, 0) };
}

export function sessionCookieName(): string {
  return process.env.NODE_ENV === "production" ? "__Host-bemotion-session" : "bemotion-session";
}

export function hashSession(cookieValue: string): string {
  return createHash("sha256").update(cookieValue, "utf8").digest("hex");
}

function unauthorized(): AppError { return new AppError("UNAUTHENTICATED", "Authentication is required", 401); }

export async function establishAdminSession(emailInput: string, password: string, requestId: string): Promise<{ cookie: string; expiresAt: Date; admin: { uid: string; email: string; displayName: string } }> {
  const env = getServerEnv();
  const email = emailInput.trim().normalize("NFKC");
  const normalizedEmail = email.toLowerCase();
  const db = getDatabase();
  const profileSnapshot = await db.collection("adminUsers").where("normalizedEmail", "==", normalizedEmail).limit(1).get();
  const profileDoc = profileSnapshot.docs[0];
  if (!profileDoc) throw new AppError("INVALID_CREDENTIALS", "No administrator account found for this email address.", 401);
  const profile = adminUserDocumentSchema.parse(parseTimestamps(profileDoc.data()));
  if (profile.status !== "active") {
    throw new AppError("INVALID_CREDENTIALS", `Your administrator account is currently ${profile.status}.`, 401);
  }
  if (profile.normalizedEmail !== normalizedEmail || !verifyPassword(password, profile.passwordHash)) {
    throw new AppError("INVALID_CREDENTIALS", "Incorrect password. Please check your password and try again.", 401);
  }
  const profileRef = profileDoc.ref;

  const durationMs = env.SESSION_DURATION_SECONDS * 1000;
  const sessionCookie = `${profile.authUid}.${randomBytes(32).toString("base64url")}`;
  const sessionDigest = hashSession(sessionCookie);
  const expiresAt = new Date(Date.now() + durationMs);
  const sessionRef = db.collection("adminSessions").doc(sessionDigest);
  await db.runTransaction(async (transaction) => {
    const currentSnapshot = await transaction.get(profileRef);
    const current = currentSnapshot.exists ? adminUserDocumentSchema.parse(parseTimestamps(currentSnapshot.data())) : null;
    if (!current || current.status !== "active" || current.securityVersion !== profile.securityVersion || current.normalizedEmail !== profile.normalizedEmail) throw unauthorized();
    transaction.set(sessionRef, {
      schemaVersion: 1,
      uid: profile.authUid,
      securityVersion: current.securityVersion,
      status: "active",
      expiresAt: Timestamp.fromDate(expiresAt),
      createdAt: FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp(),
      createdBy: profile.authUid,
      updatedBy: profile.authUid,
    });
    transaction.update(profileRef, { lastLoginAt: FieldValue.serverTimestamp(), updatedAt: FieldValue.serverTimestamp(), updatedBy: profile.authUid });
    appendAuditLog(transaction, { actorId: profile.authUid, actorType: "admin", action: "auth.session.created", resourceType: "adminSession", resourceId: sessionDigest, requestId, changeSummary: { changedFields: ["lastLoginAt"] }, metadata: {} });
  });
  return { cookie: sessionCookie, expiresAt, admin: { uid: profile.authUid, email: profile.email, displayName: profile.displayName } };
}

export async function getCurrentAdminFromCookie(cookieValue: string | undefined): Promise<CurrentAdmin | null> {
  if (!cookieValue) return null;
  const separator = cookieValue.indexOf(".");
  const uid = separator > 0 ? cookieValue.slice(0, separator) : "";
  if (!/^[A-Za-z0-9_-]{1,150}$/.test(uid)) return null;
  const digest = hashSession(cookieValue);
  const db = getDatabase();
  const [profileSnapshot, sessionSnapshot] = await Promise.all([
    db.collection("adminUsers").doc(uid).get(),
    db.collection("adminSessions").doc(digest).get(),
  ]);
  if (!profileSnapshot.exists || !sessionSnapshot.exists) return null;
  const profile = adminUserDocumentSchema.safeParse(parseTimestamps(profileSnapshot.data()));
  const session = adminSessionDocumentSchema.safeParse(parseTimestamps(sessionSnapshot.data()));
  if (!profile.success || !session.success || profile.data.status !== "active" || profile.data.authUid !== uid) return null;
  if (session.data.status !== "active" || session.data.uid !== uid || session.data.securityVersion !== profile.data.securityVersion || session.data.expiresAt.toMillis() <= Date.now()) return null;

  const roleSnapshots = await Promise.all(profile.data.roleIds.map((roleId) => db.collection("roles").doc(roleId).get()));
  const roleDocs = roleSnapshots.map((snapshot) => snapshot.exists ? adminRoleDocumentSchema.safeParse(snapshot.data()) : null);
  if (roleDocs.some((role) => !role?.success)) return null;
  const roles = roleDocs.flatMap((role) => role?.success && role.data.status === "active" ? [role.data] : []);
  const isSuperAdmin = profile.data.roleIds.includes("super-admin") && roles.some((role) => role.slug === "super-admin" && role.isSystemRole);
  const permissions = new Set<string>(isSuperAdmin ? permissionKeys : roles.flatMap((role) => role.permissionKeys));
  return { uid: profile.data.authUid, email: profile.data.email, displayName: profile.data.displayName, status: "active", roleIds: profile.data.roleIds, securityVersion: profile.data.securityVersion, permissions, isSuperAdmin, sessionDigest: digest };
}

export async function getCurrentAdmin(request: NextRequest): Promise<CurrentAdmin | null> {
  return getCurrentAdminFromCookie(request.cookies.get(sessionCookieName())?.value);
}

export async function requireAuthenticatedAdmin(request: NextRequest): Promise<CurrentAdmin> {
  const admin = await getCurrentAdmin(request);
  if (!admin) throw unauthorized();
  return admin;
}

export async function requirePermission(request: NextRequest, permission: PermissionKey): Promise<CurrentAdmin> {
  const admin = await requireAuthenticatedAdmin(request);
  if (!admin.permissions.has(permission)) throw new AppError("FORBIDDEN", "You do not have permission to perform this action", 403);
  return admin;
}

export async function requireAnyPermission(request: NextRequest, permissions: readonly PermissionKey[]): Promise<CurrentAdmin> {
  const admin = await requireAuthenticatedAdmin(request);
  if (!permissions.some((permission) => admin.permissions.has(permission))) throw new AppError("FORBIDDEN", "You do not have permission to perform this action", 403);
  return admin;
}

export function requireAllPermissions(admin: CurrentAdmin, permissions: readonly PermissionKey[]): void {
  if (!permissions.every((permission) => admin.permissions.has(permission))) throw new AppError("FORBIDDEN", "You do not have permission to perform this action", 403);
}

export async function endAdminSession(request: NextRequest, requestId: string): Promise<void> {
  const cookieValue = request.cookies.get(sessionCookieName())?.value;
  if (!cookieValue) return;
  const digest = hashSession(cookieValue);
  const ref = getDatabase().collection("adminSessions").doc(digest);
  await getDatabase().runTransaction(async (transaction) => {
    const snapshot = await transaction.get(ref);
    if (snapshot.exists) transaction.update(ref, { status: "revoked", updatedAt: FieldValue.serverTimestamp() });
    appendAuditLog(transaction, { actorId: snapshot.data()?.uid ?? systemActor, actorType: snapshot.exists ? "admin" : "system", action: "auth.session.ended", resourceType: "adminSession", resourceId: digest, requestId, changeSummary: { changedFields: ["status"] }, metadata: {} });
  });
}

export function formatAdmin(admin: CurrentAdmin) {
  return { uid: admin.uid, email: admin.email, displayName: admin.displayName, roleIds: admin.roleIds, permissions: [...admin.permissions].sort(), isSuperAdmin: admin.isSuperAdmin };
}
