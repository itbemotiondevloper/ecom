import "server-only";
import { FieldValue, Timestamp, type DocumentData, type Firestore, type Transaction } from "firebase-admin/firestore";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import { AppError } from "@/lib/api/errors";
import { getDatabase } from "@/server/db/firestore";
import {
  attributeDocumentSchema,
  attributeWriteSchema,
  brandDocumentSchema,
  brandWriteSchema,
  categoryDocumentSchema,
  categoryWriteSchema,
  collectionDocumentSchema,
  collectionWriteSchema,
} from "@/server/db/schemas/catalog";
import { queryPage } from "@/server/db/pagination";
import { createWithUniqueKey, replaceUniqueKeys, releaseUniqueKey } from "@/server/repositories/unique-keys";
import { appendAuditLog } from "@/server/repositories/audit-logs";
import type { CurrentAdmin } from "@/server/services/admin-auth";

type Kind = "categories" | "brands" | "collections" | "attributes";
type Namespace = "category-slug" | "brand-slug" | "collection-slug" | "attribute-key";

const config = {
  categories: { schema: categoryWriteSchema, document: categoryDocumentSchema, namespace: "category-slug" as Namespace, keyField: "slug" },
  brands: { schema: brandWriteSchema, document: brandDocumentSchema, namespace: "brand-slug" as Namespace, keyField: "slug" },
  collections: { schema: collectionWriteSchema, document: collectionDocumentSchema, namespace: "collection-slug" as Namespace, keyField: "slug" },
  attributes: { schema: attributeWriteSchema, document: attributeDocumentSchema, namespace: "attribute-key" as Namespace, keyField: "key" },
} as const;

export const taxonomyListQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(100).default(100),
  cursor: z.string().max(1200).optional(),
  status: z.enum(["active", "inactive", "archived"]).optional(),
}).strict();

export const attributeListQuerySchema = taxonomyListQuerySchema;

export type TaxonomySeo = {
  title?: string; description?: string; canonicalUrl?: string; ogImageUrl?: string; noIndex: boolean;
};

export type CategoryNode = {
  id: string; name: string; slug: string; fullPath: string; status: string; parentId: string | null;
  ancestorIds: string[]; description: string; displayOrder: number; depth: number;
  parentName: string | null; childCount: number; createdAt: string; image: unknown; seo: TaxonomySeo;
};

function iso(value: Timestamp | null | undefined): string | null {
  return value ? value.toDate().toISOString() : null;
}

function categoryNodes(docs: readonly { id: string; data: Record<string, unknown> }[]): CategoryNode[] {
  const raw = new Map<string, CategoryNode>();
  for (const doc of docs) {
    const d = doc.data;
    raw.set(doc.id, {
      id: doc.id,
      name: String(d.name ?? ""),
      slug: String(d.slug ?? ""),
      fullPath: String(d.slug ?? ""),
      status: String(d.status ?? "active"),
      parentId: typeof d.parentId === "string" && d.parentId ? d.parentId : null,
      ancestorIds: Array.isArray(d.ancestorIds) ? d.ancestorIds.map(String) : [],
      description: String(d.description ?? ""),
      displayOrder: typeof d.displayOrder === "number" ? d.displayOrder : 0,
      depth: 0,
      parentName: null,
      childCount: 0,
      createdAt: d.createdAt instanceof Timestamp ? d.createdAt.toDate().toISOString() : new Date(0).toISOString(),
      image: d.image ?? null,
      seo: (d.seo ?? { noIndex: false }) as TaxonomySeo,
    });
  }
  for (const node of raw.values()) {
    if (node.parentId && !raw.has(node.parentId)) node.parentId = null;
  }
  function resolveFullPath(nodeId: string, seen: Set<string>): string {
    const node = raw.get(nodeId);
    if (!node) return "";
    if (seen.has(nodeId)) return node.slug;
    seen.add(nodeId);
    if (!node.parentId) return node.slug;
    const parentPath = resolveFullPath(node.parentId, seen);
    return parentPath ? `${parentPath}/${node.slug}` : node.slug;
  }
  for (const node of raw.values()) {
    if (node.parentId) {
      const parent = raw.get(node.parentId);
      if (parent) {
        parent.childCount += 1;
        node.parentName = parent.name;
      }
    }
  }
  const sorted: CategoryNode[] = [];
  function addChildren(parentId: string | null, depth: number, trail: Set<string>) {
    const children = [...raw.values()].filter((node) => node.parentId === parentId).sort((a, b) => a.displayOrder - b.displayOrder || a.name.localeCompare(b.name));
    for (const child of children) {
      if (trail.has(child.id)) continue;
      child.depth = depth;
      sorted.push(child);
      addChildren(child.id, depth + 1, new Set([...trail, child.id]));
    }
  }
  addChildren(null, 0, new Set());
  for (const node of raw.values()) {
    if (!sorted.some((entry) => entry.id === node.id)) {
      node.depth = 0;
      sorted.push(node);
    }
  }
  for (const node of sorted) node.fullPath = resolveFullPath(node.id, new Set());
  return sorted;
}

