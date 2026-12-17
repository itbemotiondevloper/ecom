import "server-only";
import { FieldValue, Timestamp, type DocumentData, type Firestore } from "firebase-admin/firestore";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import { AppError } from "@/lib/api/errors";
import {
  productDocumentSchema,
  productFieldsSchema,
  productUpdateSchema,
  productVariantWriteSchema,
  productVariantFieldsSchema,
  productVariantInputSchema,
  productVariantUpdateSchema,
  productVariantDocumentSchema,
  attributeDocumentSchema,
} from "@/server/db/schemas/catalog";
import { mediaAssetDocumentSchema as mediaSchema } from "@/server/db/schemas/media";
import { inventoryDocumentSchema } from "@/server/db/schemas/inventory";
import { getDatabase } from "@/server/db/firestore";
import { queryPage } from "@/server/db/pagination";
import { createWithUniqueKeys, replaceUniqueKeys, releaseUniqueKey } from "@/server/repositories/unique-keys";
import { appendAuditLog } from "@/server/repositories/audit-logs";
import { canonicalVariantCombination } from "@/server/db/unique-key-codec";
import type { CurrentAdmin } from "@/server/services/admin-auth";

export const createProductSchema = z.object({ product: productFieldsSchema, variant: productVariantWriteSchema }).strict();
export { productUpdateSchema as updateProductSchema };
export const updateVariantSchema = productVariantUpdateSchema;
export const createVariantSchema = productVariantFieldsSchema.superRefine((variant, context) => {
  if (variant.sellingPriceMinor > variant.mrpMinor) context.addIssue({ code: "custom", path: ["sellingPriceMinor"], message: "Selling price cannot exceed MRP" });
  const keys = variant.attributes.map((attribute) => attribute.attributeId);
  if (new Set(keys).size !== keys.length) context.addIssue({ code: "custom", path: ["attributes"], message: "An attribute may appear only once in a variant combination" });
  if (new Set(variant.media.map((item) => item.assetId)).size !== variant.media.length) context.addIssue({ code: "custom", path: ["media"], message: "Media assets may only be referenced once per variant" });
});

export type ProductDetail = Awaited<ReturnType<typeof getProduct>>;

const productFieldKeys = [
  "name", "slug", "shortDescription", "description", "categoryIds", "brandId", "collectionIds", "tags",
  "specifications", "attributes", "media", "thumbnailAssetId", "seo", "publicationStatus", "featured",
  "relatedProductIds", "requiresShipping", "weightGrams", "dimensionsMm", "taxCode",
] as const;

const variantFieldKeys = [
  "sku", "barcode", "attributes", "mrpMinor", "sellingPriceMinor", "costPriceMinor", "currency",
  "media", "weightGrams", "dimensionsMm", "status",
] as const;

function pick(source: Record<string, unknown>, keys: readonly string[]): Record<string, unknown> {
  const result: Record<string, unknown> = {};
  for (const key of keys) if (source[key] !== undefined) result[key] = source[key];
  return result;
}

function iso(value: Timestamp | null | undefined): string | null {
  return value ? value.toDate().toISOString() : null;
}

async function assertPermission(actor: CurrentAdmin, permission: string) {
  if (!actor.isSuperAdmin && !actor.permissions.has(permission)) {
    throw new AppError("FORBIDDEN", "You do not have permission to perform this action", 403);
  }
}

async function validateMediaReferences(db: Firestore, references: readonly { assetId: string; role: "image" | "video" }[]) {
  if (references.length === 0) return;
  const ids = [...new Set(references.map((reference) => reference.assetId))];
  const snapshots = await db.getAll(...ids.map((id) => db.collection("mediaAssets").doc(id)));
  for (const snapshot of snapshots) {
    if (!snapshot.exists) throw new AppError("VALIDATION_ERROR", `Media asset ${snapshot.id} was not found`, 422);
    const parsed = mediaSchema.safeParse(snapshot.data());
    if (!parsed.success || parsed.data.deletedAt || parsed.data.uploadStatus === "archived") {
      throw new AppError("VALIDATION_ERROR", `Media asset ${snapshot.id} is unavailable`, 422);
    }
    const reference = references.find((item) => item.assetId === snapshot.id);
    if (reference && parsed.data.resourceType !== reference.role) {
      throw new AppError("VALIDATION_ERROR", `Media asset ${snapshot.id} is not a ${reference.role}`, 422);
    }
  }
}

