import "server-only";
import { z } from "zod";
import { boundedStringArray, documentIdSchema, persistedMetadataSchema, schemaVersion, slugSchema } from "@/server/db/schemas/common";
import { currencyCodeSchema, minorUnitsSchema } from "@/server/db/schemas/money";
import { productPublicationStatuses, variantStatuses } from "@/server/db/schemas/enums";

const attributeValueSchema = z.union([z.string().max(200), z.number().finite(), z.boolean(), z.array(z.string().max(100)).max(20)]);
export const dimensionsSchema = z.object({
  length: z.number().int().min(0).max(10_000_000),
  width: z.number().int().min(0).max(10_000_000),
  height: z.number().int().min(0).max(10_000_000),
}).strict();
export const seoSchema = z.object({
  title: z.string().max(70).optional(),
  description: z.string().max(180).optional(),
  canonicalUrl: z.string().url().max(1000).optional(),
  ogImageUrl: z.string().url().max(1000).optional(),
  noIndex: z.boolean().default(false),
}).strict();
export const mediaReferenceSchema = z.object({ assetId: documentIdSchema, role: z.enum(["image", "video"]), altText: z.string().max(500).default("") }).strict();
const richTextSchema = z.string().max(50_000).refine((value) => !/<script\b|javascript\s*:|\bon[a-z]+\s*=/i.test(value), "Executable HTML must not be stored as rich text");

export const productFieldsSchema = z.object({
  name: z.string().trim().min(1).max(180), slug: slugSchema, shortDescription: z.string().max(500).default(""), description: richTextSchema.default(""),
  categoryIds: boundedStringArray(30), brandId: documentIdSchema.nullable().default(null), collectionIds: boundedStringArray(50).default([]), tags: boundedStringArray(50).default([]),
  specifications: z.record(z.string().min(1).max(80), attributeValueSchema).default({}), attributes: z.record(z.string().min(1).max(80), attributeValueSchema).default({}),
  media: z.array(mediaReferenceSchema).max(50).default([]), thumbnailAssetId: documentIdSchema.nullable().default(null),
  seo: seoSchema.default({ noIndex: false }), publicationStatus: z.enum(productPublicationStatuses).default("draft"),
  featured: z.boolean().default(false), relatedProductIds: boundedStringArray(30).default([]),
  requiresShipping: z.boolean().default(true), weightGrams: z.number().int().min(0).max(10_000_000).nullable().default(null),
  dimensionsMm: dimensionsSchema.nullable().default(null), taxCode: z.string().max(80).nullable().default(null),
}).strict();

function productRefinements(value: z.infer<typeof productFieldsSchema>, context: z.RefinementCtx) {
  if (Object.keys(value.specifications).length > 100) context.addIssue({ code: "custom", path: ["specifications"], message: "At most 100 specifications are allowed" });
  if (Object.keys(value.attributes).length > 100) context.addIssue({ code: "custom", path: ["attributes"], message: "At most 100 attributes are allowed" });
  if (new Set(value.categoryIds).size !== value.categoryIds.length) context.addIssue({ code: "custom", path: ["categoryIds"], message: "Duplicate category selected" });
  if (new Set(value.collectionIds).size !== value.collectionIds.length) context.addIssue({ code: "custom", path: ["collectionIds"], message: "Duplicate collection selected" });
  if (new Set(value.relatedProductIds).size !== value.relatedProductIds.length) context.addIssue({ code: "custom", path: ["relatedProductIds"], message: "Duplicate related product" });
  const mediaIds = value.media.map((item) => item.assetId);
  if (new Set(mediaIds).size !== mediaIds.length) context.addIssue({ code: "custom", path: ["media"], message: "Media assets may only be referenced once per product" });
  if (value.thumbnailAssetId && !mediaIds.includes(value.thumbnailAssetId)) context.addIssue({ code: "custom", path: ["thumbnailAssetId"], message: "Thumbnail must be one of the product media assets" });
}

export const productWriteSchema = productFieldsSchema.superRefine(productRefinements);
export const productUpdateSchema = productFieldsSchema.partial().strict().refine((value) => Object.keys(value).length > 0, { message: "At least one field is required" });
export const productDocumentSchema = productFieldsSchema.safeExtend(persistedMetadataSchema.shape).passthrough().superRefine(productRefinements);

