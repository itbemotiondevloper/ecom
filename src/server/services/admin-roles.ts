import "server-only";
import { FieldValue, type Transaction } from "firebase-admin/firestore";
import { randomUUID } from "node:crypto";
import { AppError } from "@/lib/api/errors";
import { getDatabase } from "@/server/db/firestore";
import { adminRoleDocumentSchema, adminUserDocumentSchema, type adminRoleInputSchema } from "@/server/db/schemas/admin";
import { appendAuditLog } from "@/server/repositories/audit-logs";
import { canDelegatePermissions, defaultRoles, permissionKeys } from "@/server/security/permissions";
import { normalizeUniqueKey, uniqueKeyDocumentId } from "@/server/db/unique-key-codec";
import type { CurrentAdmin } from "@/server/services/admin-auth";
import type { z } from "zod";

type RoleInput = z.infer<typeof adminRoleInputSchema>;
const roleDoc = (id: string) => getDatabase().collection("roles").doc(id);
const roleSlugDoc = (slug: string) => getDatabase().collection("uniqueKeys").doc(uniqueKeyDocumentId("role-slug", normalizeUniqueKey("role-slug", slug)));

function roleSlug(name: string): string {
  const slug = name.normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  if (!slug) throw new AppError("VALIDATION_ERROR", "Role name must include letters or numbers", 400);
  return slug.slice(0, 80).replace(/-+$/g, "");
}

async function currentActorInTransaction(transaction: Transaction, actor: CurrentAdmin, required: "roles.create" | "roles.update" | "roles.archive") {
  const ref = getDatabase().collection("adminUsers").doc(actor.uid);
  const snapshot = await transaction.get(ref);
  const parsed = snapshot.exists ? adminUserDocumentSchema.safeParse(snapshot.data()) : null;
  if (!parsed?.success || parsed.data.status !== "active" || parsed.data.securityVersion !== actor.securityVersion) throw new AppError("UNAUTHENTICATED", "Authentication is required", 401);
  const roleSnapshots = await Promise.all(parsed.data.roleIds.map((id) => transaction.get(roleDoc(id))));
  const roles = roleSnapshots.flatMap((roleSnapshot) => roleSnapshot.exists ? [adminRoleDocumentSchema.safeParse(roleSnapshot.data())] : []);
  if (roles.some((role) => !role.success)) throw new AppError("FORBIDDEN", "Authorization could not be verified", 403);
  const activeRoles = roles.flatMap((role) => role.success && role.data.status === "active" ? [role.data] : []);
  const isSuperAdmin = activeRoles.some((role) => role.slug === "super-admin" && role.isSystemRole);
  const permissions = new Set<string>(isSuperAdmin ? permissionKeys : activeRoles.flatMap((role) => role.permissionKeys));
  if (!permissions.has(required)) throw new AppError("FORBIDDEN", "You do not have permission to perform this action", 403);
  return { isSuperAdmin, permissions };
}

export async function initializeDefaultRoles(actorId: string): Promise<void> {
  const refs = defaultRoles.map((role) => roleDoc(role.id));
  const claimRefs = defaultRoles.map((role) => roleSlugDoc(role.id));
  await getDatabase().runTransaction(async (transaction) => {
    const [snapshots, claims] = await Promise.all([
      Promise.all(refs.map((ref) => transaction.get(ref))),
      Promise.all(claimRefs.map((ref) => transaction.get(ref))),
    ]);
    for (let index = 0; index < snapshots.length; index += 1) {
      if (snapshots[index].exists) {
        const current = adminRoleDocumentSchema.safeParse(snapshots[index].data());
        if (!current.success || current.data.isSystemRole !== defaultRoles[index].system || current.data.slug !== defaultRoles[index].id) {
          throw new AppError("DATA_INTEGRITY_ERROR", "A system role has an invalid stored definition", 500);
        }
      }
      if (claims[index].exists && claims[index].data()?.state !== "released" && claims[index].data()?.ownerId !== defaultRoles[index].id) throw new AppError("CONFLICT", "A system role name is already claimed", 409);
      if (claims[index].exists) transaction.update(claimRefs[index], { namespace: "role-slug", normalizedKey: defaultRoles[index].id, ownerCollection: "roles", ownerId: defaultRoles[index].id, state: "claimed", claimedBy: actorId, updatedAt: FieldValue.serverTimestamp(), updatedBy: actorId });
      else transaction.create(claimRefs[index], { schemaVersion: 1, namespace: "role-slug", normalizedKey: defaultRoles[index].id, ownerCollection: "roles", ownerId: defaultRoles[index].id, state: "claimed", claimedBy: actorId, createdAt: FieldValue.serverTimestamp(), updatedAt: FieldValue.serverTimestamp(), createdBy: actorId, updatedBy: actorId });
      if (!snapshots[index].exists) {
        const role = defaultRoles[index];
        transaction.create(refs[index], {
          schemaVersion: 1,
          name: role.name,
          normalizedName: role.name.normalize("NFKC").trim().toLowerCase(),
          slug: role.id,
          description: role.description,
          permissionKeys: [...role.permissions],
          status: "active",
          isSystemRole: role.system,
          version: 1,
          createdAt: FieldValue.serverTimestamp(),
          updatedAt: FieldValue.serverTimestamp(),
          createdBy: actorId,
          updatedBy: actorId,
        });
      }
    }
  });
}