async function validateExistingDocuments(db: Firestore, collection: string, ids: readonly string[], label: string) {
  if (ids.length === 0) return;
  const snapshots = await db.getAll(...[...new Set(ids)].map((id) => db.collection(collection).doc(id)));
  for (const snapshot of snapshots) {
    if (!snapshot.exists) throw new AppError("VALIDATION_ERROR", `${label} ${snapshot.id} was not found`, 422);
    if (snapshot.data()?.status === "archived" || snapshot.data()?.deletedAt) throw new AppError("VALIDATION_ERROR", `${label} ${snapshot.id} is archived`, 422);
  }
}

async function validateProductReferences(db: Firestore, product: z.infer<typeof productFieldsSchema>, productId: string) {
  await validateExistingDocuments(db, "categories", product.categoryIds, "Category");
  if (product.brandId) await validateExistingDocuments(db, "brands", [product.brandId], "Brand");
  await validateExistingDocuments(db, "collections", product.collectionIds, "Collection");
  await validateExistingDocuments(db, "products", product.relatedProductIds, "Related product");
  if (product.relatedProductIds.includes(productId)) throw new AppError("VALIDATION_ERROR", "A product cannot be related to itself", 422);
  await validateMediaReferences(db, product.media);
}

async function validateVariantAttributes(db: Firestore, attributes: readonly { attributeId: string; valueKey: string }[]) {
  if (attributes.length === 0) return;
  const ids = [...new Set(attributes.map((attribute) => attribute.attributeId))];
  const snapshots = await db.getAll(...ids.map((id) => db.collection("attributes").doc(id)));
  const map = new Map(snapshots.map((snapshot) => [snapshot.id, snapshot]));
  for (const attribute of attributes) {
    const snapshot = map.get(attribute.attributeId);
    if (!snapshot?.exists) throw new AppError("VALIDATION_ERROR", `Attribute ${attribute.attributeId} was not found`, 422);
    const parsed = attributeDocumentSchema.safeParse(snapshot.data());
    if (!parsed.success || parsed.data.status === "archived") throw new AppError("VALIDATION_ERROR", `Attribute ${attribute.attributeId} is unavailable`, 422);
    if (parsed.data.valueType === "option" && !parsed.data.options.some((option) => option.valueKey === attribute.valueKey)) {
      throw new AppError("VALIDATION_ERROR", `Value "${attribute.valueKey}" is not valid for ${parsed.data.label}`, 422);
    }
  }
}

async function validateVariantReferences(db: Firestore, variant: z.infer<typeof productVariantFieldsSchema>) {
  await validateVariantAttributes(db, variant.attributes);
  await validateMediaReferences(db, variant.media);
}

function variantOwnerCollection(productId: string) {
  return `products/${productId}/variants`;
}

function combinationClaim(productId: string, variant: { attributes: readonly { attributeId: string; valueKey: string }[] }, variantId: string, actorId: string) {
  return {
    namespace: "product-variant-combination" as const,
    value: canonicalVariantCombination(productId, variant.attributes),
    ownerCollection: variantOwnerCollection(productId),
    ownerId: variantId,
    actorId,
  };
}

function skuClaim(sku: string, productId: string, variantId: string, actorId: string) {
  return { namespace: "product-sku" as const, value: sku, ownerCollection: variantOwnerCollection(productId), ownerId: variantId, actorId };
}

function assertCurrencyConsistency(variants: readonly { id: string; status: string; currency: string }[]) {
  const active = variants.filter((variant) => variant.status === "active");
  if (active.length > 1 && active.some((variant) => variant.currency !== active[0].currency)) {
    throw new AppError("VALIDATION_ERROR", "All active variants of a product must use the same currency", 422);
  }
}

async function resolveMediaUrls(db: Firestore, assetIds: readonly (string | null | undefined)[]): Promise<Map<string, string>> {
  const ids = [...new Set(assetIds.filter((id): id is string => Boolean(id)))];
  const map = new Map<string, string>();
  if (ids.length === 0) return map;
  const snapshots = await db.getAll(...ids.map((id) => db.collection("mediaAssets").doc(id)));
  for (const snapshot of snapshots) {
    const parsed = mediaSchema.safeParse(snapshot.data());
    if (parsed.success && !parsed.data.deletedAt && parsed.data.uploadStatus !== "archived") map.set(snapshot.id, parsed.data.secureUrl);
  }
  return map;
}

