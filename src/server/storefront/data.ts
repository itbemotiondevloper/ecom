import "server-only";
import { cache } from "react";
import type { DocumentData, QueryDocumentSnapshot, Timestamp } from "firebase-admin/firestore";
import { getDatabase } from "@/server/db/firestore";
import { mediaAssetDocumentSchema } from "@/server/db/schemas/media";
import { categoryDocumentSchema, productDocumentSchema, productVariantDocumentSchema } from "@/server/db/schemas/catalog";
import { attributeDocumentSchema } from "@/server/db/schemas/catalog";
import { storeSettingsDocumentSchema } from "@/server/db/schemas/configuration";
import { contentDocumentSchema } from "@/server/content/schema";
import { contentModuleMap } from "@/features/content/modules";
import type {
  StorefrontBlogSummary,
  StorefrontCategory,
  StorefrontCollection,
  StorefrontFeature,
  StorefrontHeroSlide,
  StorefrontHomeData,
  StorefrontImage,
  StorefrontOption,
  StorefrontPage,
  StorefrontProduct,
  StorefrontShell,
  StorefrontTestimonial,
  StorefrontVariant,
} from "@/features/storefront/types";

const DEFAULT_SHELL: StorefrontShell = { storeName: "BeMotion", currency: "INR", locale: "en-IN", timeZone: "Asia/Kolkata", available: false };
const PRODUCT_LIST_LIMIT = 48;

function iso(value: Timestamp | null | undefined): string {
  return value ? value.toDate().toISOString() : new Date(0).toISOString();
}

function asString(value: unknown): string {
  return typeof value === "string" ? value : "";
}

function asNumber(value: unknown): number {
  return typeof value === "number" && Number.isFinite(value) ? value : 0;
}

function asStringArray(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((entry): entry is string => typeof entry === "string") : [];
}

function asBoolean(value: unknown): boolean {
  return value === true;
}

async function safely<T>(fallback: T, run: () => Promise<T>, label: string): Promise<T> {
  try {
    return await run();
  } catch (error) {
    process.stderr.write(`[storefront] ${label} unavailable: ${error instanceof Error ? error.message : "unknown error"}\n`);
    return fallback;
  }
}

async function mediaMap(assetIds: readonly string[]): Promise<Map<string, StorefrontImage>> {
  const ids = [...new Set(assetIds.filter(Boolean))];
  const map = new Map<string, StorefrontImage>();
  if (ids.length === 0) return map;
  const database = getDatabase();
  for (let index = 0; index < ids.length; index += 100) {
    const chunk = ids.slice(index, index + 100);
    const snapshots = await database.getAll(...chunk.map((id) => database.collection("mediaAssets").doc(id)));
    for (const snapshot of snapshots) {
      if (!snapshot.exists) continue;
      const parsed = mediaAssetDocumentSchema.safeParse(snapshot.data());
      if (!parsed.success || parsed.data.deletedAt || parsed.data.uploadStatus === "archived") continue;
      map.set(snapshot.id, { url: parsed.data.secureUrl, alt: parsed.data.altText || parsed.data.originalFilename });
    }
  }
  return map;
}

