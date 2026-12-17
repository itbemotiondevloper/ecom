import "server-only";
import { FieldValue, Timestamp } from "firebase-admin/firestore";
import { randomUUID } from "node:crypto";
import { AppError } from "@/lib/api/errors";
import { getContentModule, type ContentModuleDef } from "@/features/content/modules";
import { getDatabase } from "@/server/db/firestore";
import { queryPage } from "@/server/db/pagination";
import { uniqueKeyNamespaces } from "@/server/db/schemas/enums";
import { createWithUniqueKey, releaseUniqueKey } from "@/server/repositories/unique-keys";
import { appendAuditLog } from "@/server/repositories/audit-logs";
import { contentDocumentSchema, contentWriteSchema } from "@/server/content/schema";
import type { CurrentAdmin } from "@/server/services/admin-auth";

export function resolveContentModule(moduleId: string): ContentModuleDef {
  const contentModule = getContentModule(moduleId);
  if (!contentModule) throw new AppError("NOT_FOUND", "Content contentModule was not found", 404);
  return contentModule;
}

function assertNamespace(value: string): asserts value is (typeof uniqueKeyNamespaces)[number] {
  if (!(uniqueKeyNamespaces as readonly string[]).includes(value)) throw new Error(`Unsupported unique key namespace: ${value}`);
}

function serialized(value: unknown): unknown {
  if (value instanceof Timestamp) return value.toDate().toISOString();
  if (value instanceof Date) return value.toISOString();
  if (Array.isArray(value)) return value.map(serialized);
  if (value && typeof value === "object") {
    const result: Record<string, unknown> = {};
    for (const [key, entry] of Object.entries(value as Record<string, unknown>)) result[key] = serialized(entry);
    return result;
  }
  return value;
}

function serializeRecord(id: string, data: Record<string, unknown>) {
  const result = serialized(data) as Record<string, unknown>;
  return { id, ...result } as Record<string, unknown> & { id: string };
}

export function recordTitle(contentModule: ContentModuleDef, record: Record<string, unknown>): string {
  const value = record[contentModule.titleField];
  return typeof value === "string" && value.trim() ? value : "Untitled";
}

export async function listContentRecords(moduleId: string, options: { limit: number; cursor?: string; status?: string }) {
  const contentModule = resolveContentModule(moduleId);
  const filters: { field: string; operator: "=="; value: string }[] = [];
  if (contentModule.statusField && options.status) {
    const field = contentModule.fields.find((entry) => entry.name === contentModule.statusField);
    if (field?.options?.some((option) => option.value === options.status)) filters.push({ field: contentModule.statusField, operator: "==", value: options.status });
  }
  const page = await queryPage(getDatabase().collection(contentModule.collection), contentDocumentSchema(contentModule), {
    limit: options.limit,
    cursor: options.cursor,
    sortField: contentModule.sortField,
    direction: contentModule.sortDirection,
    allowedSortFields: [contentModule.sortField],
    allowedFilters: contentModule.statusField ? [contentModule.statusField] : [],
    filters,
  });
  return {
    items: page.items.map(({ id, data }) => serializeRecord(id, data as Record<string, unknown>)),
    nextCursor: page.nextCursor,
  };
}

export async function getContentRecord(moduleId: string, id: string) {
  const contentModule = resolveContentModule(moduleId);
  const snapshot = await getDatabase().collection(contentModule.collection).doc(id).get();
  if (!snapshot.exists) throw new AppError("NOT_FOUND", "Record was not found", 404);
  const data = contentDocumentSchema(contentModule).parse(snapshot.data());
  return serializeRecord(id, data as Record<string, unknown>);
}

