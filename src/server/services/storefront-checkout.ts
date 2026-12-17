import "server-only";
import { createHash, randomUUID } from "node:crypto";
import { FieldValue, Timestamp } from "firebase-admin/firestore";
import { z } from "zod";
import { AppError } from "@/lib/api/errors";
import { getDatabase } from "@/server/db/firestore";
import { productDocumentSchema, productVariantDocumentSchema } from "@/server/db/schemas/catalog";
import { documentIdSchema } from "@/server/db/schemas/common";
import { inventoryDocumentSchema } from "@/server/db/schemas/inventory";
import { idempotencyKeyDocumentSchema } from "@/server/db/schemas/operations";
import { appendAuditLog } from "@/server/repositories/audit-logs";
import { reserveUniqueKeys } from "@/server/repositories/unique-keys";
import { validateCoupon } from "@/server/services/coupons";

const addressSchema = z.object({
  fullName: z.string().trim().min(1).max(180),
  phone: z.string().trim().min(5).max(40),
  line1: z.string().trim().min(1).max(240),
  line2: z.string().trim().max(240).default(""),
  city: z.string().trim().min(1).max(120),
  state: z.string().trim().min(1).max(120),
  postalCode: z.string().trim().min(3).max(24),
  country: z.string().trim().min(2).max(80).default("India"),
}).strict();

export const storefrontCheckoutSchema = z.object({
  idempotencyKey: z.string().uuid().max(100),
  customerName: z.string().trim().min(1).max(180),
  customerEmail: z.string().trim().email().max(254),
  phone: z.string().trim().min(5).max(40),
  shippingAddress: addressSchema,
  billingAddress: addressSchema.optional(),
  items: z.array(z.object({
    productId: documentIdSchema,
    variantId: documentIdSchema,
    quantity: z.number().int().min(1).max(100),
  }).strict()).min(1).max(50),
  couponCode: z.string().trim().max(64).optional().default(""),
  shippingRateId: z.union([documentIdSchema, z.literal("")]).optional().default(""),
  notes: z.string().trim().max(1000).optional().default(""),
}).strict();

function sha256(value: string): string {
  return createHash("sha256").update(value, "utf8").digest("hex");
}