async function resolveProductInventory(db: Firestore, productId: string, variantIds: readonly string[]) {
  const snapshots = await db.collection("inventory").where("productId", "==", productId).limit(100).get();
  const byId = new Map(snapshots.docs.map((document) => [document.id, document]));
  // Legacy inventory records may predate the productId field; resolve those by variant reference.
  for (let offset = 0; offset < variantIds.length; offset += 30) {
    const chunk = variantIds.slice(offset, offset + 30);
    if (chunk.length === 0) continue;
    const legacy = await db.collection("inventory").where("variantId", "in", chunk).limit(100).get();
    for (const document of legacy.docs) if (!byId.has(document.id)) byId.set(document.id, document);
  }
  return [...byId.values()].flatMap((document) => {
    const parsed = inventoryDocumentSchema.safeParse(document.data());
    if (!parsed.success || parsed.data.deletedAt) return [];
    const data = parsed.data;
    return [{
      id: document.id,
      warehouseId: data.warehouseId,
      variantId: data.variantId,
      onHandQuantity: data.onHandQuantity,
      reservedQuantity: data.reservedQuantity,
      availableQuantity: Math.max(0, data.onHandQuantity - data.reservedQuantity),
      lowStockThreshold: data.lowStockThreshold,
      updatedAt: iso(data.updatedAt),
    }];
  });
}

export async function getProduct(id: string) {
  const db = getDatabase();
  const snapshot = await db.collection("products").doc(id).get();
  if (!snapshot.exists) throw new AppError("NOT_FOUND", "Product was not found", 404);
  const data = productDocumentSchema.parse(snapshot.data());
  const variantSnap = await snapshot.ref.collection("variants").orderBy("createdAt", "asc").limit(100).get();
  const rawVariants = variantSnap.docs.flatMap((document) => {
    const parsed = productVariantDocumentSchema.safeParse(document.data());
    return parsed.success ? [{ id: document.id, data: parsed.data }] : [];
  });
  const media = await resolveMediaUrls(db, [
    data.thumbnailAssetId,
    ...data.media.map((item) => item.assetId),
    ...rawVariants.flatMap(({ data: variant }) => variant.media.map((item) => item.assetId)),
  ]);
  const inventory = await resolveProductInventory(db, id, rawVariants.map(({ id: variantId }) => variantId));
  const withUrl = (reference: { assetId: string; role: "image" | "video"; altText: string }) => ({ ...reference, url: media.get(reference.assetId) ?? null });
  const variants = rawVariants.map(({ id: variantId, data: variant }) => ({
    id: variantId,
    sku: variant.sku,
    barcode: variant.barcode,
    attributes: variant.attributes,
    mrpMinor: variant.mrpMinor,
    sellingPriceMinor: variant.sellingPriceMinor,
    costPriceMinor: variant.costPriceMinor,
    currency: variant.currency,
    media: variant.media.map(withUrl),
    imageUrl: variant.media.map(withUrl).find((item) => item.role === "image" && item.url)?.url ?? null,
    weightGrams: variant.weightGrams,
    dimensionsMm: variant.dimensionsMm,
    status: variant.status,
    inventory: inventory.filter((item) => item.variantId === variantId),
    createdAt: iso(variant.createdAt),
    updatedAt: iso(variant.updatedAt),
  }));
  const defaultVariant = variants.find((variant) => variant.status === "active") ?? variants[0] ?? null;
  return {
    id,
    name: data.name,
    slug: data.slug,
    shortDescription: data.shortDescription,
    description: data.description,
    categoryIds: data.categoryIds,
    brandId: data.brandId,
    collectionIds: data.collectionIds,
    tags: data.tags,
    specifications: data.specifications,
    attributes: data.attributes,
    media: data.media.map(withUrl),
    mediaUrls: Object.fromEntries(media),
    thumbnailAssetId: data.thumbnailAssetId,
    seo: data.seo,
    featured: data.featured,
    publicationStatus: data.publicationStatus,
    relatedProductIds: data.relatedProductIds,
    requiresShipping: data.requiresShipping,
    weightGrams: data.weightGrams,
    dimensionsMm: data.dimensionsMm,
    taxCode: data.taxCode,
    variants,
    defaultVariant,
    inventory,
    createdAt: iso(data.createdAt),
    updatedAt: iso(data.updatedAt),
  };
}

