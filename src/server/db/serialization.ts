import "server-only";
import { FieldValue, Timestamp, type DocumentSnapshot, type DocumentReference, type Transaction, type WriteBatch } from "firebase-admin/firestore";
import { z, type ZodType } from "zod";
import { actorIdSchema, schemaVersion } from "@/server/db/schemas/common";
import { DocumentValidationError } from "@/server/db/errors";

export function readValidatedDocument<S extends ZodType>(snapshot: DocumentSnapshot, schema: S): { id: string; data: z.infer<S> } | null {
  if (!snapshot.exists) return null;
  const parsed = schema.safeParse(snapshot.data());
  if (!parsed.success) throw new DocumentValidationError(snapshot.ref.parent.id, snapshot.id);
  return { id: snapshot.id, data: parsed.data };
}

export function parseWrite<S extends ZodType>(schema: S, value: unknown): z.infer<S> {
  return schema.parse(value);
}

export function asDocumentObject(value: unknown): Record<string, unknown> {
  if (value === null || typeof value !== "object" || Array.isArray(value)) throw new TypeError("Document schema must produce an object");
  return value as Record<string, unknown>;
}

export function createMetadata(actorId: string) {
  const actor = actorIdSchema.parse(actorId);
  return {
    schemaVersion,
    createdAt: FieldValue.serverTimestamp(),
    updatedAt: FieldValue.serverTimestamp(),
    createdBy: actor,
    updatedBy: actor,
  };
}

export function updateMetadata(actorId: string) {
  return { updatedAt: FieldValue.serverTimestamp(), updatedBy: actorIdSchema.parse(actorId) };
}

export function createValidatedDocument<S extends ZodType>(reference: DocumentReference, inputSchema: S, input: unknown, actorId: string) {
  const parsed = asDocumentObject(inputSchema.parse(input));
  return reference.create({ ...parsed, ...createMetadata(actorId) });
}

export async function updateValidatedDocument<S extends ZodType>(reference: DocumentReference, patchSchema: S, patch: unknown, actorId: string) {
  const parsed = asDocumentObject(patchSchema.parse(patch));
  if (Object.keys(parsed).length === 0) throw new z.ZodError([{ code: "custom", message: "At least one update field is required", path: [] }]);
  await reference.update({ ...parsed, ...updateMetadata(actorId) });
}

export function createValidatedInTransaction<S extends ZodType>(transaction: Transaction, reference: DocumentReference, inputSchema: S, input: unknown, actorId: string) {
  const parsed = asDocumentObject(inputSchema.parse(input));
  transaction.create(reference, { ...parsed, ...createMetadata(actorId) });
}

export function setValidatedInBatch<S extends ZodType>(batch: WriteBatch, reference: DocumentReference, inputSchema: S, input: unknown, actorId: string) {
  const parsed = asDocumentObject(inputSchema.parse(input));
  batch.create(reference, { ...parsed, ...createMetadata(actorId) });
}

export function serializeForApi(value: unknown): unknown {
  if (value instanceof Timestamp) return value.toDate().toISOString();
  if (value instanceof Date) return value.toISOString();
  if (Array.isArray(value)) return value.map(serializeForApi);
  if (value && typeof value === "object") {
    if (Object.getPrototypeOf(value) !== Object.prototype && Object.getPrototypeOf(value) !== null) {
      throw new TypeError("Unsupported Firestore value in API response");
    }
    return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, serializeForApi(item)]));
  }
  if (value === undefined || typeof value === "function" || typeof value === "symbol" || typeof value === "bigint") {
    throw new TypeError("Unsupported value in API response");
  }
  return value;
}