function stableStringify(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(stableStringify).join(",")}]`;
  if (value && typeof value === "object") {
    const entries = Object.entries(value as Record<string, unknown>)
      .filter(([, v]) => v !== undefined)
      .sort(([a], [b]) => a.localeCompare(b));
    return `{${entries.map(([k, v]) => `${JSON.stringify(k)}:${stableStringify(v)}`).join(",")}}`;
  }
  return JSON.stringify(value);
}

export interface StorefrontOrderConfirmation {
  orderId: string;
  orderNumber: string;
  confirmationToken: string;
  status: string;
  paymentMethod: "cod";
  paymentStatus: "cod_due";
  currency: string;
  subtotalMinor: number;
  discountMinor: number;
  shippingMinor: number;
  taxMinor: number;
  totalMinor: number;
  items: {
    productId: string;
    variantId: string;
    sku: string;
    name: string;
    quantity: number;
    unitPriceMinor: number;
    lineTotalMinor: number;
    currency: string;
  }[];
  shippingAddress: z.infer<typeof addressSchema>;
}

export async function placeStorefrontCodOrder(
  input: unknown,
  requestId: string,
  customerId: string | null = null,
): Promise<StorefrontOrderConfirmation> {
  const parsed = storefrontCheckoutSchema.parse(input);
  const variantIds = parsed.items.map((item) => item.variantId);
  if (new Set(variantIds).size !== variantIds.length) {
    throw new AppError("VALIDATION_ERROR", "Duplicate variants in cart; combine quantities first.", 422);
  }

  const db = getDatabase();
  const fingerprint = sha256(stableStringify({ ...parsed, idempotencyKey: undefined }));
  const idemRef = db.collection("idempotencyKeys").doc(sha256(`storefront:cod-order:${parsed.idempotencyKey}`));
  const orderRef = db.collection("orders").doc();
  const dateKey = new Date().toISOString().slice(0, 10).replace(/-/g, "");
  const counterRef = db.collection("orderCounters").doc(dateKey);

  // Pre-read shipping rate if provided
  let shippingMinor = 0;
  if (parsed.shippingRateId) {
    const rateSnap = await db.collection("shippingRates").doc(parsed.shippingRateId).get();
    if (!rateSnap.exists) throw new AppError("VALIDATION_ERROR", "Selected shipping method is unavailable.", 422);
    const rateData = rateSnap.data() as Record<string, unknown>;
    if (rateData.status !== "active") throw new AppError("VALIDATION_ERROR", "Selected shipping method is inactive.", 422);
    shippingMinor = z.number().int().min(0).max(1_000_000_000).parse(rateData.rateMinor ?? 0);
  }

  const result = await db.runTransaction(async (tx) => {
    const [idemSnap, counterSnap] = await Promise.all([tx.get(idemRef), tx.get(counterRef)]);
    if (idemSnap.exists) {
      const existing = idempotencyKeyDocumentSchema.safeParse(idemSnap.data());
      if (existing.success && existing.data.state === "completed" && existing.data.resultRef) {
        if (existing.data.requestFingerprint !== fingerprint) {
          throw new AppError("CONFLICT", "Idempotency key was already used with different order details.", 409);
        }
        return { reused: true as const, orderId: existing.data.resultRef };
      }
      if (existing.success && existing.data.state === "processing") {
        throw new AppError("CONFLICT", "Order is already being processed.", 409);
      }
    }

    const uniqueProductIds = [...new Set(parsed.items.map((item) => item.productId))];
    const productRefs = uniqueProductIds.map((id) => db.collection("products").doc(id));
    const variantRefs = parsed.items.map((item) => db.collection("products").doc(item.productId).collection("variants").doc(item.variantId));

    const [productSnaps, variantSnaps, inventorySnaps] = await Promise.all([
      tx.getAll(...productRefs),
      tx.getAll(...variantRefs),
      Promise.all(parsed.items.map((item) => tx.get(db.collection("inventory").where("variantId", "==", item.variantId).limit(10)))),
    ]);

    const productMap = new Map<string, z.infer<typeof productDocumentSchema>>();
    productSnaps.forEach((snap) => {
      if (!snap.exists) throw new AppError("VALIDATION_ERROR", "One or more products are no longer available.", 422);
      const prod = productDocumentSchema.parse(snap.data());
      if (prod.publicationStatus !== "published") {
        throw new AppError("VALIDATION_ERROR", `${prod.name} is not available for purchase.`, 422);
      }
      productMap.set(snap.id, prod);
    });

    let currency = "";
    let subtotalMinor = 0;
    const couponItems: { productId: string; categoryIds: string[]; quantity: number; unitPriceMinor: number; lineTotalMinor: number }[] = [];
    const lineSnapshots: StorefrontOrderConfirmation["items"] = [];
    const inventoryUpdates: {
      ref: FirebaseFirestore.DocumentReference;
      warehouseId: string;
      variantId: string;
      sku: string;
      newOnHand: number;
      qty: number;
    }[] = [];

    for (let i = 0; i < parsed.items.length; i++) {
      const item = parsed.items[i];
      const vSnap = variantSnaps[i];
      if (!vSnap.exists) throw new AppError("VALIDATION_ERROR", "Selected product variant was not found.", 422);
      const variant = productVariantDocumentSchema.parse(vSnap.data());
      if (variant.status !== "active") {
        throw new AppError("VALIDATION_ERROR", `Variant ${variant.sku} is currently unavailable.`, 422);
      }
      const product = productMap.get(item.productId)!;
      if (!currency) currency = variant.currency;
      else if (variant.currency !== currency) {
        throw new AppError("VALIDATION_ERROR", "All items in an order must use the same currency.", 422);
      }

      // Find an inventory record with enough available stock
      let chosenInv: { ref: FirebaseFirestore.DocumentReference; data: z.infer<typeof inventoryDocumentSchema> } | null = null;
      for (const invDoc of inventorySnaps[i].docs) {
        const invParsed = inventoryDocumentSchema.safeParse(invDoc.data());
        if (!invParsed.success || invParsed.data.deletedAt) continue;
        const available = invParsed.data.onHandQuantity - invParsed.data.reservedQuantity;
        if (available >= item.quantity) {
          chosenInv = { ref: invDoc.ref, data: invParsed.data };
          break;
        }
      }
      if (!chosenInv) {
        throw new AppError("CONFLICT", `Insufficient stock for ${product.name} (${variant.sku}).`, 409);
      }

      const unitPriceMinor = variant.sellingPriceMinor;
      const lineTotalMinor = unitPriceMinor * item.quantity;
      subtotalMinor = subtotalMinor + lineTotalMinor;

      const attrLabel = variant.attributes.map((a) => a.label).filter(Boolean).join(" / ");
      lineSnapshots.push({
        productId: item.productId,
        variantId: item.variantId,
        sku: variant.sku,
        name: attrLabel ? `${product.name} (${attrLabel})` : product.name,
        quantity: item.quantity,
        unitPriceMinor,
        lineTotalMinor,
        currency,
      });

      couponItems.push({
        productId: item.productId,
        categoryIds: product.categoryIds,
        quantity: item.quantity,
        unitPriceMinor,
        lineTotalMinor,
      });

      inventoryUpdates.push({
        ref: chosenInv.ref,
        warehouseId: chosenInv.data.warehouseId,
        variantId: item.variantId,
        sku: variant.sku,
        newOnHand: chosenInv.data.onHandQuantity - item.quantity,
        qty: item.quantity,
      });
    }

    // Validate coupon against server-computed subtotal
    let discountMinor = 0;
    let appliedCouponCode: string | null = null;
    if (parsed.couponCode.trim()) {
      const couponResult = await validateCoupon(parsed.couponCode.trim(), {
        subtotalMinor,
        items: couponItems,
        customerEmail: parsed.customerEmail,
      });
      if (!couponResult.valid) {
        throw new AppError("VALIDATION_ERROR", couponResult.message || "Coupon is not valid for this order.", 422);
      }
      discountMinor = couponResult.discountMinor;
      appliedCouponCode = couponResult.code;
    }

    const taxMinor = 0;
    const totalMinor = Math.max(0, subtotalMinor - discountMinor + shippingMinor + taxMinor);

    const currentCounter = counterSnap.exists ? Number((counterSnap.data() as Record<string, unknown>).value ?? 0) : 0;
    const nextCounter = currentCounter + 1;
    const orderNumber = `BM-${dateKey}-${String(nextCounter).padStart(4, "0")}`;
    const confirmationToken = randomUUID();

    await reserveUniqueKeys(tx, [
      { namespace: "order-number", value: orderNumber, ownerCollection: "orders", ownerId: orderRef.id, actorId: "storefront-guest" },
    ]);

    tx.set(counterRef, { date: dateKey, value: nextCounter, updatedAt: FieldValue.serverTimestamp() }, { merge: true });

    const billingAddress = parsed.billingAddress ?? parsed.shippingAddress;
    tx.create(orderRef, {
      schemaVersion: 1,
      orderNumber,
      confirmationToken,
      customerId,
      customerEmail: parsed.customerEmail.toLowerCase(),
      customerName: parsed.customerName,
      status: "confirmed",
      paymentStatus: "cod_due",
      fulfillmentStatus: "unfulfilled",
      paymentMethod: "cod",
      currency,
      subtotalMinor,
      discountMinor,
      shippingMinor,
      taxMinor,
      totalMinor,
      items: lineSnapshots.map((l) => ({ ...l, imageUrl: "" })),
      shippingAddress: parsed.shippingAddress,
      billingAddress,
      couponCode: appliedCouponCode,
      notes: parsed.notes,
      internalNotes: "Placed via storefront COD checkout",
      cancelledReason: null,
      warehouseId: inventoryUpdates[0]?.warehouseId ?? null,
      stockDeducted: true,
      createdAt: FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp(),
      createdBy: "storefront-guest",
      updatedBy: "storefront-guest",
    });

    for (const inv of inventoryUpdates) {
      tx.update(inv.ref, {
        onHandQuantity: inv.newOnHand,
        updatedAt: FieldValue.serverTimestamp(),
        updatedBy: "storefront-guest",
      });
      tx.create(db.collection("inventoryMovements").doc(), {
        schemaVersion: 1,
        inventoryId: inv.ref.id,
        warehouseId: inv.warehouseId,
        variantId: inv.variantId,
        type: "consumption",
        quantityDelta: -inv.qty,
        referenceType: "order",
        referenceId: orderRef.id,
        reason: `Storefront COD order ${orderNumber}`,
        actorId: "storefront-guest",
        createdAt: FieldValue.serverTimestamp(),
        updatedAt: FieldValue.serverTimestamp(),
        createdBy: "storefront-guest",
        updatedBy: "storefront-guest",
      });
    }

    tx.create(orderRef.collection("events").doc(), {
      schemaVersion: 1,
      type: "status_changed",
      fromStatus: null,
      toStatus: "confirmed",
      note: `Storefront COD order ${orderNumber} placed`,
      actorId: "storefront-guest",
      createdAt: FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp(),
      createdBy: "storefront-guest",
      updatedBy: "storefront-guest",
    });

    tx.set(idemRef, {
      schemaVersion: 1,
      actorId: "storefront-guest",
      operation: "storefront.cod-order",
      keyDigest: sha256(parsed.idempotencyKey),
      requestFingerprint: fingerprint,
      state: "completed",
      responseStatus: 201,
      resultRef: orderRef.id,
      expiresAt: Timestamp.fromDate(new Date(Date.now() + 24 * 60 * 60 * 1000)),
      createdAt: FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp(),
    });

    appendAuditLog(tx, {
      actorId: "storefront-guest",
      actorType: "customer",
      action: "storefront.order.created",
      resourceType: "order",
      resourceId: orderRef.id,
      requestId,
      changeSummary: { changedFields: ["status", "items", "totalMinor"] },
      metadata: { orderNumber, totalMinor, currency },
    });

    return {
      reused: false as const,
      confirmation: {
        orderId: orderRef.id,
        orderNumber,
        confirmationToken,
        status: "confirmed",
        paymentMethod: "cod" as const,
        paymentStatus: "cod_due" as const,
        currency,
        subtotalMinor,
        discountMinor,
        shippingMinor,
        taxMinor,
        totalMinor,
        items: lineSnapshots,
        shippingAddress: parsed.shippingAddress,
      },
    };
  });

  if (result.reused) {
    const snap = await db.collection("orders").doc(result.orderId).get();
    const d = snap.data() as Record<string, unknown>;
    return {
      orderId: snap.id,
      orderNumber: String(d.orderNumber ?? ""),
      confirmationToken: String(d.confirmationToken ?? ""),
      status: String(d.status ?? "confirmed"),
      paymentMethod: "cod",
      paymentStatus: "cod_due",
      currency: String(d.currency ?? "INR"),
      subtotalMinor: Number(d.subtotalMinor ?? 0),
      discountMinor: Number(d.discountMinor ?? 0),
      shippingMinor: Number(d.shippingMinor ?? 0),
      taxMinor: Number(d.taxMinor ?? 0),
      totalMinor: Number(d.totalMinor ?? 0),
      items: (Array.isArray(d.items) ? d.items : []) as StorefrontOrderConfirmation["items"],
      shippingAddress: d.shippingAddress as StorefrontOrderConfirmation["shippingAddress"],
    };
  }

  return result.confirmation;
}
