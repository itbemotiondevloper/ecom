import "server-only";
import { createHash } from "node:crypto";
import { FieldValue, Timestamp } from "firebase-admin/firestore";
import { z } from "zod";
import { AppError } from "@/lib/api/errors";
import { documentIdSchema } from "@/server/db/schemas/common";
import { productDocumentSchema, productVariantDocumentSchema } from "@/server/db/schemas/catalog";
import {
  inventoryDocumentSchema,
  inventoryMovementWriteSchema,
} from "@/server/db/schemas/inventory";
import { addMinorUnits, minorUnitsSchema } from "@/server/db/schemas/money";
import { idempotencyKeyDocumentSchema } from "@/server/db/schemas/operations";
import { getDatabase } from "@/server/db/firestore";
import { appendAuditLog } from "@/server/repositories/audit-logs";
import { reserveUniqueKeys } from "@/server/repositories/unique-keys";
import type { CurrentAdmin } from "@/server/services/admin-auth";
import { getOrder } from "@/server/services/orders";

const manualAddressSchema = z.object({
  fullName: z.string().trim().min(1).max(180),
  phone: z.string().trim().max(40).default(""),
  line1: z.string().trim().min(1).max(300),
  line2: z.string().trim().max(300).default(""),
  city: z.string().trim().min(1).max(120),
  state: z.string().trim().min(1).max(120),
  postalCode: z.string().trim().min(1).max(30),
  country: z.string().trim().min(1).max(120),
}).strict();

export const manualOrderCreateSchema = z.object({
  idempotencyKey: z.string().uuid().max(100),
  customerId: documentIdSchema.nullable().optional(),
  customerEmail: z.union([z.string().email().max(254), z.literal("")]).default(""),
  customerName: z.string().trim().min(1).max(180),
  phone: z.string().trim().max(40).default(""),
  warehouseId: documentIdSchema,
  paymentMethod: z.enum(["cod", "other_online"]),
  shippingAddress: manualAddressSchema,
  billingAddress: manualAddressSchema.optional(),
  items: z.array(z.object({
    productId: documentIdSchema,
    variantId: documentIdSchema,
    quantity: z.number().int().min(1).max(1000),
  }).strict()).min(1).max(100),
  shippingMinor: minorUnitsSchema.default(0),
  taxMinor: minorUnitsSchema.default(0),
  discountMinor: minorUnitsSchema.default(0),
  notes: z.string().max(2000).default(""),
}).strict();

function sha256(value: string): string {
  return createHash("sha256").update(value, "utf8").digest("hex");
}

