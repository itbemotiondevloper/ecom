import "server-only";
import { Buffer } from "node:buffer";
import { createHash } from "node:crypto";
import { FieldPath, Timestamp, type CollectionReference, type DocumentData, type Query } from "firebase-admin/firestore";
import { z, type ZodType } from "zod";
import { readValidatedDocument } from "@/server/db/serialization";

const directionSchema = z.enum(["asc", "desc"]);
const filterOperatorSchema = z.enum(["==", "<", "<=", ">", ">=", "in", "array-contains"]);
const timestampFilterValueSchema = z.object({ seconds: z.number().int().safe(), nanoseconds: z.number().int().min(0).max(999_999_999) }).strict();
const filterValueSchema = z.union([z.string().max(500), z.number().finite(), z.boolean(), z.array(z.union([z.string().max(200), z.number().finite(), z.boolean()])).min(1).max(10), timestampFilterValueSchema]);
const cursorBaseShape = { version: z.literal(1), sortField: z.string().min(1).max(100), direction: directionSchema, documentId: z.string().min(1).max(150).regex(/^[^/]+$/), queryDigest: z.string().regex(/^[a-f0-9]{64}$/) };
const cursorPayloadSchema = z.discriminatedUnion("valueType", [
  z.object({ ...cursorBaseShape, valueType: z.literal("string"), value: z.string().max(500) }).strict(),
  z.object({ ...cursorBaseShape, valueType: z.literal("number"), value: z.number().finite() }).strict(),
  z.object({ ...cursorBaseShape, valueType: z.literal("boolean"), value: z.boolean() }).strict(),
  z.object({ ...cursorBaseShape, valueType: z.literal("timestamp"), value: z.object({ seconds: z.number().int().safe(), nanoseconds: z.number().int().min(0).max(999_999_999) }).strict() }).strict(),
]);
const filterSchema = z.object({ field: z.string().min(1).max(100), operator: filterOperatorSchema, value: filterValueSchema }).strict();

export type ApprovedFilter = z.infer<typeof filterSchema>;
export interface PageOptions {
  limit: number;
  sortField: string;
  direction: "asc" | "desc";
  cursor?: string;
  allowedSortFields: readonly string[];
  allowedFilters: readonly string[];
  filters?: readonly ApprovedFilter[];
}

function encodeCursor(payload: z.infer<typeof cursorPayloadSchema>): string {
  return Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
}

function queryDigest(collectionPath: string, filters: readonly ApprovedFilter[] = []): string {
  const canonical = filters.map((filter) => filterSchema.parse(filter)).sort((a, b) => a.field.localeCompare(b.field) || a.operator.localeCompare(b.operator) || JSON.stringify(a.value).localeCompare(JSON.stringify(b.value)));
  return createHash("sha256").update(JSON.stringify({ collectionPath, filters: canonical })).digest("hex");
}

function decodeCursor(value: string, expected: Pick<PageOptions, "sortField" | "direction"> & { queryDigest: string }) {
  if (value.length > 1200) throw new Error("Invalid pagination cursor");
  try {
    const decoded = JSON.parse(Buffer.from(value, "base64url").toString("utf8")) as unknown;
    const cursor = cursorPayloadSchema.parse(decoded);
    if (cursor.sortField !== expected.sortField || cursor.direction !== expected.direction || cursor.queryDigest !== expected.queryDigest) throw new Error("Cursor does not match this query");
    return cursor;
  } catch {
    throw new Error("Invalid pagination cursor");
  }
}

function cursorValue(cursor: z.infer<typeof cursorPayloadSchema>): unknown {
  if (cursor.valueType === "timestamp") return new Timestamp(cursor.value.seconds, cursor.value.nanoseconds);
  return cursor.value;
}

type CursorValue =
  | { valueType: "string"; value: string }
  | { valueType: "number"; value: number }
  | { valueType: "boolean"; value: boolean }
  | { valueType: "timestamp"; value: { seconds: number; nanoseconds: number } };

