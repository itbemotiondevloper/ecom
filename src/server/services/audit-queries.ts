import "server-only";
import { AppError } from "@/lib/api/errors";
import { Timestamp } from "firebase-admin/firestore";
import { getDatabase } from "@/server/db/firestore";
import { queryPage } from "@/server/db/pagination";
import { auditLogDocumentSchema } from "@/server/db/schemas/operations";

export async function listAuditLogs(options: { limit: number; cursor?: string; actorId?: string; action?: string; resourceType?: string; from?: string; to?: string }) {
  const filters = [];
  if (options.actorId) filters.push({ field: "actorId", operator: "==" as const, value: options.actorId });
  if (options.action) filters.push({ field: "action", operator: "==" as const, value: options.action });
  if (options.resourceType) filters.push({ field: "resourceType", operator: "==" as const, value: options.resourceType });
  if (options.from) { const timestamp = Timestamp.fromDate(new Date(options.from)); filters.push({ field: "timestamp", operator: ">=" as const, value: { seconds: timestamp.seconds, nanoseconds: timestamp.nanoseconds } }); }
  if (options.to) { const timestamp = Timestamp.fromDate(new Date(options.to)); filters.push({ field: "timestamp", operator: "<=" as const, value: { seconds: timestamp.seconds, nanoseconds: timestamp.nanoseconds } }); }
  const result = await queryPage(getDatabase().collection("auditLogs"), auditLogDocumentSchema, {
    limit: options.limit, cursor: options.cursor, sortField: "timestamp", direction: "desc",
    allowedSortFields: ["timestamp"], allowedFilters: ["actorId", "action", "resourceType", "timestamp"], filters,
  });
  return {
    items: result.items.map(({ id, data }) => ({ id, actorId: data.actorId, actorType: data.actorType, action: data.action, resourceType: data.resourceType, resourceId: data.resourceId, timestamp: data.timestamp.toDate().toISOString(), requestId: data.requestId, changeSummary: data.changeSummary, metadata: data.metadata })),
    nextCursor: result.nextCursor,
  };
}

export async function getAuditLog(id: string) {
  const snapshot = await getDatabase().collection("auditLogs").doc(id).get();
  if (!snapshot.exists) throw new AppError("NOT_FOUND", "Audit event was not found", 404);
  const parsed = auditLogDocumentSchema.safeParse(snapshot.data());
  if (!parsed.success) throw new AppError("DATA_INTEGRITY_ERROR", "Stored audit event is invalid", 500);
  const event = parsed.data;
  return { id, actorId: event.actorId, actorType: event.actorType, action: event.action, resourceType: event.resourceType, resourceId: event.resourceId, timestamp: event.timestamp.toDate().toISOString(), requestId: event.requestId, changeSummary: event.changeSummary, metadata: event.metadata };
}