export async function updateProduct(actor: CurrentAdmin, id: string, input: z.infer<typeof productUpdateSchema>, requestId: string) {
  const patch = productUpdateSchema.parse(input);
  const db = getDatabase();
  const ref = db.collection("products").doc(id);
  const existing = await ref.get();
  if (!existing.exists) throw new AppError("NOT_FOUND", "Product was not found", 404);
  const current = productDocumentSchema.parse(existing.data());
  if (current.publicationStatus === "archived") throw new AppError("CONFLICT", "Archived products cannot be edited. Restore the product first.", 409);
  if (patch.publicationStatus !== undefined && patch.publicationStatus !== current.publicationStatus) {
    await assertPermission(actor, "products.publish");
  }
  const merged = productFieldsSchema.parse({ ...pick(existing.data() as Record<string, unknown>, productFieldKeys), ...patch });
  await validateProductReferences(db, merged, id);
  await db.runTransaction(async (transaction) => {
    const snapshot = await transaction.get(ref);
    if (!snapshot.exists) throw new AppError("NOT_FOUND", "Product was not found", 404);
    const latest = productDocumentSchema.parse(snapshot.data());
    if (latest.publicationStatus === "archived") throw new AppError("CONFLICT", "Archived products cannot be edited. Restore the product first.", 409);
    const slugChanged = merged.slug !== latest.slug;
    if (slugChanged) {
      await replaceUniqueKeys(transaction, {
        claims: [{ namespace: "product-slug", value: merged.slug, ownerCollection: "products", ownerId: id, actorId: actor.uid }],
        releases: [{ claim: { namespace: "product-slug", value: latest.slug, ownerId: id, actorId: actor.uid }, ignoreMissing: true }],
      });
    }
    const update: Record<string, unknown> = { ...patch, updatedAt: FieldValue.serverTimestamp(), updatedBy: actor.uid };
    if (patch.publicationStatus === "published" && latest.publicationStatus !== "published") update.publishedAt = FieldValue.serverTimestamp();
    transaction.update(ref, update);
    appendAuditLog(transaction, { actorId: actor.uid, actorType: "admin", action: "product.updated", resourceType: "product", resourceId: id, requestId, changeSummary: { changedFields: Object.keys(patch) }, metadata: {} });
  });
  return getProduct(id);
}

export async function restoreProduct(actor: CurrentAdmin, id: string, requestId: string) {
  const db = getDatabase();
  const ref = db.collection("products").doc(id);
  const snapshot = await ref.get();
  if (!snapshot.exists) throw new AppError("NOT_FOUND", "Product was not found", 404);
  const current = productDocumentSchema.parse(snapshot.data());
  if (current.publicationStatus !== "archived") return getProduct(id);
  await db.runTransaction(async (transaction) => {
    const latestSnap = await transaction.get(ref);
    if (!latestSnap.exists) throw new AppError("NOT_FOUND", "Product was not found", 404);
    const latest = productDocumentSchema.parse(latestSnap.data());
    if (latest.publicationStatus !== "archived") return;
    await replaceUniqueKeys(transaction, {
      claims: [{ namespace: "product-slug", value: latest.slug, ownerCollection: "products", ownerId: id, actorId: actor.uid }],
    });
    transaction.update(ref, {
      publicationStatus: "draft",
      deletedAt: FieldValue.delete(),
      deletedBy: FieldValue.delete(),
      updatedAt: FieldValue.serverTimestamp(),
      updatedBy: actor.uid,
    });
    appendAuditLog(transaction, { actorId: actor.uid, actorType: "admin", action: "product.restored", resourceType: "product", resourceId: id, requestId, changeSummary: { changedFields: ["publicationStatus"] }, metadata: {} });
  });
  return getProduct(id);
}