/** Order-independent serialization so retries with reordered fields share one fingerprint. */
function stableStringify(value: unknown): string {
  if (value === null || typeof value !== "object") return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map(stableStringify).join(",")}]`;
  const entries = Object.entries(value as Record<string, unknown>)
    .filter(([, item]) => item !== undefined)
    .sort(([left], [right]) => left.localeCompare(right));
  return `{${entries.map(([key, item]) => `${JSON.stringify(key)}:${stableStringify(item)}`).join(",")}}`;
}

export async function createManualOrder(actor: CurrentAdmin, input: unknown, requestId: string) {
  const parsed = manualOrderCreateSchema.parse(input);
  const fingerprint = sha256(stableStringify({ ...parsed, idempotencyKey: undefined }));
  const db = getDatabase();
  const idempotencyRef = db.collection("idempotencyKeys").doc(sha256(`${actor.uid}:manual-order:${parsed.idempotencyKey}`));
  const orderRef = db.collection("orders").doc();
  const dateKey = new Date().toISOString().slice(0, 10).replaceAll("-", "");
  const counterRef = db.collection("orderCounters").doc(dateKey);
  const billingAddress = parsed.billingAddress ?? parsed.shippingAddress;

  const outcome = await db.runTransaction(async (transaction) => {
    const [idempotencySnapshot, counterSnapshot] = await Promise.all([
      transaction.get(idempotencyRef),
      transaction.get(counterRef),
    ]);
    if (idempotencySnapshot.exists) {
      const previous = idempotencyKeyDocumentSchema.parse(idempotencySnapshot.data());
      if (previous.state === "completed" && previous.requestFingerprint === fingerprint && previous.resultRef) {
        return { orderId: previous.resultRef, reused: true };
      }
      if (previous.state === "processing" || previous.requestFingerprint !== fingerprint) {
        throw new AppError("CONFLICT", "This idempotency key belongs to a different request", 409);
      }
    }
    if ((await transaction.get(orderRef)).exists) throw new AppError("CONFLICT", "The order already exists", 409);

    const productRefs = [...new Set(parsed.items.map((item) => item.productId))].map((id) => db.collection("products").doc(id));
    const variantRefs = parsed.items.map((item) => db.collection("products").doc(item.productId).collection("variants").doc(item.variantId));
    const [productSnapshots, variantSnapshots, inventorySnapshots] = await Promise.all([
      Promise.resolve(transaction.getAll(...productRefs)),
      Promise.resolve(transaction.getAll(...variantRefs)),
      Promise.all(parsed.items.map((item) => transaction.get(
        db.collection("inventory").where("warehouseId", "==", parsed.warehouseId).where("variantId", "==", item.variantId).limit(1),
      ))),
    ]);

    const products = new Map(productSnapshots.map((snapshot, index) => [productRefs[index].id, snapshot]));
    const seenVariants = new Set<string>();
    let currency = "";
    let subtotalMinor = 0;
    const lines: {
      productId: string; variantId: string; sku: string; name: string; quantity: number;
      unitPriceMinor: number; lineTotalMinor: number; currency: string;
      inventoryRef: FirebaseFirestore.DocumentReference; onHandQuantity: number; reservedQuantity: number;
    }[] = [];

    for (let index = 0; index < parsed.items.length; index += 1) {
      const item = parsed.items[index];
      if (seenVariants.has(item.variantId)) throw new AppError("VALIDATION_ERROR", "Combine duplicate variants into one line", 422);
      seenVariants.add(item.variantId);
      const productSnapshot = products.get(item.productId);
      if (!productSnapshot?.exists) throw new AppError("VALIDATION_ERROR", `Product ${item.productId} was not found`, 422);
      const product = productDocumentSchema.parse(productSnapshot.data());
      if (product.publicationStatus === "archived") throw new AppError("VALIDATION_ERROR", `${product.name} is archived`, 422);
      const variantSnapshot = variantSnapshots[index];
      if (!variantSnapshot.exists) throw new AppError("VALIDATION_ERROR", "A selected variant was not found", 422);
      const variant = productVariantDocumentSchema.safeParse(variantSnapshot.data());
      if (!variant.success || variant.data.status !== "active") throw new AppError("VALIDATION_ERROR", "A selected variant is unavailable", 422);
      if (currency && currency !== variant.data.currency) throw new AppError("VALIDATION_ERROR", "All items must use the same currency", 422);
      currency = variant.data.currency;
      const inventorySnapshot = inventorySnapshots[index];
      if (inventorySnapshot.empty) throw new AppError("VALIDATION_ERROR", "A selected variant has no stock in the chosen warehouse", 422);
      const inventoryDocument = inventorySnapshot.docs[0];
      const inventory = inventoryDocumentSchema.parse(inventoryDocument.data());
      if (inventory.deletedAt) throw new AppError("VALIDATION_ERROR", "A selected variant has archived stock", 422);
      if (inventory.onHandQuantity - inventory.reservedQuantity < item.quantity) {
        throw new AppError("CONFLICT", `Insufficient stock for ${variant.data.sku}`, 409);
      }
      const lineTotalMinor = addMinorUnits(variant.data.sellingPriceMinor * item.quantity);
      subtotalMinor = addMinorUnits(subtotalMinor, lineTotalMinor);
      const attributeLabel = variant.data.attributes.map((attribute) => attribute.label).join(" / ");
      lines.push({
        productId: item.productId,
        variantId: item.variantId,
        sku: variant.data.sku,
        name: attributeLabel ? `${product.name} · ${attributeLabel}` : product.name,
        quantity: item.quantity,
        unitPriceMinor: variant.data.sellingPriceMinor,
        lineTotalMinor,
        currency: variant.data.currency,
        inventoryRef: inventoryDocument.ref,
        onHandQuantity: inventory.onHandQuantity,
        reservedQuantity: inventory.reservedQuantity,
      });
    }

    const totalMinor = addMinorUnits(subtotalMinor, parsed.shippingMinor, parsed.taxMinor);
    if (parsed.discountMinor > totalMinor) throw new AppError("VALIDATION_ERROR", "Discount cannot exceed the order total", 422);
    const nextCounter = (typeof counterSnapshot.data()?.value === "number" ? counterSnapshot.data()!.value : 0) + 1;
    const orderNumber = `BM-${dateKey}-${String(nextCounter).padStart(4, "0")}`;

    // All reads are complete; reserve the order number before writing any state.
    await reserveUniqueKeys(transaction, [{
      namespace: "order-number",
      value: orderNumber,
      ownerCollection: "orders",
      ownerId: orderRef.id,
      actorId: actor.uid,
    }]);

    transaction.set(counterRef, { date: dateKey, value: nextCounter, updatedAt: FieldValue.serverTimestamp() }, { merge: true });
    transaction.create(orderRef, {
      orderNumber,
      customerId: parsed.customerId ?? null,
      customerEmail: parsed.customerEmail,
      customerName: parsed.customerName,
      status: "confirmed",
      paymentStatus: parsed.paymentMethod === "cod" ? "cod_due" : "paid",
      fulfillmentStatus: "unfulfilled",
      paymentMethod: parsed.paymentMethod,
      currency,
      subtotalMinor,
      discountMinor: parsed.discountMinor,
      shippingMinor: parsed.shippingMinor,
      taxMinor: parsed.taxMinor,
      totalMinor: totalMinor - parsed.discountMinor,
      items: lines.map(({ sku, name, quantity, unitPriceMinor, lineTotalMinor, currency: itemCurrency, productId, variantId }) => ({
        productId, variantId, sku, name, quantity, unitPriceMinor, lineTotalMinor, currency: itemCurrency, imageUrl: "",
      })),
      shippingAddress: parsed.shippingAddress,
      billingAddress,
      couponCode: null,
      notes: parsed.notes,
      internalNotes: `Manual order created by ${actor.email}`,
      cancelledReason: null,
      warehouseId: parsed.warehouseId,
      stockDeducted: true,
      schemaVersion: 1,
      createdAt: FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp(),
      createdBy: actor.uid,
      updatedBy: actor.uid,
    });

    for (const line of lines) {
      transaction.update(line.inventoryRef, {
        onHandQuantity: line.onHandQuantity - line.quantity,
        reservedQuantity: line.reservedQuantity,
        updatedAt: FieldValue.serverTimestamp(),
        updatedBy: actor.uid,
      });
      const movement = inventoryMovementWriteSchema.parse({
        warehouseId: parsed.warehouseId,
        variantId: line.variantId,
        movementType: "consumption",
        quantityDelta: -line.quantity,
        referenceType: "order",
        referenceId: orderRef.id,
        reason: `Manual order ${orderNumber}`,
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
    }

    transaction.create(orderRef.collection("events").doc(), {
      type: "status_changed",
      fromStatus: null,
      toStatus: "confirmed",
      note: `Manual order created; stock consumed from warehouse ${parsed.warehouseId}`,
      actorId: actor.uid,
      schemaVersion: 1,
      createdAt: FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp(),
      createdBy: actor.uid,
      updatedBy: actor.uid,
    });
    transaction.set(idempotencyRef, {
      schemaVersion: 1,
      actorId: actor.uid,
      operation: "manual-order.create",
      keyDigest: idempotencyRef.id,
      requestFingerprint: fingerprint,
      state: "completed",
      responseStatus: 201,
      resultRef: orderRef.id,
      expiresAt: Timestamp.fromDate(new Date(Date.now() + 86_400_000)),
      createdAt: FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp(),
    });
    appendAuditLog(transaction, {
      actorId: actor.uid,
      actorType: "admin",
      action: "order.manual_created",
      resourceType: "order",
      resourceId: orderRef.id,
      requestId,
      changeSummary: { changedFields: ["items", "status", "paymentStatus", "stockDeducted"] },
      metadata: { orderNumber, itemCount: lines.length, warehouseId: parsed.warehouseId, totalMinor: totalMinor - parsed.discountMinor },
    });
    return { orderId: orderRef.id, reused: false };
  });

  return { ...(await getOrder(outcome.orderId)), reused: outcome.reused };
}