export async function listCategoryTree(): Promise<CategoryNode[]> {
  const snap = await getDatabase().collection("categories").limit(500).get();
  return categoryNodes(snap.docs.map((doc) => ({ id: doc.id, data: doc.data() as Record<string, unknown> })));
}

function serializeRow(kind: Kind, id: string, data: Record<string, unknown>) {
  const common = {
    id,
    name: String(data.name ?? ""),
    status: String(data.status ?? "active"),
    description: String(data.description ?? ""),
    createdAt: data.createdAt instanceof Timestamp ? data.createdAt.toDate().toISOString() : null,
    updatedAt: data.updatedAt instanceof Timestamp ? data.updatedAt.toDate().toISOString() : null,
  };
  if (kind === "collections") {
    return {
      ...common,
      slug: String(data.slug ?? ""),
      banner: data.banner ?? null,
      bannerUrl: typeof data.bannerUrl === "string" ? data.bannerUrl : "",
      productIds: Array.isArray(data.productIds) ? data.productIds.map(String) : [],
      featured: data.featured === true,
      displayOrder: typeof data.displayOrder === "number" ? data.displayOrder : 0,
      seo: data.seo ?? { noIndex: false },
    };
  }
  if (kind === "attributes") {
    return {
      ...common,
      label: String(data.label ?? data.name ?? ""),
      key: String(data.key ?? ""),
      valueType: String(data.valueType ?? "option"),
      options: Array.isArray(data.options)
        ? data.options
        : Array.isArray(data.values)
          ? data.values.map((entry) => typeof entry === "string" ? { valueKey: entry.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, ""), label: entry } : entry)
          : [],
      filterable: data.filterable !== false,
      variantAxis: data.variantAxis !== false,
      displayOrder: typeof data.displayOrder === "number" ? data.displayOrder : 0,
    };
  }
  return {
    ...common,
    slug: String(data.slug ?? ""),
    featured: data.featured === true,
    logo: data.logo ?? null,
    seo: data.seo ?? { noIndex: false },
  };
}

export async function listTaxonomy(kind: Kind, options: z.infer<typeof taxonomyListQuerySchema>) {
  const db = getDatabase();
  if (kind === "categories") {
    const all = await listCategoryTree();
    return { items: all, nextCursor: null };
  }
  const documentSchema = config[kind].document;
  const filters: { field: string; operator: "=="; value: string }[] = [];
  if (options.status) filters.push({ field: "status", operator: "==", value: options.status });
  const page = await queryPage(db.collection(kind), documentSchema, {
    limit: options.limit,
    cursor: options.cursor,
    sortField: "createdAt",
    direction: "desc",
    allowedSortFields: ["createdAt"],
    allowedFilters: ["status"],
    filters,
  });
  return {
    items: page.items.map(({ id, data }) => serializeRow(kind, id, data as unknown as Record<string, unknown>)),
    nextCursor: page.nextCursor,
  };
}

async function validateCollectionProducts(db: Firestore, productIds: readonly string[]) {
  if (productIds.length === 0) return;
  const snapshots = await db.getAll(...productIds.map((id) => db.collection("products").doc(id)));
  for (const snapshot of snapshots) {
    if (!snapshot.exists) throw new AppError("VALIDATION_ERROR", `Product ${snapshot.id} was not found`, 422);
    if (snapshot.data()?.publicationStatus === "archived") throw new AppError("VALIDATION_ERROR", `Product ${snapshot.id} is archived`, 422);
  }
}

async function loadCategoryDocs(db: Firestore, transaction?: Transaction) {
  const query = db.collection("categories").limit(500);
  const snapshot = transaction ? await transaction.get(query) : await query.get();
  return snapshot.docs.map((doc) => ({ id: doc.id, data: doc.data() as Record<string, unknown> }));
}

