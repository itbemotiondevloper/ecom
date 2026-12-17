import "server-only";
import { FieldValue, Timestamp } from "firebase-admin/firestore";
import { z } from "zod";
import { AppError } from "@/lib/api/errors";
import { getDatabase } from "@/server/db/firestore";
import { queryPage } from "@/server/db/pagination";
import { orderDocumentSchema, orderEventWriteSchema } from "@/server/db/schemas/orders";
import { inventoryDocumentSchema, inventoryMovementWriteSchema } from "@/server/db/schemas/inventory";
import { orderStatuses } from "@/server/db/schemas/enums";
import { appendAuditLog } from "@/server/repositories/audit-logs";
import type { CurrentAdmin } from "@/server/services/admin-auth";

export const orderStatusSchema = z.enum(orderStatuses);
export const orderListQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(100).default(25),
  cursor: z.string().max(1200).optional(),
  status: orderStatusSchema.optional(),
  paymentStatus: z.enum(["pending", "authorized", "partially_paid", "paid", "failed", "partially_refunded", "refunded", "cod_due", "cod_collected"]).optional(),
}).strict();

const allowedTransitions: Record<(typeof orderStatuses)[number], readonly (typeof orderStatuses)[number][]> = {
  pending: ["confirmed", "cancelled"],
  confirmed: ["processing", "cancelled"],
  processing: ["partially_fulfilled", "fulfilled", "cancelled"],
  partially_fulfilled: ["fulfilled", "cancelled"],
  fulfilled: ["completed"],
  completed: [],
  cancelled: [],
};

function iso(value: Timestamp | null | undefined) {
  return value ? value.toDate().toISOString() : null;
}

function serializeOrder(id: string, data: z.infer<typeof orderDocumentSchema>) {
  return {
    ...data,
    id,
    createdAt: iso(data.createdAt),
    updatedAt: iso(data.updatedAt),
    deletedAt: iso(data.deletedAt ?? null),
  };
}

export async function listOrders(options: z.infer<typeof orderListQuerySchema>) {
  const filters: { field: string; operator: "=="; value: string }[] = [];
  if (options.status) filters.push({ field: "status", operator: "==", value: options.status });
  if (options.paymentStatus) filters.push({ field: "paymentStatus", operator: "==", value: options.paymentStatus });
  const page = await queryPage(getDatabase().collection("orders"), orderDocumentSchema, {
    limit: options.limit,
    cursor: options.cursor,
    sortField: "createdAt",
    direction: "desc",
    allowedSortFields: ["createdAt"],
    allowedFilters: ["status", "paymentStatus"],
    filters,
  });
  return {
    items: page.items.map(({ id, data }) => ({
      id,
      orderNumber: data.orderNumber || id.slice(0, 8).toUpperCase(),
      customerName: data.customerName || data.shippingAddress?.fullName || "Guest",
      customerEmail: data.customerEmail,
      status: data.status,
      paymentStatus: data.paymentStatus,
      fulfillmentStatus: data.fulfillmentStatus,
      totalMinor: data.totalMinor,
      currency: data.currency,
      itemCount: data.items.reduce((total, item) => total + item.quantity, 0),
      createdAt: iso(data.createdAt),
    })),
    nextCursor: page.nextCursor,
  };
}

export async function getOrder(id: string) {
  const db = getDatabase();
  const snapshot = await db.collection("orders").doc(id).get();
  if (!snapshot.exists) throw new AppError("NOT_FOUND", "Order was not found", 404);
  const data = orderDocumentSchema.parse(snapshot.data());
  const events = await snapshot.ref.collection("events").orderBy("createdAt", "desc").limit(40).get();
  return {
    order: serializeOrder(id, data),
    events: events.docs.map((document) => {
      const event = document.data();
      return { id: document.id, type: String(event.type ?? ""), fromStatus: event.fromStatus ?? null, toStatus: event.toStatus ?? null, note: String(event.note ?? ""), actorId: String(event.actorId ?? ""), createdAt: iso(event.createdAt as Timestamp) };
    }),
  };
}

function addEvent(transaction: FirebaseFirestore.Transaction, ref: FirebaseFirestore.DocumentReference, actorId: string, type: "status_changed" | "cancelled" | "note_added", fromStatus: string | null, toStatus: string | null, note: string) {
  const event = orderEventWriteSchema.parse({ type, fromStatus, toStatus, note, actorId });
  transaction.create(ref.collection("events").doc(), { ...event, schemaVersion: 1, createdAt: FieldValue.serverTimestamp(), updatedAt: FieldValue.serverTimestamp(), createdBy: actorId, updatedBy: actorId });
}