export async function updateVariant(actor: CurrentAdmin, productId: string, variantId: string, input: z.infer<typeof updateVariantSchema>, requestId: string) {
  const patch = updateVariantSchema.parse(input);
  const db = getDatabase();
  const productRef = db.collection("products").doc(productId);
  const variantsCollection = productRef.collection("variants");
  const ref = variantsCollection.doc(variantId);
  const [productSnap, variantSnap, allVariantsSnap] = await Promise.all([productRef.get(), ref.get(), variantsCollection.get()]);
  if (!productSnap.exists) throw new AppError("NOT_FOUND", "Product was not found", 404);
  const productData = productDocumentSchema.parse(productSnap.data());
  if (productData.publicationStatus === "archived") throw new AppError("CONFLICT", "Archived products cannot be edited", 409);
  if (!variantSnap.exists) throw new AppError("NOT_FOUND", "Variant was not found", 404);
  const currentVariant = productVariantDocumentSchema.parse(variantSnap.data());
  const merged = productVariantWriteSchema.parse({ ...pick(variantSnap.data() as Record<string, unknown>, variantFieldKeys), ...patch });
  await validateVariantReferences(db, merged);
  const allVariants = allVariantsSnap.docs.flatMap((document) => {
    const parsed = productVariantDocumentSchema.safeParse(document.data());
    if (!parsed.success) return [];
    return [{ id: document.id, ...pick(document.data() as Record<string, unknown>, variantFieldKeys) as unknown as z.infer<typeof productVariantFieldsSchema> }];
  });
  const projected = allVariants.map((variant) => variant.id === variantId ? { ...variant, ...merged } : variant);
  assertCurrencyConsistency(projected);

  await db.runTransaction(async (transaction) => {
    const [latestProduct, latestSnap] = await Promise.all([transaction.get(productRef), transaction.get(ref)]);
    if (!latestProduct.exists) throw new AppError("NOT_FOUND", "Product was not found", 404);
    if (!latestSnap.exists) throw new AppError("NOT_FOUND", "Variant was not found", 404);
    const latest = productVariantDocumentSchema.parse(latestSnap.data());
    const skuChanged = merged.sku !== latest.sku;
    const combinationChanged = merged.attributes.length !== latest.attributes.length
      || merged.attributes.some((attribute) => !latest.attributes.some((old) => old.attributeId === attribute.attributeId && old.valueKey === attribute.valueKey));
    await replaceUniqueKeys(transaction, {
      claims: [
        skuClaim(merged.sku, productId, variantId, actor.uid),
        combinationClaim(productId, merged, variantId, actor.uid),
      ],
      releases: [
        ...(skuChanged ? [{ claim: { namespace: "product-sku" as const, value: latest.sku, ownerId: variantId, actorId: actor.uid }, ignoreMissing: true }] : []),
        ...(combinationChanged ? [{
          claim: {
            namespace: "product-variant-combination" as const,
            value: canonicalVariantCombination(productId, latest.attributes),
            ownerId: variantId,
            actorId: actor.uid,
          },
          disposition: "released" as const,
          ignoreMissing: true,
        }] : []),
      ],
    });
    transaction.update(ref, { ...patch, updatedAt: FieldValue.serverTimestamp(), updatedBy: actor.uid });
    transaction.update(productRef, { updatedAt: FieldValue.serverTimestamp(), updatedBy: actor.uid });
    appendAuditLog(transaction, { actorId: actor.uid, actorType: "admin", action: "product.variant.updated", resourceType: "product", resourceId: productId, requestId, changeSummary: { changedFields: Object.keys(patch) }, metadata: { variantId } });
  });
  return getProduct(productId);
}

export async function createVariant(actor: CurrentAdmin, productId: string, input: z.input<typeof createVariantSchema>, requestId: string) {
  const variant = productVariantWriteSchema.parse(input);
  const db = getDatabase();
  const productRef = db.collection("products").doc(productId);
  const productSnap = await productRef.get();
  if (!productSnap.exists) throw new AppError("NOT_FOUND", "Product was not found", 404);
  const product = productDocumentSchema.parse(productSnap.data());
  if (product.publicationStatus === "archived") throw new AppError("CONFLICT", "Archived products cannot be edited", 409);
  await validateVariantReferences(db, variant);
  const variantId = randomUUID().replaceAll("-", "");
  const variantRef = productRef.collection("variants").doc(variantId);
  await db.runTransaction(async (transaction) => {
    const [latestProduct, allVariantsSnap] = await Promise.all([transaction.get(productRef), transaction.get(productRef.collection("variants"))]);
    if (!latestProduct.exists) throw new AppError("NOT_FOUND", "Product was not found", 404);
    if (productDocumentSchema.parse(latestProduct.data()).publicationStatus === "archived") throw new AppError("CONFLICT", "Archived products cannot be edited", 409);
    const variants = allVariantsSnap.docs.flatMap((document) => {
      const parsed = productVariantDocumentSchema.safeParse(document.data());
      return parsed.success ? [parsed.data] : [];
    });
    assertCurrencyConsistency([...variants.map((item) => ({ id: "", status: item.status, currency: item.currency })), { id: variantId, status: variant.status, currency: variant.currency }]);
    await createWithUniqueKeys(transaction, {
      resource: variantRef,
      schema: productVariantWriteSchema,
      input: variant,
      claims: [skuClaim(variant.sku, productId, variantId, actor.uid), combinationClaim(productId, variant, variantId, actor.uid)],
    });
    transaction.update(productRef, { updatedAt: FieldValue.serverTimestamp(), updatedBy: actor.uid });
    appendAuditLog(transaction, { actorId: actor.uid, actorType: "admin", action: "product.variant.created", resourceType: "product", resourceId: productId, requestId, changeSummary: { changedFields: ["sku", "attributes"] }, metadata: { variantId } });
  });
  return getProduct(productId);
}