async function readVariants(productId: string): Promise<StorefrontVariant[]> {
  const snapshot = await getDatabase().collection("products").doc(productId).collection("variants").orderBy("createdAt", "asc").limit(50).get();
  const variants: (StorefrontVariant & { _mediaAssetIds?: string[] })[] = [];
  for (const document of snapshot.docs) {
    const parsed = productVariantDocumentSchema.safeParse(document.data());
    if (!parsed.success || parsed.data.status !== "active") continue;
    const data = parsed.data;
    variants.push({
      id: document.id,
      sku: data.sku,
      attributes: data.attributes.map((attribute) => ({ attributeId: attribute.attributeId, valueKey: attribute.valueKey, label: attribute.label })),
      mrpMinor: data.mrpMinor,
      sellingPriceMinor: data.sellingPriceMinor,
      currency: data.currency,
      imageUrl: null,
      _mediaAssetIds: data.media.filter((m) => m.role === "image").map((m) => m.assetId),
    });
  }
  const assetIds = variants.flatMap((v) => v._mediaAssetIds ?? []);
  const images = await mediaMap(assetIds);
  return variants.map(({ _mediaAssetIds, ...variant }) => ({
    ...variant,
    imageUrl: (_mediaAssetIds ?? []).map((id) => images.get(id)?.url).find((url): url is string => Boolean(url)) ?? null,
  }));
}
function mapProduct(
  document: QueryDocumentSnapshot<DocumentData>,
  variants: StorefrontVariant[],
  images: Map<string, StorefrontImage>,
  options: StorefrontOption[],
  mediaRefs: { assetId: string; role: string; altText: string }[],
): StorefrontProduct | null {
  const parsed = productDocumentSchema.safeParse(document.data());
  if (!parsed.success) return null;
  const data = parsed.data;
  const active = variants.filter((variant) => variant.sellingPriceMinor >= 0);
  if (active.length === 0) return null;
  const prices = active.map((variant) => variant.sellingPriceMinor);
  const defaultVariant = active[0];
  const productImages: StorefrontImage[] = mediaRefs
    .filter((reference) => reference.role === "image")
    .map((reference) => images.get(reference.assetId))
    .filter((image): image is StorefrontImage => Boolean(image));
  const variantImages = variants.map((variant) => variant.imageUrl).filter((url): url is string => Boolean(url));
  const gallery = productImages.length > 0 ? productImages : variantImages.map((url) => ({ url, alt: data.name }));
  return {
    id: document.id,
    name: data.name,
    slug: data.slug,
    shortDescription: data.shortDescription,
    description: data.description,
    featured: data.featured,
    tags: data.tags,
    categoryIds: data.categoryIds,
    collectionIds: data.collectionIds,
    priceMinor: Math.min(...prices),
    compareAtMinor: defaultVariant.mrpMinor > defaultVariant.sellingPriceMinor ? defaultVariant.mrpMinor : null,
    currency: defaultVariant.currency,
    image: gallery[0]?.url ?? null,
    images: gallery,
    variants,
    options,
    specifications: Object.fromEntries(Object.entries(data.specifications).filter(([, value]) => ["string", "number", "boolean"].includes(typeof value) || Array.isArray(value))) as StorefrontProduct["specifications"],
    createdAt: iso(data.createdAt),
  };
}

async function attributeOptions(variants: StorefrontVariant[]): Promise<StorefrontOption[]> {
  const attributeIds = [...new Set(variants.flatMap((variant) => variant.attributes.map((attribute) => attribute.attributeId)))];
  if (attributeIds.length === 0) return [];
  const labels = new Map<string, string>();
  for (const id of attributeIds) {
    const snapshot = await getDatabase().collection("attributes").doc(id).get();
    if (!snapshot.exists) continue;
    const parsed = attributeDocumentSchema.safeParse(snapshot.data());
    if (parsed.success) labels.set(id, parsed.data.label);
  }
  const options = new Map<string, StorefrontOption>();
  for (const variant of variants) {
    for (const attribute of variant.attributes) {
      const existing = options.get(attribute.attributeId) ?? { attributeId: attribute.attributeId, label: labels.get(attribute.attributeId) ?? "Option", values: [] };
      if (!existing.values.some((value) => value.valueKey === attribute.valueKey)) existing.values.push({ valueKey: attribute.valueKey, label: attribute.label });
      options.set(attribute.attributeId, existing);
    }
  }
  return [...options.values()];
}

async function mapProducts(documents: QueryDocumentSnapshot<DocumentData>[]): Promise<StorefrontProduct[]> {
  const mediaIds = documents.flatMap((document) => {
    const data = document.data();
    return Array.isArray(data.media) ? data.media.map((reference: { assetId?: unknown }) => typeof reference.assetId === "string" ? reference.assetId : "").filter(Boolean) : [];
  });
  const images = await mediaMap(mediaIds);
  const products = await Promise.all(documents.map(async (document) => {
    const variants = await readVariants(document.id);
    const mediaRefs = Array.isArray(document.data().media) ? document.data().media.filter((reference: unknown): reference is { assetId: string; role: string; altText: string } => typeof reference === "object" && reference !== null && "assetId" in reference) : [];
    return mapProduct(document, variants, images, [], mediaRefs);
  }));
  return products.filter((product): product is StorefrontProduct => product !== null);
}