export async function listRoles(options: { limit: number; cursor?: string }, actor: CurrentAdmin) {
  const query = await import("@/server/db/pagination").then(({ queryPage }) => queryPage(
    getDatabase().collection("roles"), adminRoleDocumentSchema,
    { limit: options.limit, cursor: options.cursor, sortField: "normalizedName", direction: "asc", allowedSortFields: ["normalizedName"], allowedFilters: [] },
  ));
  const roles = await Promise.all(query.items.map(async ({ id, data }) => {
    const count = await getDatabase().collection("adminUsers").where("roleIds", "array-contains", id).count().get();
    return { id, ...data, createdAt: data.createdAt.toDate().toISOString(), updatedAt: data.updatedAt.toDate().toISOString(), assignedAdminCount: count.data().count, mayEdit: !data.isSystemRole && actor.permissions.has("roles.update"), mayAssign: actor.isSuperAdmin || (!data.isSystemRole && canDelegatePermissions(actor.permissions, data.permissionKeys, false)) };
  }));
  return { items: roles, nextCursor: query.nextCursor };
}

export async function getRole(id: string) {
  const snapshot = await roleDoc(id).get();
  if (!snapshot.exists) throw new AppError("NOT_FOUND", "Role was not found", 404);
  const parsed = adminRoleDocumentSchema.safeParse(snapshot.data());
  if (!parsed.success) throw new AppError("DATA_INTEGRITY_ERROR", "Stored role data is invalid", 500);
  const count = await getDatabase().collection("adminUsers").where("roleIds", "array-contains", id).count().get();
  return { id, ...parsed.data, createdAt: parsed.data.createdAt.toDate().toISOString(), updatedAt: parsed.data.updatedAt.toDate().toISOString(), assignedAdminCount: count.data().count };
}

export async function createRole(actor: CurrentAdmin, input: RoleInput, requestId: string) {
  const slug = roleSlug(input.name);
  if (!canDelegatePermissions(actor.permissions, input.permissionKeys, actor.isSuperAdmin)) throw new AppError("FORBIDDEN", "You cannot grant permissions you do not hold", 403);
  const ref = roleDoc(randomUUID().replaceAll("-", ""));
  const slugRef = roleSlugDoc(slug);
  await getDatabase().runTransaction(async (transaction) => {
    const authz = await currentActorInTransaction(transaction, actor, "roles.create");
    if (!authz.isSuperAdmin && input.permissionKeys.some((permission) => ["settings.security.manage", "admin_users.assign_roles", "roles.archive", "roles.create"].includes(permission))) {
      throw new AppError("FORBIDDEN", "This role contains permissions that require Super Admin delegation", 403);
    }
    const claim = await transaction.get(slugRef);
    if (claim.exists && claim.data()?.state !== "released") throw new AppError("CONFLICT", "A role with this name already exists", 409);
    if (claim.exists) transaction.update(slugRef, { ownerCollection: "roles", ownerId: ref.id, normalizedKey: slug, namespace: "role-slug", state: "claimed", claimedBy: actor.uid, updatedAt: FieldValue.serverTimestamp(), updatedBy: actor.uid });
    else transaction.create(slugRef, { schemaVersion: 1, namespace: "role-slug", normalizedKey: slug, ownerCollection: "roles", ownerId: ref.id, state: "claimed", claimedBy: actor.uid, createdAt: FieldValue.serverTimestamp(), updatedAt: FieldValue.serverTimestamp(), createdBy: actor.uid, updatedBy: actor.uid });
    transaction.create(ref, { schemaVersion: 1, name: input.name, normalizedName: input.name.normalize("NFKC").trim().toLowerCase(), slug, description: input.description, permissionKeys: input.permissionKeys, status: "active", isSystemRole: false, version: 1, createdAt: FieldValue.serverTimestamp(), updatedAt: FieldValue.serverTimestamp(), createdBy: actor.uid, updatedBy: actor.uid });
    appendAuditLog(transaction, { actorId: actor.uid, actorType: "admin", action: "admin.role.created", resourceType: "role", resourceId: ref.id, requestId, changeSummary: { changedFields: ["name", "description", "permissionKeys"] }, metadata: { permissionCount: input.permissionKeys.length } });
  });
  return getRole(ref.id);
}