export async function createContentRecord(moduleId: string, actor: CurrentAdmin, input: unknown, requestId: string) {
  const contentModule = resolveContentModule(moduleId);
  const parsed = contentWriteSchema(contentModule).parse(input) as Record<string, unknown>;
  const db = getDatabase();
  const ref = db.collection(contentModule.collection).doc(randomUUID().replaceAll("-", ""));
  await db.runTransaction(async (transaction) => {
    if (contentModule.uniqueNamespace) {
      assertNamespace(contentModule.uniqueNamespace);
      const slugField = contentModule.slugField ?? "slug";
      const value = parsed[slugField];
      if (typeof value !== "string" || !value) throw new AppError("VALIDATION_ERROR", "A unique slug or code is required", 400);
      await createWithUniqueKey(transaction, {
        resource: ref,
        schema: contentWriteSchema(contentModule),
        input: parsed,
        claim: { namespace: contentModule.uniqueNamespace, value, ownerCollection: contentModule.collection, ownerId: ref.id, actorId: actor.uid },
      });
    } else {
      transaction.create(ref, {
        ...parsed,
        schemaVersion: 1,
        createdAt: FieldValue.serverTimestamp(),
        updatedAt: FieldValue.serverTimestamp(),
        createdBy: actor.uid,
        updatedBy: actor.uid,
      });
    }
    appendAuditLog(transaction, { actorId: actor.uid, actorType: "admin", action: `${contentModule.id}.created`, resourceType: contentModule.collection, resourceId: ref.id, requestId, changeSummary: { changedFields: Object.keys(parsed) }, metadata: {} });
  });
  return getContentRecord(moduleId, ref.id);
}

export async function updateContentRecord(moduleId: string, actor: CurrentAdmin, id: string, input: unknown, requestId: string) {
  const contentModule = resolveContentModule(moduleId);
  const parsed = contentWriteSchema(contentModule).parse(input) as Record<string, unknown>;
  const db = getDatabase();
  const ref = db.collection(contentModule.collection).doc(id);
  await db.runTransaction(async (transaction) => {
    const snapshot = await transaction.get(ref);
    if (!snapshot.exists) throw new AppError("NOT_FOUND", "Record was not found", 404);
    const current = snapshot.data() as Record<string, unknown>;
    if (current.status === "archived" || current.deletedAt) throw new AppError("CONFLICT", "Archived records cannot be edited", 409);
    if (contentModule.uniqueNamespace && contentModule.slugField) {
      if (typeof current[contentModule.slugField] === "string" && current[contentModule.slugField] !== parsed[contentModule.slugField]) {
        throw new AppError("VALIDATION_ERROR", "Unique slugs or codes cannot be changed after creation", 400);
      }
    }
    transaction.update(ref, { ...parsed, updatedAt: FieldValue.serverTimestamp(), updatedBy: actor.uid });
    appendAuditLog(transaction, { actorId: actor.uid, actorType: "admin", action: `${contentModule.id}.updated`, resourceType: contentModule.collection, resourceId: id, requestId, changeSummary: { changedFields: Object.keys(parsed) }, metadata: {} });
  });
  return getContentRecord(moduleId, id);
}

export async function archiveContentRecord(moduleId: string, actor: CurrentAdmin, id: string, requestId: string) {
  const contentModule = resolveContentModule(moduleId);
  const db = getDatabase();
  const ref = db.collection(contentModule.collection).doc(id);
  await db.runTransaction(async (transaction) => {
    const snapshot = await transaction.get(ref);
    if (!snapshot.exists) throw new AppError("NOT_FOUND", "Record was not found", 404);
    const current = snapshot.data() as Record<string, unknown>;
    if (current.status === "archived" || current.deletedAt) return;
    if (contentModule.uniqueNamespace) {
      assertNamespace(contentModule.uniqueNamespace);
      const slugField = contentModule.slugField ?? "slug";
      const value = current[slugField];
      if (typeof value === "string" && value) {
        await releaseUniqueKey(transaction, { namespace: contentModule.uniqueNamespace, value, ownerId: id, actorId: actor.uid, ownerCollection: contentModule.collection }, "archived");
      }
    }
    const field = contentModule.statusField ? contentModule.fields.find((entry) => entry.name === contentModule.statusField) : undefined;
    const canArchiveStatus = field?.options?.some((option) => option.value === "archived") ?? false;
    transaction.update(ref, {
      ...(canArchiveStatus && contentModule.statusField ? { [contentModule.statusField]: "archived" } : {}),
      deletedAt: FieldValue.serverTimestamp(),
      deletedBy: actor.uid,
      updatedAt: FieldValue.serverTimestamp(),
      updatedBy: actor.uid,
    });
    appendAuditLog(transaction, { actorId: actor.uid, actorType: "admin", action: `${contentModule.id}.archived`, resourceType: contentModule.collection, resourceId: id, requestId, changeSummary: { changedFields: ["status", "deletedAt"] }, metadata: {} });
  });
}
