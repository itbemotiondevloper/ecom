import "server-only";
import { FieldValue, Timestamp } from "firebase-admin/firestore";
import { z } from "zod";
import { AppError } from "@/lib/api/errors";
import { getDatabase } from "@/server/db/firestore";
import { queryPage } from "@/server/db/pagination";
import {
  inventoryDocumentSchema,
  inventoryMovementDocumentSchema,
  inventoryMovementWriteSchema,
  warehouseDocumentSchema,
  warehouseUpdateSchema,
  warehouseWriteSchema,
} from "@/server/db/schemas/inventory";
import { productDocumentSchema, productVariantDocumentSchema } from "@/server/db/schemas/catalog";
import { inventoryDocumentId } from "@/server/db/unique-key-codec";
import { appendAuditLog } from "@/server/repositories/audit-logs";
import type { CurrentAdmin } from "@/server/services/admin-auth";

export const inventoryListQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(100).default(25),
  cursor: z.string().max(1200).optional(),
  warehouseId: z.string().min(1).max(150).optional(),
  productId: z.string().min(1).max(150).optional(),
}).strict();

export const inventoryCreateSchema = z.object({
  warehouseId: z.string().min(1).max(150),
  variantId: z.string().min(1).max(150),
  productId: z.string().min(1).max(150).optional(),
  onHandQuantity: z.number().int().min(0).max(2_000_000_000),
  lowStockThreshold: z.number().int().min(0).max(2_000_000_000).default(5),
  reason: z.string().trim().min(2).max(500).default("Initial stock"),
}).strict();

export const inventoryAdjustSchema = z.object({
  quantityDelta: z.number().int().min(-2_000_000_000).max(2_000_000_000).refine((value) => value !== 0, "Enter a non-zero quantity"),
  lowStockThreshold: z.number().int().min(0).max(2_000_000_000).optional(),
  reason: z.string().trim().min(2).max(500),
}).strict();

export const warehouseListQuerySchema = z.object({ limit: z.coerce.number().int().min(1).max(100).default(50), cursor: z.string().max(1200).optional() }).strict();

function iso(value: Timestamp | null | undefined) {
  return value ? value.toDate().toISOString() : null;
}

type VariantInfo = { variantId: string; sku: string; productId: string; productName: string; status: string; sellingPriceMinor: number; currency: string; availableQuantity: number };

async function resolveVariantInfo(variantIds: readonly string[]): Promise<Map<string, VariantInfo>> {
  const map = new Map<string, VariantInfo>();
  if (variantIds.length === 0) return map;
  const wanted = new Set(variantIds);
  const db = getDatabase();
  const snapshot = await db.collectionGroup("variants").limit(500).get();
  const matched = snapshot.docs.filter((document) => wanted.has(document.id));
  const productIds = [...new Set(matched.map((document) => document.ref.parent.parent?.id).filter((id): id is string => Boolean(id)))];
  const products = productIds.length ? await db.getAll(...productIds.map((id) => db.collection("products").doc(id))) : [];
  const names = new Map<string, string>();
  for (const product of products) {
    if (!product.exists) continue;
    const parsed = productDocumentSchema.safeParse(product.data());
    names.set(product.id, parsed.success ? parsed.data.name : "Untitled product");
  }
  for (const document of matched) {
    const parsed = productVariantDocumentSchema.safeParse(document.data());
    const productId = document.ref.parent.parent?.id ?? "";
    map.set(document.id, {
      variantId: document.id,
      sku: parsed.success ? parsed.data.sku : "—",
      productId,
      productName: names.get(productId) ?? "Product",
      status: parsed.success ? parsed.data.status : "inactive",
      sellingPriceMinor: parsed.success ? parsed.data.sellingPriceMinor : 0,
      currency: parsed.success ? parsed.data.currency : "INR",
      availableQuantity: 0,
    });
  }
  return map;
}