async function publishedProducts(limit = PRODUCT_LIST_LIMIT): Promise<StorefrontProduct[]> {
  const database = getDatabase();
  const snapshot = await database.collection("products").where("publicationStatus", "==", "published").orderBy("createdAt", "desc").limit(Math.min(limit, 100)).get();
  return mapProducts(snapshot.docs);
}

export const listPublishedProducts = cache(async (limit = PRODUCT_LIST_LIMIT): Promise<StorefrontProduct[]> => safely([], () => publishedProducts(limit), "products"));

export const getStorefrontShell = cache(async (): Promise<StorefrontShell> => {
  const snapshot = await safely(null, async () => {
    const document = await getDatabase().doc("settings/store").get();
    return document.exists ? document.data() ?? null : null;
  }, "settings");
  const parsed = snapshot ? storeSettingsDocumentSchema.safeParse(snapshot) : null;
  if (parsed?.success) return { storeName: parsed.data.storeName, currency: parsed.data.defaultCurrency, locale: parsed.data.locale, timeZone: parsed.data.timeZone, available: true };
  return DEFAULT_SHELL;
});

export const getProductBySlug = cache(async (slug: string): Promise<{ product: StorefrontProduct; categoryNames: { id: string; name: string; slug: string }[] } | null> => {
  return safely(null, async () => {
    const database = getDatabase();
    const snapshot = await database.collection("products").where("slug", "==", slug).where("publicationStatus", "==", "published").limit(1).get();
    const document = snapshot.docs[0];
    if (!document) return null;
    const variants = await readVariants(document.id);
    const data = document.data();
    const mediaRefs = Array.isArray(data.media) ? data.media : [];
    const images = await mediaMap(mediaRefs.map((reference: { assetId?: string }) => reference.assetId ?? ""));
    const options = await attributeOptions(variants);
    const product = mapProduct(document, variants, images, options, mediaRefs);
    if (!product) return null;
    const categories: { id: string; name: string; slug: string }[] = [];
    for (const id of product.categoryIds.slice(0, 4)) {
      const category = await database.collection("categories").doc(id).get();
      if (!category.exists) continue;
      const parsed = categoryDocumentSchema.safeParse(category.data());
      if (parsed.success) categories.push({ id, name: parsed.data.name, slug: parsed.data.slug });
    }
    return { product, categoryNames: categories };
  }, "product");
});

export const listActiveCategories = cache(async (): Promise<StorefrontCategory[]> => safely([], async () => {
  const snapshot = await getDatabase().collection("categories").where("status", "==", "active").orderBy("displayOrder", "asc").limit(100).get();
  const categories: StorefrontCategory[] = [];
  for (const document of snapshot.docs) {
    const parsed = categoryDocumentSchema.safeParse(document.data());
    if (!parsed.success) continue;
    const image = parsed.data.image ? await mediaMap([parsed.data.image.assetId]) : new Map();
    categories.push({
      id: document.id,
      name: parsed.data.name,
      slug: parsed.data.slug,
      description: parsed.data.description,
      image: image.get(parsed.data.image?.assetId ?? "")?.url ?? null,
      productCount: 0,
    });
  }
  return categories;
}, "categories"));

export const listCollections = cache(async (): Promise<StorefrontCollection[]> => safely([], async () => {
  const snapshot = await getDatabase().collection("collections").where("status", "==", "active").orderBy("displayOrder", "asc").limit(50).get();
  return snapshot.docs.flatMap((document) => {
    const data = document.data();
    const name = asString(data.name);
    const slug = asString(data.slug);
    if (!name || !slug) return [];
    return [{
      id: document.id,
      name,
      slug,
      description: asString(data.description),
      bannerUrl: asString(data.bannerUrl) || null,
      featured: asBoolean(data.featured),
      productIds: asStringArray(data.productIds),
    }];
  });
}, "collections"));

