import "server-only";
import { FieldValue } from "firebase-admin/firestore";
import { z } from "zod";
import { AppError } from "@/lib/api/errors";
import { getDatabase } from "@/server/db/firestore";
import { queryPage } from "@/server/db/pagination";
import { bulkOrderDocumentSchema, bulkOrderStatuses, bulkOrderUpdateSchema } from "@/server/db/schemas/bulk-orders";
import { appendAuditLog } from "@/server/repositories/audit-logs";
import type { CurrentAdmin } from "@/server/services/admin-auth";

export const bulkOrderListQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(100).default(25),
  cursor: z.string().max(1200).optional(),
  status: z.enum(bulkOrderStatuses).optional(),
}).strict();

export async function listBulkOrders(options: z.infer<typeof bulkOrderListQuerySchema>) {
  const filters = options.status ? [{ field: "status", operator: "==" as const, value: options.status }] : [];
  const page = await queryPage(getDatabase().collection("bulkOrders"), bulkOrderDocumentSchema, {
    limit: options.limit,
    cursor: options.cursor,
    sortField: "createdAt",
    direction: "desc",
    allowedSortFields: ["createdAt"],
    allowedFilters: ["status"],
    filters,
  });
  return {
    items: page.items.map(({ id, data }) => ({
      id,
      companyName: data.companyName,
      contactName: data.contactName,
      email: data.email,
      phone: data.phone,
      productInterests: data.productInterests,
      estimatedQuantity: data.estimatedQuantity,
      message: data.message,
      status: data.status,
      notes: data.notes,
      createdAt: data.createdAt.toDate().toISOString(),
    })),
    nextCursor: page.nextCursor,
  };
}

export async function updateBulkOrder(actor: CurrentAdmin, id: string, input: unknown, requestId: string) {
  const parsed = bulkOrderUpdateSchema.parse(input);
  const ref = getDatabase().collection("bulkOrders").doc(id);
  await getDatabase().runTransaction(async (transaction) => {
    const snapshot = await transaction.get(ref);
    if (!snapshot.exists) throw new AppError("NOT_FOUND", "Bulk order enquiry was not found", 404);
    transaction.update(ref, { ...parsed, updatedAt: FieldValue.serverTimestamp() });
    appendAuditLog(transaction, { actorId: actor.uid, actorType: "admin", action: "bulk_order.updated", resourceType: "bulkOrder", resourceId: id, requestId, changeSummary: { changedFields: ["status", "notes"] }, metadata: { status: parsed.status } });
  });
  return { id, ...parsed };
}