function buildCategoryHierarchy(docs: readonly { id: string; data: Record<string, unknown> }[], selfId: string | null, parentId: string | null, parentSnapshotExists: boolean) {
  if (selfId && parentId === selfId) throw new AppError("VALIDATION_ERROR", "A category cannot be its own parent", 422);
  if (!parentId) return { ancestorIds: [] as string[], childrenToUpdate: [] as { id: string; ancestorIds: string[] }[] };
  const parent = docs.find((doc) => doc.id === parentId);
  if (!parent || parent.data.status === "archived") throw new AppError("VALIDATION_ERROR", "Parent category is unavailable", 422);
  void parentSnapshotExists;
  if (selfId) {
    const parentAncestors = Array.isArray(parent.data.ancestorIds) ? parent.data.ancestorIds.map(String) : [];
    if (parentAncestors.includes(selfId) || parentId === selfId) throw new AppError("VALIDATION_ERROR", "Cannot move a category under its own descendant", 422);
    let cursor: string | null = parentId;
    const seen = new Set<string>();
    while (cursor) {
      if (seen.has(cursor) || cursor === selfId) throw new AppError("VALIDATION_ERROR", "Cannot move a category under its own descendant", 422);
      seen.add(cursor);
      const node = docs.find((doc) => doc.id === cursor);
      cursor = node && typeof node.data.parentId === "string" && node.data.parentId ? node.data.parentId : null;
    }
  }
  const parentAncestors = Array.isArray(parent.data.ancestorIds) ? parent.data.ancestorIds.map(String) : [];
  const ancestorIds = [...parentAncestors, parentId];
  if (ancestorIds.length > 5) throw new AppError("VALIDATION_ERROR", "Categories can be nested at most 5 levels deep", 422);

  if (!selfId) return { ancestorIds, childrenToUpdate: [] };
  // Recompute descendant ancestor chains when moving a category.
  const childrenToUpdate: { id: string; ancestorIds: string[] }[] = [];
  const queue: { id: string; ancestors: string[] }[] = [{ id: selfId, ancestors: ancestorIds }];
  const visited = new Set<string>();
  while (queue.length > 0) {
    const current = queue.shift()!;
    if (visited.has(current.id)) continue;
    visited.add(current.id);
    for (const child of docs.filter((doc) => doc.data.parentId === current.id)) {
      const childAncestors = [...current.ancestors, current.id];
      if (childAncestors.length > 5) throw new AppError("VALIDATION_ERROR", "Categories can be nested at most 5 levels deep", 422);
      childrenToUpdate.push({ id: child.id, ancestorIds: childAncestors });
      queue.push({ id: child.id, ancestors: childAncestors });
    }
  }
  return { ancestorIds, childrenToUpdate };
}

export async function createTaxonomy(kind: Kind, actor: CurrentAdmin, input: unknown, requestId: string) {
  const parsed = config[kind].schema.parse(input) as Record<string, unknown>;
  const db = getDatabase();
  const ref = db.collection(kind).doc(randomUUID().replaceAll("-", ""));

  if (kind === "categories") {
    const docs = await loadCategoryDocs(db);
    const parentId = typeof parsed.parentId === "string" && parsed.parentId ? parsed.parentId : null;
    const { ancestorIds } = buildCategoryHierarchy(docs, null, parentId, true);
    parsed.ancestorIds = ancestorIds;
  }
  if (kind === "collections") {
    await validateCollectionProducts(db, Array.isArray(parsed.productIds) ? parsed.productIds.map(String) : []);
  }

  const keyValue = String(parsed[config[kind].keyField] ?? "");
  await db.runTransaction(async (tx) => {
    if (kind === "categories") {
      const docs = await loadCategoryDocs(db, tx);
      const parentId = typeof parsed.parentId === "string" && parsed.parentId ? parsed.parentId : null;
      const { ancestorIds } = buildCategoryHierarchy(docs, null, parentId, true);
      parsed.ancestorIds = ancestorIds;
    }
    await createWithUniqueKey(tx, {
      resource: ref,
      schema: config[kind].schema,
      input: parsed,
      claim: { namespace: config[kind].namespace, value: keyValue, ownerCollection: kind, ownerId: ref.id, actorId: actor.uid },
    });
    appendAuditLog(tx, { actorId: actor.uid, actorType: "admin", action: `${kind}.created`, resourceType: kind, resourceId: ref.id, requestId, changeSummary: { changedFields: Object.keys(parsed) }, metadata: {} });
  });
  return { id: ref.id, ...parsed };
}