async function resolveSingleVariant(db: ReturnType<typeof getDatabase>, productId: string | undefined, variantId: string) {
  if (productId) {
    const snap = await db.collection("products").doc(productId).collection("variants").doc(variantId).get();
    return snap.exists ? { productId, variantId, data: snap.data()! } : null;
  }
  const snapshot = await db.collectionGroup("variants").limit(500).get();
  const document = snapshot.docs.find((entry) => entry.id === variantId);
  if (!document) return null;
  const resolvedProductId = document.ref.parent.parent?.id ?? "";
  return { productId: resolvedProductId, variantId, data: document.data() };
}

function stockState(onHand: number, reserved: number, threshold: number) {
  const available = Math.max(0, onHand - reserved);
  if (available <= 0) return "out_of_stock" as const;
  if (available <= threshold) return "low_stock" as const;
  return "in_stock" as const;
}

async function resolveWarehouses(ids: readonly string[]) {
  const unique = [...new Set(ids.filter(Boolean))];
  if (unique.length === 0) return new Map<string, string>();
  const db = getDatabase();
  const documents = await db.getAll(...unique.map((id) => db.collection("warehouses").doc(id)));
  const map = new Map<string, string>();
  for (const document of documents) {
    if (!document.exists) continue;
    const parsed = warehouseDocumentSchema.safeParse(document.data());
    map.set(document.id, parsed.success ? parsed.data.name : "Warehouse");
  }
  return map;
}

export async function listInventory(options: z.infer<typeof inventoryListQuerySchema>) {
  const filters: { field: string; operator: "=="; value: string }[] = [];
  if (options.warehouseId) filters.push({ field: "warehouseId", operator: "==", value: options.warehouseId });
  if (options.productId) filters.push({ field: "productId", operator: "==", value: options.productId });
  const page = await queryPage(getDatabase().collection("inventory"), inventoryDocumentSchema, {
    limit: options.limit,
    cursor: options.cursor,
    sortField: "updatedAt",
    direction: "desc",
    allowedSortFields: ["updatedAt"],
    allowedFilters: ["warehouseId", "productId"],
    filters,
  });
  const variants = await resolveVariantInfo(page.items.map(({ data }) => data.variantId));
  const warehouses = await resolveWarehouses(page.items.map(({ data }) => data.warehouseId));
  return {
    items: page.items.map(({ id, data }) => {
      const variant = variants.get(data.variantId);
      return {
        id,
        warehouseId: data.warehouseId,
        warehouseName: warehouses.get(data.warehouseId) ?? "Warehouse",
        variantId: data.variantId,
        sku: variant?.sku ?? "—",
        productName: variant?.productName ?? "Unknown product",
        onHandQuantity: data.onHandQuantity,
        reservedQuantity: data.reservedQuantity,
        availableQuantity: Math.max(0, data.onHandQuantity - data.reservedQuantity),
        lowStockThreshold: data.lowStockThreshold,
        state: stockState(data.onHandQuantity, data.reservedQuantity, data.lowStockThreshold),
        updatedAt: iso(data.updatedAt),
      };
    }),
    nextCursor: page.nextCursor,
  };
}

export async function getInventory(id: string) {
  const snapshot = await getDatabase().collection("inventory").doc(id).get();
  if (!snapshot.exists) throw new AppError("NOT_FOUND", "Inventory record was not found", 404);
  const data = inventoryDocumentSchema.parse(snapshot.data());
  const variants = await resolveVariantInfo([data.variantId]);
  const warehouses = await resolveWarehouses([data.warehouseId]);
  const variant = variants.get(data.variantId);
  return {
    id,
    warehouseId: data.warehouseId,
    warehouseName: warehouses.get(data.warehouseId) ?? "Warehouse",
    variantId: data.variantId,
    productId: data.productId ?? variant?.productId ?? null,
    sku: variant?.sku ?? "—",
    productName: variant?.productName ?? "Unknown product",
    onHandQuantity: data.onHandQuantity,
    reservedQuantity: data.reservedQuantity,
    availableQuantity: Math.max(0, data.onHandQuantity - data.reservedQuantity),
    lowStockThreshold: data.lowStockThreshold,
    state: stockState(data.onHandQuantity, data.reservedQuantity, data.lowStockThreshold),
    updatedAt: iso(data.updatedAt),
  };
}