export const getCollectionBySlug = cache(async (slug: string): Promise<{ collection: StorefrontCollection; products: StorefrontProduct[] } | null> => safely(null, async () => {
  const snapshot = await getDatabase().collection("collections").where("slug", "==", slug).where("status", "==", "active").limit(1).get();
  const document = snapshot.docs[0];
  if (!document) return null;
  const data = document.data();
  const collection: StorefrontCollection = {
    id: document.id,
    name: asString(data.name),
    slug: asString(data.slug),
    description: asString(data.description),
    bannerUrl: asString(data.bannerUrl) || null,
    featured: asBoolean(data.featured),
    productIds: asStringArray(data.productIds),
  };
  const all = await publishedProducts(100);
  const products = collection.productIds.length > 0 ? all.filter((product) => collection.productIds.includes(product.id)) : all.filter((product) => product.collectionIds.includes(collection.id));
  return { collection, products };
}, "collection"));

export const listPublishedBlogs = cache(async (limit = 12): Promise<StorefrontBlogSummary[]> => safely([], async () => {
  const contentModule = contentModuleMap.blogs;
  const snapshot = await getDatabase().collection(contentModule.collection).where("status", "==", "published").orderBy("updatedAt", "desc").limit(Math.min(limit, 24)).get();
  return snapshot.docs.flatMap((document) => {
    const parsed = contentDocumentSchema(contentModule).safeParse(document.data());
    if (!parsed.success) return [];
    const data = parsed.data;
    return [{
      id: document.id,
      title: asString(data.title),
      slug: asString(data.slug),
      excerpt: asString(data.excerpt),
      coverImageUrl: asString(data.coverImageUrl) || null,
      author: asString(data.author),
      category: asString(data.category),
      publishedAt: iso(data.updatedAt as Timestamp),
    }];
  });
}, "blogs"));

export const getBlogBySlug = cache(async (slug: string): Promise<(StorefrontBlogSummary & { body: string }) | null> => safely(null, async () => {
  const contentModule = contentModuleMap.blogs;
  const snapshot = await getDatabase().collection(contentModule.collection).where("slug", "==", slug).where("status", "==", "published").limit(1).get();
  const document = snapshot.docs[0];
  if (!document) return null;
  const parsed = contentDocumentSchema(contentModule).safeParse(document.data());
  if (!parsed.success) return null;
  const data = parsed.data;
  return {
    id: document.id,
    title: asString(data.title),
    slug: asString(data.slug),
    excerpt: asString(data.excerpt),
    coverImageUrl: asString(data.coverImageUrl) || null,
    author: asString(data.author),
    category: asString(data.category),
    publishedAt: iso(data.updatedAt as Timestamp),
    body: asString(data.body),
  };
}, "blog"));

export const getPageBySlug = cache(async (slug: string): Promise<StorefrontPage | null> => safely(null, async () => {
  const contentModule = contentModuleMap.pages;
  const snapshot = await getDatabase().collection(contentModule.collection).where("slug", "==", slug).where("status", "==", "published").limit(1).get();
  const document = snapshot.docs[0];
  if (!document) return null;
  const parsed = contentDocumentSchema(contentModule).safeParse(document.data());
  if (!parsed.success) return null;
  return { title: asString(parsed.data.title), slug: asString(parsed.data.slug), body: asString(parsed.data.body), seoTitle: asString(parsed.data.seoTitle), seoDescription: asString(parsed.data.seoDescription) };
}, "page"));

export const getRelatedProducts = cache(async (product: StorefrontProduct, limit = 4): Promise<StorefrontProduct[]> => {
  const all = await listPublishedProducts(100);
  const related = all.filter((candidate) => candidate.id !== product.id && (candidate.collectionIds.some((id) => product.collectionIds.includes(id)) || candidate.categoryIds.some((id) => product.categoryIds.includes(id))));
  return related.slice(0, limit);
});