export async function updateOrderStatus(actor: CurrentAdmin, id: string, input: unknown, requestId: string) {
  const parsed = z.object({ status: orderStatusSchema, note: z.string().trim().max(2000).default("") }).strict().parse(input);
  if (parsed.status === "cancelled") {
    return cancelOrder(actor, id, { reason: parsed.note.trim().length >= 3 ? parsed.note.trim() : "Cancelled via status update" }, requestId);
  }
  const db = getDatabase();
  const ref = db.collection("orders").doc(id);
  await db.runTransaction(async (transaction) => {
    const snapshot = await transaction.get(ref);
    if (!snapshot.exists) throw new AppError("NOT_FOUND", "Order was not found", 404);
    const current = orderDocumentSchema.parse(snapshot.data());
    if (current.status === parsed.status) return;
    const allowed = allowedTransitions[current.status];
    if (!allowed.includes(parsed.status)) throw new AppError("CONFLICT", `An order cannot move from ${current.status} to ${parsed.status}`, 409);
    transaction.update(ref, { status: parsed.status, updatedAt: FieldValue.serverTimestamp(), updatedBy: actor.uid });
    addEvent(transaction, ref, actor.uid, parsed.status === "cancelled" ? "cancelled" : "status_changed", current.status, parsed.status, parsed.note);
    appendAuditLog(transaction, { actorId: actor.uid, actorType: "admin", action: "order.status_changed", resourceType: "order", resourceId: id, requestId, changeSummary: { changedFields: ["status"] }, metadata: { from: current.status, to: parsed.status } });
  });
  return getOrder(id);
}

export async function cancelOrder(actor: CurrentAdmin, id: string, input: unknown, requestId: string) {
  const parsed = z.object({ reason: z.string().trim().min(3).max(1000) }).strict().parse(input);
  const db = getDatabase();
  const ref = db.collection("orders").doc(id);
  await db.runTransaction(async (transaction) => {
    const snapshot = await transaction.get(ref);
    if (!snapshot.exists) throw new AppError("NOT_FOUND", "Order was not found", 404);
    const current = orderDocumentSchema.parse(snapshot.data());
    if (current.status === "cancelled") return;
    if (!allowedTransitions[current.status].includes("cancelled")) throw new AppError("CONFLICT", "This order can no longer be cancelled", 409);
    const warehouseId = typeof current.warehouseId === "string" ? current.warehouseId : "";
    const shouldRestock = current.stockDeducted === true && Boolean(warehouseId);
    const inventorySnapshots = shouldRestock ? await Promise.all(current.items
      .filter((item) => item.quantity > 0 && item.variantId)
      .map((item) => transaction.get(db.collection("inventory").where("warehouseId", "==", warehouseId).where("variantId", "==", item.variantId).limit(1)))) : [];
    transaction.update(ref, { status: "cancelled", cancelledReason: parsed.reason, stockDeducted: false, updatedAt: FieldValue.serverTimestamp(), updatedBy: actor.uid });
    addEvent(transaction, ref, actor.uid, "cancelled", current.status, "cancelled", parsed.reason);
    const restocked = current.items.filter((item) => item.quantity > 0 && item.variantId).flatMap((item, index) => {
      const inventorySnapshot = inventorySnapshots[index];
      if (!inventorySnapshot || inventorySnapshot.empty) return [];
      const inventoryDocument = inventorySnapshot.docs[0];
      const inventory = inventoryDocumentSchema.parse(inventoryDocument.data());
      if (inventory.deletedAt) return [];
      transaction.update(inventoryDocument.ref, {
        onHandQuantity: inventory.onHandQuantity + item.quantity,
        updatedAt: FieldValue.serverTimestamp(),
        updatedBy: actor.uid,
      });
      const movement = inventoryMovementWriteSchema.parse({
        warehouseId,
        variantId: item.variantId,
        movementType: "return_restock",
        quantityDelta: item.quantity,
        referenceType: "order",
        referenceId: id,
        reason: `Cancelled order ${current.orderNumber || id}`,
        actorId: actor.uid,
      });
      transaction.create(db.collection("inventoryMovements").doc(), {
        ...movement,
        schemaVersion: 1,
        movedAt: FieldValue.serverTimestamp(),
        createdAt: FieldValue.serverTimestamp(),
        updatedAt: FieldValue.serverTimestamp(),
        createdBy: actor.uid,
        updatedBy: actor.uid,
      });
      return [item.variantId];
    });
    appendAuditLog(transaction, { actorId: actor.uid, actorType: "admin", action: "order.cancelled", resourceType: "order", resourceId: id, requestId, changeSummary: { changedFields: ["status", "cancelledReason", "stockDeducted"] }, metadata: { restockedVariants: restocked.length } });
  });
  return getOrder(id);
}

export async function addOrderNote(actor: CurrentAdmin, id: string, input: unknown, requestId: string) {
  const parsed = z.object({ note: z.string().trim().min(1).max(2000) }).strict().parse(input);
  const db = getDatabase();
  const ref = db.collection("orders").doc(id);
  await db.runTransaction(async (transaction) => {
    const snapshot = await transaction.get(ref);
    if (!snapshot.exists) throw new AppError("NOT_FOUND", "Order was not found", 404);
    const current = orderDocumentSchema.parse(snapshot.data());
    transaction.update(ref, { internalNotes: [current.internalNotes, `${new Date().toISOString()} · ${actor.email}: ${parsed.note}`].filter(Boolean).join("\n").slice(-5000), updatedAt: FieldValue.serverTimestamp(), updatedBy: actor.uid });
    addEvent(transaction, ref, actor.uid, "note_added", current.status, current.status, parsed.note);
    appendAuditLog(transaction, { actorId: actor.uid, actorType: "admin", action: "order.note_added", resourceType: "order", resourceId: id, requestId, changeSummary: { changedFields: ["internalNotes"] }, metadata: {} });
  });
  return getOrder(id);
}