export async function archiveVariant(actor: CurrentAdmin, productId: string, variantId: string, requestId: string) {
  const db = getDatabase();
  const productRef = db.collection("products").doc(productId);
  const ref = productRef.collection("variants").doc(variantId);
  const [productSnap, allVariantsSnap] = await Promise.all([productRef.get(), productRef.collection("variants").get()]);
  if (!productSnap.exists) throw new AppError("NOT_FOUND", "Product was not found", 404);
  if (!allVariantsSnap.docs.some((document) => document.id === variantId)) throw new AppError("NOT_FOUND", "Variant was not found", 404);
  const activeOthers = allVariantsSnap.docs.filter((document) => {
    if (document.id === variantId) return false;
    const parsed = productVariantDocumentSchema.safeParse(document.data());
    return parsed.success && parsed.data.status !== "archived";
  });
  if (activeOthers.length === 0) throw new AppError("CONFLICT", "A product must keep at least one non-archived variant", 409);
  const snapshot = await ref.get();
  if (!snapshot.exists) throw new AppError("NOT_FOUND", "Variant was not found", 404);
  const current = productVariantDocumentSchema.parse(snapshot.data());
  if (current.status === "archived") return getProduct(productId);
  await db.runTransaction(async (transaction) => {
    const latestSnap = await transaction.get(ref);
    if (!latestSnap.exists) throw new AppError("NOT_FOUND", "Variant was not found", 404);
    const latest = productVariantDocumentSchema.parse(latestSnap.data());
    if (latest.status === "archived") return;
    await replaceUniqueKeys(transaction, {
      releases: [{
        claim: {
          namespace: "product-variant-combination",
          value: canonicalVariantCombination(productId, latest.attributes),
          ownerId: variantId,
          actorId: actor.uid,
        },
        disposition: "released",
        ignoreMissing: true,
      }],
    });
    transaction.update(ref, { status: "archived", updatedAt: FieldValue.serverTimestamp(), updatedBy: actor.uid });
    transaction.update(productRef, { updatedAt: FieldValue.serverTimestamp(), updatedBy: actor.uid });
    appendAuditLog(transaction, { actorId: actor.uid, actorType: "admin", action: "product.variant.archived", resourceType: "product", resourceId: productId, requestId, changeSummary: { changedFields: ["status"] }, metadata: { variantId } });
  });
  return getProduct(productId);
}

export async function listProducts(options: { limit: number; cursor?: string; search?: string; status?: string }) {
  const db = getDatabase();
  const status = options.status && ["draft", "scheduled", "published", "archived"].includes(options.status) ? options.status : undefined;
  const search = options.search?.trim().toLowerCase() ?? "";
  if (search || status) {
    const snapshot = await db.collection("products").orderBy("createdAt", "desc").limit(500).get();
    const items = snapshot.docs.filter((document) => {
      const data = document.data();
      if (status && data.publicationStatus !== status) return false;
      if (!search) return true;
      const haystack = `${String(data.name ?? "")} ${String(data.slug ?? "")} ${Array.isArray(data.tags) ? data.tags.join(" ") : ""}`.toLowerCase();
      return haystack.includes(search);
    }).slice(0, options.limit);
    return { items: await serializeProductRows(db, items.map((document) => ({ id: document.id, data: productDocumentSchema.parse(document.data()) }))), nextCursor: null };
  }
  const page = await queryPage(db.collection("products"), productDocumentSchema, {
    limit: options.limit, cursor: options.cursor, sortField: "createdAt", direction: "desc",
    allowedSortFields: ["createdAt"], allowedFilters: [],
  });
  return { items: await serializeProductRows(db, page.items), nextCursor: page.nextCursor };
}