export const variantAttributeSchema = z.object({ attributeId: documentIdSchema, valueKey: z.string().trim().min(1).max(100), label: z.string().trim().min(1).max(120) }).strict();
export const productVariantFieldsSchema = z.object({
  sku: z.string().trim().min(1).max(80), barcode: z.string().trim().max(100).nullable().default(null), attributes: z.array(variantAttributeSchema).max(20).default([]),
  mrpMinor: minorUnitsSchema, sellingPriceMinor: minorUnitsSchema, costPriceMinor: minorUnitsSchema.nullable().default(null), currency: currencyCodeSchema,
  media: z.array(mediaReferenceSchema).max(20).default([]), weightGrams: z.number().int().min(0).max(10_000_000).nullable().default(null),
  dimensionsMm: dimensionsSchema.nullable().default(null), status: z.enum(variantStatuses).default("active"),
}).strict();
export const productVariantInputSchema = productVariantFieldsSchema.safeExtend({ productId: documentIdSchema }).superRefine((variant, context) => {
  if (variant.sellingPriceMinor > variant.mrpMinor) context.addIssue({ code: "custom", path: ["sellingPriceMinor"], message: "Selling price cannot exceed MRP" });
  const keys = variant.attributes.map((attribute) => attribute.attributeId);
  if (new Set(keys).size !== keys.length) context.addIssue({ code: "custom", path: ["attributes"], message: "An attribute may appear only once in a variant combination" });
  if (new Set(variant.media.map((item) => item.assetId)).size !== variant.media.length) context.addIssue({ code: "custom", path: ["media"], message: "Media assets may only be referenced once per variant" });
});
export const productVariantWriteSchema = productVariantFieldsSchema.superRefine((variant, context) => {
  if (variant.sellingPriceMinor > variant.mrpMinor) context.addIssue({ code: "custom", path: ["sellingPriceMinor"], message: "Selling price cannot exceed MRP" });
  const keys = variant.attributes.map((attribute) => attribute.attributeId);
  if (new Set(keys).size !== keys.length) context.addIssue({ code: "custom", path: ["attributes"], message: "An attribute may appear only once in a variant combination" });
  if (new Set(variant.media.map((item) => item.assetId)).size !== variant.media.length) context.addIssue({ code: "custom", path: ["media"], message: "Media assets may only be referenced once per variant" });
});
export const productVariantDocumentSchema = productVariantFieldsSchema.safeExtend(persistedMetadataSchema.shape).passthrough().superRefine((variant, context) => {
  if (variant.sellingPriceMinor > variant.mrpMinor) context.addIssue({ code: "custom", path: ["sellingPriceMinor"], message: "Selling price cannot exceed MRP" });
});
export const productVariantUpdateSchema = productVariantFieldsSchema.partial().strict().refine((value) => Object.keys(value).length > 0, { message: "At least one field is required" });

export type ProductWrite = z.infer<typeof productWriteSchema>;
export type ProductVariantWrite = z.infer<typeof productVariantWriteSchema>;

export function deriveVariantPriceRange(variants: readonly Pick<ProductVariantWrite, "status" | "sellingPriceMinor" | "currency">[]) {
  const active = variants.filter((variant) => variant.status === "active");
  if (active.length === 0) return null;
  const currency = active[0].currency;
  if (active.some((variant) => variant.currency !== currency)) throw new Error("All active variants of a product must use one currency");
  const prices = active.map((variant) => variant.sellingPriceMinor);
  return { minimumSellingPriceMinor: Math.min(...prices), maximumSellingPriceMinor: Math.max(...prices), currency };
}

export const categoryWriteSchema = z.object({ name: z.string().trim().min(1).max(150), slug: slugSchema, parentId: documentIdSchema.nullable().default(null), ancestorIds: boundedStringArray(12).default([]), description: z.string().max(5000).default(""), image: mediaReferenceSchema.nullable().default(null), status: z.enum(["active", "inactive", "archived"]).default("active"), displayOrder: z.number().int().min(0).max(1_000_000).default(0), seo: seoSchema.default({ noIndex: false }) }).strict();
export const categoryDocumentSchema = categoryWriteSchema.extend(persistedMetadataSchema.shape);
export const brandWriteSchema = z.object({ name: z.string().trim().min(1).max(150), slug: slugSchema, description: z.string().max(5000).default(""), logo: mediaReferenceSchema.nullable().default(null), status: z.enum(["active", "inactive", "archived"]).default("active"), featured: z.boolean().default(false), seo: seoSchema.default({ noIndex: false }) }).strict();
export const brandDocumentSchema = brandWriteSchema.extend(persistedMetadataSchema.shape);
export const attributeWriteSchema = z.object({ key: z.string().regex(/^[a-z][a-z0-9_]{1,79}$/), label: z.string().trim().min(1).max(120), valueType: z.enum(["text", "number", "boolean", "option"]), options: z.array(z.object({ valueKey: z.string().min(1).max(100), label: z.string().min(1).max(120) }).strict()).max(100).default([]), filterable: z.boolean().default(false), variantAxis: z.boolean().default(false), displayOrder: z.number().int().min(0).max(1_000_000).default(0), status: z.enum(["active", "inactive", "archived"]).default("active") }).strict().superRefine((attribute, context) => {
  if (attribute.valueType !== "option" && attribute.options.length > 0) context.addIssue({ code: "custom", path: ["options"], message: "Only option attributes may define choices" });
  if (attribute.valueType === "option" && attribute.options.length === 0) context.addIssue({ code: "custom", path: ["options"], message: "Option attributes require at least one choice" });
  const keys = attribute.options.map((option) => option.valueKey);
  if (new Set(keys).size !== keys.length) context.addIssue({ code: "custom", path: ["options"], message: "Option values must be unique" });
});
export const attributeDocumentSchema = attributeWriteSchema.safeExtend(persistedMetadataSchema.shape);
export const collectionWriteSchema = z.object({
  name: z.string().trim().min(1).max(150), slug: slugSchema, description: z.string().max(5000).default(""),
  banner: mediaReferenceSchema.nullable().default(null), productIds: boundedStringArray(500).default([]),
  featured: z.boolean().default(false), displayOrder: z.number().int().min(0).max(1_000_000).default(0),
  status: z.enum(["active", "inactive", "archived"]).default("active"), seo: seoSchema.default({ noIndex: false }),
}).strict().superRefine((collection, context) => {
  if (new Set(collection.productIds).size !== collection.productIds.length) context.addIssue({ code: "custom", path: ["productIds"], message: "Duplicate product selected" });
});
export const collectionDocumentSchema = collectionWriteSchema.safeExtend(persistedMetadataSchema.shape).passthrough();