export async function updateTaxonomy(kind: Kind, actor: CurrentAdmin, id: string, input: unknown, requestId: string) {
  const parsed = config[kind].schema.parse(input) as Record<string, unknown>;
  const db = getDatabase();
  const ref = db.collection(kind).doc(id);

  if (kind === "collections") {
    await validateCollectionProducts(db, Array.isArray(parsed.productIds) ? parsed.productIds.map(String) : []);
  }
  const newKey = String(parsed[config[kind].keyField] ?? "");

  await db.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists) throw new AppError("NOT_FOUND", "Record was not found", 404);
    const current = config[kind].document.parse(snap.data()) as unknown as Record<string, unknown>;
    if (current.status === "archived" || current.deletedAt) throw new AppError("CONFLICT", "Archived records cannot be edited", 409);

    if (kind === "categories") {
      const docs = await loadCategoryDocs(db, tx);
      if (!docs.some((doc) => doc.id === id)) throw new AppError("NOT_FOUND", "Record was not found", 404);
      const parentId = typeof parsed.parentId === "string" && parsed.parentId ? parsed.parentId : parsed.parentId === null ? null : (typeof current.parentId === "string" ? current.parentId : null);
      const { ancestorIds, childrenToUpdate } = buildCategoryHierarchy(docs, id, parentId, true);
      parsed.ancestorIds = ancestorIds;
      for (const child of childrenToUpdate) {
        tx.update(db.collection("categories").doc(child.id), { ancestorIds: child.ancestorIds, updatedAt: FieldValue.serverTimestamp(), updatedBy: actor.uid });
      }
    }

    const oldKey = String(current[config[kind].keyField] ?? "");
    const keyChanged = oldKey !== newKey;
    await replaceUniqueKeys(tx, {
      claims: keyChanged ? [{ namespace: config[kind].namespace, value: newKey, ownerCollection: kind, ownerId: id, actorId: actor.uid }] : [],
      releases: keyChanged ? [{ claim: { namespace: config[kind].namespace, value: oldKey, ownerCollection: kind, ownerId: id, actorId: actor.uid }, ignoreMissing: true }] : [],
    });
    if (kind === "collections" && "bannerUrl" in current && !("bannerUrl" in parsed)) {
      tx.update(ref, { ...parsed, bannerUrl: FieldValue.delete(), updatedAt: FieldValue.serverTimestamp(), updatedBy: actor.uid });
    } else {
      tx.update(ref, { ...parsed, updatedAt: FieldValue.serverTimestamp(), updatedBy: actor.uid });
    }
    appendAuditLog(tx, { actorId: actor.uid, actorType: "admin", action: `${kind}.updated`, resourceType: kind, resourceId: id, requestId, changeSummary: { changedFields: Object.keys(parsed) }, metadata: {} });
  });
  return { id, ...parsed };
}

export async function archiveTaxonomy(kind: Kind, actor: CurrentAdmin, id: string, requestId: string) {
  const db = getDatabase();
  const ref = db.collection(kind).doc(id);

  await db.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists) throw new AppError("NOT_FOUND", "Record was not found", 404);
    const current = config[kind].document.parse(snap.data()) as unknown as Record<string, unknown>;
    if (current.status === "archived" || current.deletedAt) return;

    if (kind === "categories") {
      const children = await tx.get(db.collection("categories").where("parentId", "==", id).limit(50));
      if (children.docs.some((doc) => doc.data().status !== "archived")) {
        throw new AppError("CONFLICT", "Archive or move all subcategories before archiving this category", 409);
      }
    }
    if (kind === "collections" || kind === "brands") {
      const collection = kind === "collections" ? "products" : "products";
      const field = kind === "collections" ? "collectionIds" : "brandId";
      const inUse = await tx.get(db.collection(collection).where(field, kind === "collections" ? "array-contains" : "==", id).limit(1));
      if (!inUse.empty) throw new AppError("CONFLICT", `This ${kind === "collections" ? "collection" : "brand"} is still assigned to products. Remove it from those products first.`, 409);
    }
    if (kind === "categories") {
      const inUse = await tx.get(db.collection("products").where("categoryIds", "array-contains", id).limit(1));
      if (!inUse.empty) throw new AppError("CONFLICT", "This category is still assigned to products. Move those products first.", 409);
    }

    const keyValue = String(current[config[kind].keyField] ?? "");
    if (keyValue) {
      await releaseUniqueKey(tx, { namespace: config[kind].namespace, value: keyValue, ownerId: id, actorId: actor.uid, ownerCollection: kind }, "archived");
    }
    tx.update(ref, {
      status: "archived",
      deletedAt: FieldValue.serverTimestamp(),
      deletedBy: actor.uid,
      updatedAt: FieldValue.serverTimestamp(),
      updatedBy: actor.uid,
    });
    appendAuditLog(tx, { actorId: actor.uid, actorType: "admin", action: `${kind}.archived`, resourceType: kind, resourceId: id, requestId, changeSummary: { changedFields: ["status"] }, metadata: {} });
  });
}

export async function getTaxonomy(kind: Kind, id: string) {
  const snap = await getDatabase().collection(kind).doc(id).get();
  if (!snap.exists) throw new AppError("NOT_FOUND", "Record was not found", 404);
  const parsed = config[kind].document.parse(snap.data()) as unknown as Record<string, unknown>;
  return serializeRow(kind, id, parsed);
}