async function serializeProductRows(db: Firestore, rows: readonly { id: string; data: z.infer<typeof productDocumentSchema> }[]) {
  const variantRows = await Promise.all(rows.map(async ({ id }) => {
    const snapshot = await db.collection("products").doc(id).collection("variants").orderBy("createdAt", "asc").limit(100).get();
    return snapshot.docs.flatMap((document) => {
      const parsed = productVariantDocumentSchema.safeParse(document.data());
      return parsed.success ? [parsed.data] : [];
    });
  }));
  const assetIds = rows.flatMap(({ data }) => [data.thumbnailAssetId, ...data.media.map((item) => item.assetId)]);
  const media = await resolveMediaUrls(db, assetIds);
  return rows.map(({ id, data }, index) => {
    const variants = variantRows[index];
    const active = variants.filter((variant) => variant.status === "active");
    const prices = active.map((variant) => variant.sellingPriceMinor);
    const thumbnailId = data.thumbnailAssetId ?? data.media.find((item) => item.role === "image")?.assetId ?? null;
    return {
      id,
      name: data.name,
      slug: data.slug,
      publicationStatus: data.publicationStatus,
      featured: data.featured,
      createdAt: iso(data.createdAt),
      sku: active[0]?.sku ?? variants[0]?.sku ?? "—",
      variantCount: variants.length,
      sellingPriceMinor: prices.length > 0 ? Math.min(...prices) : active[0]?.sellingPriceMinor ?? null,
      currency: active[0]?.currency ?? variants[0]?.currency ?? null,
      thumbnailUrl: thumbnailId ? media.get(thumbnailId) ?? null : null,
    };
  });
}

export async function createProduct(actor: CurrentAdmin, input: z.input<typeof createProductSchema>, requestId: string) {
  const product = productFieldsSchema.parse(input.product);
  if (product.publicationStatus === "published") await assertPermission(actor, "products.publish");
  const db = getDatabase();
  const ref = db.collection("products").doc();
  const variantRef = ref.collection("variants").doc(randomUUID().replaceAll("-", ""));
  const variant = productVariantWriteSchema.parse(input.variant);
  await validateProductReferences(db, product, ref.id);
  await validateVariantReferences(db, variant);
  await db.runTransaction(async (tx) => {
    const claims = [
      { namespace: "product-slug" as const, value: product.slug, ownerCollection: "products", ownerId: ref.id, actorId: actor.uid },
      skuClaim(variant.sku, ref.id, variantRef.id, actor.uid),
      combinationClaim(ref.id, variant, variantRef.id, actor.uid),
    ];
    await createWithUniqueKeys(tx, { resource: ref, schema: productFieldsSchema, input: product, claims });
    tx.create(variantRef, {
      ...variant,
      productId: ref.id,
      schemaVersion: 1,
      createdAt: FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp(),
      createdBy: actor.uid,
      updatedBy: actor.uid,
    });
    appendAuditLog(tx, { actorId: actor.uid, actorType: "admin", action: "product.created", resourceType: "product", resourceId: ref.id, requestId, changeSummary: { changedFields: ["name", "slug", "defaultVariant"] }, metadata: {} });
  });
  return { id: ref.id, ...product, defaultVariantId: variantRef.id };
}

export async function archiveProduct(actor: CurrentAdmin, id: string, requestId: string) {
  const db = getDatabase();
  const ref = db.collection("products").doc(id);
  await db.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists) throw new AppError("NOT_FOUND", "Product was not found", 404);
    const current = productDocumentSchema.parse(snap.data());
    if (current.publicationStatus === "archived") return;
    await releaseUniqueKey(tx, { namespace: "product-slug", value: current.slug, ownerId: id, actorId: actor.uid }, "archived");
    tx.update(ref, { publicationStatus: "archived", deletedAt: FieldValue.serverTimestamp(), deletedBy: actor.uid, updatedAt: FieldValue.serverTimestamp(), updatedBy: actor.uid });
    appendAuditLog(tx, { actorId: actor.uid, actorType: "admin", action: "product.archived", resourceType: "product", resourceId: id, requestId, changeSummary: { changedFields: ["publicationStatus"] }, metadata: {} });
  });
}