export async function updateRole(actor: CurrentAdmin, id: string, input: RoleInput & { version: number }, requestId: string) {
  const slug = roleSlug(input.name);
  if (!canDelegatePermissions(actor.permissions, input.permissionKeys, actor.isSuperAdmin)) throw new AppError("FORBIDDEN", "You cannot grant permissions you do not hold", 403);
  const ref = roleDoc(id);
  const slugRef = roleSlugDoc(slug);
  await getDatabase().runTransaction(async (transaction) => {
    const authz = await currentActorInTransaction(transaction, actor, "roles.update");
    if (!authz.isSuperAdmin && input.permissionKeys.some((permission) => ["settings.security.manage", "admin_users.assign_roles", "roles.archive", "roles.create"].includes(permission))) {
      throw new AppError("FORBIDDEN", "This role contains permissions that require Super Admin delegation", 403);
    }
    const targetSnapshot = await transaction.get(ref);
    if (!targetSnapshot.exists) throw new AppError("NOT_FOUND", "Role was not found", 404);
    const current = adminRoleDocumentSchema.parse(targetSnapshot.data());
    if (current.isSystemRole) throw new AppError("FORBIDDEN", "System roles cannot be modified", 403);
    if (current.version !== input.version) throw new AppError("CONFLICT", "Role changed since it was loaded; reload before saving", 409);
    const oldSlugRef = roleSlugDoc(current.slug);
    const oldClaimSnapshot = current.slug === slug ? null : await transaction.get(oldSlugRef);
    const claimSnapshot = current.slug === slug ? null : await transaction.get(slugRef);
    if (claimSnapshot?.exists && claimSnapshot.data()?.state !== "released" && claimSnapshot.data()?.ownerId !== id) throw new AppError("CONFLICT", "A role with this name already exists", 409);
    if (oldClaimSnapshot?.exists && oldClaimSnapshot.data()?.ownerId !== id) throw new AppError("DATA_INTEGRITY_ERROR", "Role name claim is inconsistent", 500);
    if (oldClaimSnapshot?.exists) transaction.update(oldSlugRef, { state: "released", updatedAt: FieldValue.serverTimestamp(), updatedBy: actor.uid });
    if (claimSnapshot?.exists) transaction.update(slugRef, { state: "claimed", ownerCollection: "roles", ownerId: id, normalizedKey: slug, namespace: "role-slug", claimedBy: actor.uid, updatedAt: FieldValue.serverTimestamp(), updatedBy: actor.uid });
    else if (claimSnapshot) transaction.create(slugRef, { schemaVersion: 1, namespace: "role-slug", normalizedKey: slug, ownerCollection: "roles", ownerId: id, state: "claimed", claimedBy: actor.uid, createdAt: FieldValue.serverTimestamp(), updatedAt: FieldValue.serverTimestamp(), createdBy: actor.uid, updatedBy: actor.uid });
    transaction.update(ref, { name: input.name, normalizedName: input.name.normalize("NFKC").trim().toLowerCase(), slug, description: input.description, permissionKeys: input.permissionKeys, version: current.version + 1, updatedAt: FieldValue.serverTimestamp(), updatedBy: actor.uid });
    appendAuditLog(transaction, { actorId: actor.uid, actorType: "admin", action: "admin.role.updated", resourceType: "role", resourceId: id, requestId, changeSummary: { changedFields: ["name", "description", "permissionKeys", "version"] }, metadata: { permissionCount: input.permissionKeys.length } });
  });
  return getRole(id);
}

export async function archiveRole(actor: CurrentAdmin, id: string, requestId: string): Promise<void> {
  const ref = roleDoc(id);
  await getDatabase().runTransaction(async (transaction) => {
    await currentActorInTransaction(transaction, actor, "roles.archive");
    const roleSnapshot = await transaction.get(ref);
    if (!roleSnapshot.exists) throw new AppError("NOT_FOUND", "Role was not found", 404);
    const role = adminRoleDocumentSchema.parse(roleSnapshot.data());
    if (role.isSystemRole) throw new AppError("FORBIDDEN", "System roles cannot be archived", 403);
    const assigned = await transaction.get(getDatabase().collection("adminUsers").where("roleIds", "array-contains", id).limit(1));
    if (!assigned.empty) throw new AppError("CONFLICT", "Remove this role from all administrators before archiving it", 409);
    const slugRef = roleSlugDoc(role.slug);
    const claim = await transaction.get(slugRef);
    transaction.update(ref, { status: "inactive", version: role.version + 1, updatedAt: FieldValue.serverTimestamp(), updatedBy: actor.uid });
    if (claim.exists && claim.data()?.ownerId === id) transaction.update(slugRef, { state: "archived", updatedAt: FieldValue.serverTimestamp(), updatedBy: actor.uid });
    appendAuditLog(transaction, { actorId: actor.uid, actorType: "admin", action: "admin.role.archived", resourceType: "role", resourceId: id, requestId, changeSummary: { changedFields: ["status", "version"] }, metadata: {} });
  });
}

export function permissionCatalogueFor(actor: CurrentAdmin) {
  return import("@/server/security/permissions").then(({ permissionCatalogue }) => permissionCatalogue.filter((permission) => actor.isSuperAdmin || actor.permissions.has(permission.key)));
}