export async function listStockOptions() {
  const db = getDatabase();
  const [warehouseSnapshot, variantSnapshot, inventorySnapshot] = await Promise.all([
    db.collection("warehouses").where("status", "==", "active").limit(100).get(),
    db.collectionGroup("variants").limit(300).get(),
    db.collection("inventory").limit(500).get(),
  ]);
  const warehouses = warehouseSnapshot.docs.flatMap((document) => {
    const parsed = warehouseDocumentSchema.safeParse(document.data());
    return parsed.success ? [{ id: document.id, name: parsed.data.name, code: parsed.data.code }] : [];
  }).sort((a, b) => a.name.localeCompare(b.name));
  const variants = await resolveVariantInfo(variantSnapshot.docs.map((document) => document.id));
  const available = new Map<string, number>();
  for (const document of inventorySnapshot.docs) {
    const parsed = inventoryDocumentSchema.safeParse(document.data());
    if (!parsed.success || parsed.data.deletedAt) continue;
    available.set(parsed.data.variantId, (available.get(parsed.data.variantId) ?? 0) + Math.max(0, parsed.data.onHandQuantity - parsed.data.reservedQuantity));
  }
  return {
    warehouses,
    variants: [...variants.values()]
      .map((variant) => ({ ...variant, availableQuantity: available.get(variant.variantId) ?? 0 }))
      .filter((variant) => variant.status !== "archived")
      .sort((a, b) => a.productName.localeCompare(b.productName) || a.sku.localeCompare(b.sku)),
  };
}