export const getStorefrontHome = cache(async (): Promise<StorefrontHomeData> => {
  const shell = await getStorefrontShell();
  const [products, categories, collections, hero, features, testimonials, posts] = await Promise.all([
    listPublishedProducts(48),
    listActiveCategories(),
    listCollections(),
    safely<StorefrontHeroSlide | null>(null, async () => {
      const contentModule = contentModuleMap["hero-slider"];
      const snapshot = await getDatabase().collection(contentModule.collection).where("status", "==", "published").orderBy("displayOrder", "asc").limit(5).get();
      for (const document of snapshot.docs) {
        const parsed = contentDocumentSchema(contentModule).safeParse(document.data());
        if (!parsed.success || parsed.data.visible === false) continue;
        const data = parsed.data;
        return {
          heading: asString(data.heading),
          subheading: asString(data.subheading),
          description: asString(data.description),
          imageUrl: asString(data.desktopImageUrl) || null,
          mobileImageUrl: asString(data.mobileImageUrl) || null,
          ctaText: asString(data.ctaText),
          ctaUrl: asString(data.ctaUrl),
        };
      }
      return null;
    }, "hero"),
    safely<StorefrontFeature[]>([], async () => {
      const contentModule = contentModuleMap.features;
      const snapshot = await getDatabase().collection(contentModule.collection).where("status", "==", "active").orderBy("displayOrder", "asc").limit(6).get();
      return snapshot.docs.flatMap((document) => {
        const parsed = contentDocumentSchema(contentModule).safeParse(document.data());
        if (!parsed.success) return [];
        return [{ title: asString(parsed.data.title), description: asString(parsed.data.description), icon: asString(parsed.data.icon) }];
      });
    }, "features"),
    safely<StorefrontTestimonial[]>([], async () => {
      const contentModule = contentModuleMap.testimonials;
      const snapshot = await getDatabase().collection(contentModule.collection).where("status", "==", "published").orderBy("displayOrder", "asc").limit(9).get();
      return snapshot.docs.flatMap((document) => {
        const parsed = contentDocumentSchema(contentModule).safeParse(document.data());
        if (!parsed.success || parsed.data.visible === false) return [];
        return [{
          personName: asString(parsed.data.personName),
          roleOrCompany: asString(parsed.data.roleOrCompany),
          quote: asString(parsed.data.quote),
          rating: Math.min(5, Math.max(1, asNumber(parsed.data.rating))),
          portraitUrl: asString(parsed.data.portraitUrl) || null,
        }];
      });
    }, "testimonials"),
    listPublishedBlogs(3),
  ]);
  const collectionById = new Map(collections.map((collection) => [collection.id, collection]));
  const featuredCollectionNames = new Map(
    [...collectionById.values()].map((collection) => [collection.id, collection.name]),
  );
  for (const product of products) {
    if (!product.shortDescription) product.shortDescription = product.tags.slice(0, 2).join(" · ");
    product.collectionIds = product.collectionIds.filter((id) => featuredCollectionNames.has(id));
  }
  const featured = products.filter((product) => product.featured).slice(0, 8);
  return {
    shell,
    hero,
    categories: categories.slice(0, 4),
    newArrivals: products.slice(0, 8),
    featured: featured.length > 0 ? featured : products.slice(0, 4),
    collections: collections.filter((collection) => collection.featured).slice(0, 3),
    features,
    testimonials,
    posts,
  };
});

export const getStorefrontStats = cache(async (): Promise<{ productCount: number; categoryCount: number }> => {
  const [products, categories] = await Promise.all([listPublishedProducts(100), listActiveCategories()]);
  return { productCount: products.length, categoryCount: categories.length };
});

export const listProductsForCategory = cache(async (categoryId: string): Promise<StorefrontProduct[]> => {
  const all = await listPublishedProducts(100);
  return all.filter((product) => product.categoryIds.includes(categoryId));
});

export function mediaDirectionLabel(role: string): string {
  return role === "image" ? "Image" : role;
}