function valueForCursor(value: unknown): CursorValue {
  if (value instanceof Timestamp) return { valueType: "timestamp", value: { seconds: value.seconds, nanoseconds: value.nanoseconds } };
  if (value instanceof Date) {
    const timestamp = Timestamp.fromDate(value);
    return { valueType: "timestamp", value: { seconds: timestamp.seconds, nanoseconds: timestamp.nanoseconds } };
  }
  if (typeof value === "string") return { valueType: "string", value };
  if (typeof value === "boolean") return { valueType: "boolean", value };
  if (typeof value === "number" && Number.isFinite(value)) return { valueType: "number", value };
  throw new Error("The selected sort field cannot be used as a pagination cursor");
}

export function buildApprovedQuery(reference: CollectionReference<DocumentData>, options: Pick<PageOptions, "sortField" | "direction" | "allowedSortFields" | "allowedFilters" | "filters">): Query<DocumentData> {
  if (!options.allowedSortFields.includes(options.sortField)) throw new Error("Unsupported sort field");
  if ((options.filters?.length ?? 0) > 5) throw new Error("At most five approved filters may be combined");
  let query: Query<DocumentData> = reference;
  const seenFields = new Set<string>();
  const seenOperators = new Map<string, Set<string>>();
  for (const rawFilter of options.filters ?? []) {
    const filter = filterSchema.parse(rawFilter);
    if (!options.allowedFilters.includes(filter.field)) throw new Error("Unsupported filter field");
    if (seenFields.has(filter.field)) {
      const operators = seenOperators.get(filter.field) ?? new Set<string>();
      const lower = [">", ">="].includes(filter.operator);
      const upper = ["<", "<=", "in", "array-contains", "=="].includes(filter.operator);
      if (!lower && !upper || operators.has(filter.operator) || [...operators].some((operator) => (lower && [">", ">="].includes(operator)) || (upper && ["<", "<=", "in", "array-contains", "=="].includes(operator)))) throw new Error("A field may have at most one lower and one upper range filter");
      operators.add(filter.operator); seenOperators.set(filter.field, operators);
    } else {
      seenFields.add(filter.field);
      seenOperators.set(filter.field, new Set([filter.operator]));
    }
    const value = typeof filter.value === "object" && !Array.isArray(filter.value) ? new Timestamp(filter.value.seconds, filter.value.nanoseconds) : filter.value;
    query = query.where(filter.field, filter.operator, value);
  }
  // Always append __name__ as the final deterministic tie-breaker so duplicate
  // sort values never skip or repeat across pages. Firestore composite indexes
  // implicitly include the document name as the final field.
  return query.orderBy(options.sortField, options.direction).orderBy(FieldPath.documentId(), options.direction);
}

export async function queryPage<S extends ZodType>(reference: CollectionReference<DocumentData>, documentSchema: S, options: PageOptions) {
  const limit = z.number().int().min(1).max(100).parse(options.limit);
  const direction = directionSchema.parse(options.direction);
  let query = buildApprovedQuery(reference, { ...options, direction });
  const digest = queryDigest(reference.path, options.filters);
  if (options.cursor) {
    const cursor = decodeCursor(options.cursor, { sortField: options.sortField, direction, queryDigest: digest });
    // Firestore query builders are immutable: startAfter returns a new query.
    query = query.startAfter(cursorValue(cursor), cursor.documentId);
  }
  const snapshot = await query.limit(limit + 1).get();
  const hasMore = snapshot.docs.length > limit;
  const selected = snapshot.docs.slice(0, limit);
  const items = selected.map((document) => readValidatedDocument(document, documentSchema)).filter((item) => item !== null);
  const last = selected.at(-1);
  const nextCursor = hasMore && last
    ? encodeCursor({ version: 1, sortField: options.sortField, direction, queryDigest: digest, documentId: last.id, ...valueForCursor(last.get(options.sortField)) })
    : null;
  return { items, nextCursor };
}