export async function createInventory(actor: CurrentAdmin, input: unknown, requestId: string) {
  const parsed = inventoryCreateSchema.parse(input);
  const db = getDatabase();
  const variant = await resolveSingleVariant(db, parsed.productId, parsed.variantId);
  if (!variant) throw new AppError("VALIDATION_ERROR", "Select an existing product variant", 422);
  const variantParsed = productVariantDocumentSchema.safeParse(variant.data);
  if (!variantParsed.success || variantParsed.data.status === "archived") {
    throw new AppError("VALIDATION_ERROR", "The selected variant is unavailable", 422);
  }
  const productId = variant.productId;
  const ref = db.collection("inventory").doc(inventoryDocumentId(parsed.warehouseId, parsed.variantId));
  await db.runTransaction(async (transaction) => {
    const [warehouseSnapshot, duplicate] = await Promise.all([
      transaction.get(db.collection("warehouses").doc(parsed.warehouseId)),
      transaction.get(db.collection("inventory").where("warehouseId", "==", parsed.warehouseId).where("variantId", "==", parsed.variantId).limit(1)),
    ]);
    if (!warehouseSnapshot.exists) throw new AppError("VALIDATION_ERROR", "Select an existing warehouse", 422);
    const warehouse = warehouseDocumentSchema.parse(warehouseSnapshot.data());
    if (warehouse.status !== "active") throw new AppError("VALIDATION_ERROR", "Select an active warehouse", 422);
    if (!duplicate.empty) throw new AppError("CONFLICT", "This variant already has stock in the selected warehouse", 409);

    transaction.create(ref, {
      warehouseId: parsed.warehouseId,
      variantId: parsed.variantId,
      productId,
      onHandQuantity: parsed.onHandQuantity,
      reservedQuantity: 0,
      lowStockThreshold: parsed.lowStockThreshold,
      schemaVersion: 1,
      createdAt: FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp(),
      createdBy: actor.uid,
      updatedBy: actor.uid,
    });
    if (parsed.onHandQuantity > 0) {
      const movement = inventoryMovementWriteSchema.parse({
        warehouseId: parsed.warehouseId,
        variantId: parsed.variantId,
        movementType: "receipt",
        quantityDelta: parsed.onHandQuantity,
        referenceType: "inventory",
        referenceId: ref.id,
        reason: parsed.reason,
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
    appendAuditLog(transaction, { actorId: actor.uid, actorType: "admin", action: "inventory.created", resourceType: "inventory", resourceId: ref.id, requestId, changeSummary: { changedFields: ["onHandQuantity", "lowStockThreshold"] }, metadata: { warehouseId: parsed.warehouseId, variantId: parsed.variantId } });
  });
  return getInventory(ref.id);
}

export async function adjustInventory(actor: CurrentAdmin, id: string, input: unknown, requestId: string) {
  const parsed = inventoryAdjustSchema.parse(input);
  const db = getDatabase();
  const ref = db.collection("inventory").doc(id);
  await db.runTransaction(async (transaction) => {
    const snapshot = await transaction.get(ref);
    if (!snapshot.exists) throw new AppError("NOT_FOUND", "Inventory record was not found", 404);
    const current = inventoryDocumentSchema.parse(snapshot.data());
    if (current.deletedAt) throw new AppError("CONFLICT", "Archived inventory cannot be adjusted", 409);
    const nextOnHand = current.onHandQuantity + parsed.quantityDelta;
    if (nextOnHand < 0) throw new AppError("VALIDATION_ERROR", "Stock cannot fall below zero", 422);
    if (nextOnHand < current.reservedQuantity) throw new AppError("CONFLICT", "On-hand stock cannot fall below the reserved quantity", 409);
    const threshold = parsed.lowStockThreshold ?? current.lowStockThreshold;
    transaction.update(ref, { onHandQuantity: nextOnHand, lowStockThreshold: threshold, updatedAt: FieldValue.serverTimestamp(), updatedBy: actor.uid });
    const movement = inventoryMovementWriteSchema.parse({
      warehouseId: current.warehouseId,
      variantId: current.variantId,
      movementType: parsed.quantityDelta > 0 ? "adjustment_increase" : "adjustment_decrease",
      quantityDelta: parsed.quantityDelta,
      referenceType: "inventory",
      referenceId: id,
      reason: parsed.reason,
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
    appendAuditLog(transaction, { actorId: actor.uid, actorType: "admin", action: "inventory.adjusted", resourceType: "inventory", resourceId: id, requestId, changeSummary: { changedFields: ["onHandQuantity", "lowStockThreshold"] }, metadata: { delta: parsed.quantityDelta, reason: parsed.reason } });
  });
  return getInventory(id);
}

export async function archiveInventory(actor: CurrentAdmin, id: string, requestId: string) {
  const db = getDatabase();
  const ref = db.collection("inventory").doc(id);
  await db.runTransaction(async (transaction) => {
    const snapshot = await transaction.get(ref);
    if (!snapshot.exists) throw new AppError("NOT_FOUND", "Inventory record was not found", 404);
    const current = inventoryDocumentSchema.parse(snapshot.data());
    if (current.deletedAt) return;
    if (current.reservedQuantity > 0) throw new AppError("CONFLICT", "Stock with active reservations cannot be archived", 409);
    transaction.update(ref, { deletedAt: FieldValue.serverTimestamp(), deletedBy: actor.uid, updatedAt: FieldValue.serverTimestamp(), updatedBy: actor.uid });
    appendAuditLog(transaction, { actorId: actor.uid, actorType: "admin", action: "inventory.archived", resourceType: "inventory", resourceId: id, requestId, changeSummary: { changedFields: ["deletedAt"] }, metadata: {} });
  });
  return { id, archived: true };
}

export const movementListQuerySchema = z.object({ limit: z.coerce.number().int().min(1).max(100).default(25), cursor: z.string().max(1200).optional() }).strict();

export async function listMovements(id: string, options: z.infer<typeof movementListQuerySchema>) {
  const db = getDatabase();
  const snapshot = await db.collection("inventory").doc(id).get();
  if (!snapshot.exists) throw new AppError("NOT_FOUND", "Inventory record was not found", 404);
  const inventory = inventoryDocumentSchema.parse(snapshot.data());
  const page = await queryPage(db.collection("inventoryMovements"), inventoryMovementDocumentSchema, {
    limit: options.limit,
    cursor: options.cursor,
    sortField: "movedAt",
    direction: "desc",
    allowedSortFields: ["movedAt"],
    allowedFilters: ["warehouseId", "variantId"],
    filters: [
      { field: "warehouseId", operator: "==", value: inventory.warehouseId },
      { field: "variantId", operator: "==", value: inventory.variantId },
    ],
  });
  return {
    items: page.items.map(({ id: movementId, data }) => ({
      id: movementId,
      movementType: data.movementType,
      quantityDelta: data.quantityDelta,
      reason: data.reason,
      referenceType: data.referenceType,
      referenceId: data.referenceId,
      actorId: data.actorId,
      movedAt: iso(data.movedAt),
    })),
    nextCursor: page.nextCursor,
  };
}

export async function listWarehouses(options: z.infer<typeof warehouseListQuerySchema>) {
  const page = await queryPage(getDatabase().collection("warehouses"), warehouseDocumentSchema, {
    limit: options.limit,
    cursor: options.cursor,
    sortField: "createdAt",
    direction: "desc",
    allowedSortFields: ["createdAt"],
    allowedFilters: [],
  });
  return {
    items: page.items.map(({ id, data }) => ({
      id,
      name: data.name,
      code: data.code,
      city: data.city,
      state: data.state,
      country: data.country,
      status: data.status,
      createdAt: iso(data.createdAt),
    })),
    nextCursor: page.nextCursor,
  };
}

export async function createWarehouse(actor: CurrentAdmin, input: unknown, requestId: string) {
  const parsed = warehouseWriteSchema.parse(input);
  const db = getDatabase();
  const ref = db.collection("warehouses").doc();
  await db.runTransaction(async (transaction) => {
    const duplicate = await transaction.get(db.collection("warehouses").where("code", "==", parsed.code).limit(1));
    if (!duplicate.empty) throw new AppError("CONFLICT", "A warehouse with this code already exists", 409);
    transaction.create(ref, {
      ...parsed,
      schemaVersion: 1,
      createdAt: FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp(),
      createdBy: actor.uid,
      updatedBy: actor.uid,
    });
    appendAuditLog(transaction, { actorId: actor.uid, actorType: "admin", action: "warehouse.created", resourceType: "warehouse", resourceId: ref.id, requestId, changeSummary: { changedFields: ["name", "code"] }, metadata: {} });
  });
  return { id: ref.id, ...parsed };
}

export async function updateWarehouse(actor: CurrentAdmin, id: string, input: unknown, requestId: string) {
  const parsed = warehouseUpdateSchema.parse(input);
  const db = getDatabase();
  const ref = db.collection("warehouses").doc(id);
  await db.runTransaction(async (transaction) => {
    const snapshot = await transaction.get(ref);
    if (!snapshot.exists) throw new AppError("NOT_FOUND", "Warehouse was not found", 404);
    transaction.update(ref, { ...parsed, updatedAt: FieldValue.serverTimestamp(), updatedBy: actor.uid });
    appendAuditLog(transaction, { actorId: actor.uid, actorType: "admin", action: "warehouse.updated", resourceType: "warehouse", resourceId: id, requestId, changeSummary: { changedFields: Object.keys(parsed) }, metadata: {} });
  });
  return { id, ...parsed };
}

export async function archiveWarehouse(actor: CurrentAdmin, id: string, requestId: string) {
  const db = getDatabase();
  const ref = db.collection("warehouses").doc(id);
  const stock = await db.collection("inventory").where("warehouseId", "==", id).where("onHandQuantity", ">", 0).limit(1).get();
  if (!stock.empty) throw new AppError("CONFLICT", "Archive a warehouse after moving its remaining stock", 409);
  await db.runTransaction(async (transaction) => {
    const snapshot = await transaction.get(ref);
    if (!snapshot.exists) throw new AppError("NOT_FOUND", "Warehouse was not found", 404);
    transaction.update(ref, { status: "archived", deletedAt: FieldValue.serverTimestamp(), deletedBy: actor.uid, updatedAt: FieldValue.serverTimestamp(), updatedBy: actor.uid });
    appendAuditLog(transaction, { actorId: actor.uid, actorType: "admin", action: "warehouse.archived", resourceType: "warehouse", resourceId: id, requestId, changeSummary: { changedFields: ["status"] }, metadata: {} });
  });
  return { id, archived: true };
}
