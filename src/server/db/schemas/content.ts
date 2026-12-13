import "server-only";
import { z } from "zod";
import { Timestamp } from "firebase-admin/firestore";
import { boundedStringArray, documentIdSchema, persistedMetadataSchema, slugSchema } from "@/server/db/schemas/common";
import { contentStatuses } from "@/server/db/schemas/enums";
import { mediaReferenceSchema, seoSchema } from "@/server/db/schemas/catalog";

const safeContentSchema = z.string().max(200_000).refine((value) => !/<script\b|javascript\s*:|\bon[a-z]+\s*=/i.test(value), "Executable HTML must not be stored in content");
const safeLinkSchema = z.string().trim().min(1).max(1000).refine((value) => value.startsWith("/") || /^https?:\/\//i.test(value), "Links must be local paths or HTTP(S) URLs");

export const contentBaseWriteSchema = z.object({
  title: z.string().trim().min(1).max(180), slug: slugSchema, description: z.string().max(5000).default(""), status: z.enum(contentStatuses).default("draft"),
  visible: z.boolean().default(true), displayOrder: z.number().int().min(0).max(1_000_000).default(0), scheduledAt: z.string().datetime({ offset: true }).nullable().default(null), seo: seoSchema.default({ noIndex: false }),
}).strict();

export const blogWriteSchema = contentBaseWriteSchema.extend({
  blogCategoryId: documentIdSchema, authorAdminId: documentIdSchema, contentFormat: z.enum(["markdown", "sanitized_html"]), body: safeContentSchema,
  coverAsset: mediaReferenceSchema.nullable().default(null), tagIds: boundedStringArray(30).default([]),
}).strict();
const storedScheduleSchema = z.custom<Timestamp>((value) => value instanceof Timestamp).nullable();
export const blogDocumentSchema = blogWriteSchema.omit({ scheduledAt: true }).extend({ ...persistedMetadataSchema.shape, scheduledAt: storedScheduleSchema, publishedAt: storedScheduleSchema.default(null) });

export const pageWriteSchema = contentBaseWriteSchema.extend({ body: safeContentSchema, contentFormat: z.enum(["markdown", "sanitized_html"]), templateKey: z.string().regex(/^[a-z][a-z0-9-]{1,50}$/).default("default") }).strict();
export const pageDocumentSchema = pageWriteSchema.omit({ scheduledAt: true }).extend({ ...persistedMetadataSchema.shape, scheduledAt: storedScheduleSchema, publishedAt: storedScheduleSchema.default(null) });

export const bannerWriteSchema = z.object({ title: z.string().trim().min(1).max(180), description: z.string().max(2000).default(""), desktopAssetId: documentIdSchema, mobileAssetId: documentIdSchema.nullable().default(null), ctaLabel: z.string().max(80).nullable().default(null), ctaUrl: safeLinkSchema.nullable().default(null), visible: z.boolean().default(true), status: z.enum(contentStatuses).default("draft"), displayOrder: z.number().int().min(0).max(1_000_000).default(0), scheduledAt: z.string().datetime({ offset: true }).nullable().default(null), seo: seoSchema.default({ noIndex: false }) }).strict();
export const bannerDocumentSchema = bannerWriteSchema.omit({ scheduledAt: true }).extend({ ...persistedMetadataSchema.shape, scheduledAt: storedScheduleSchema, publishedAt: storedScheduleSchema.default(null) });

const homepageSectionConfigs = {
  hero: z.object({ slideIds: boundedStringArray(20) }).strict(),
  categoryGrid: z.object({ categoryIds: boundedStringArray(30), columns: z.number().int().min(2).max(6).default(4) }).strict(),
  productRail: z.object({ source: z.enum(["manual", "category", "collection"]), productIds: boundedStringArray(30).default([]), sourceId: documentIdSchema.nullable().default(null), limit: z.number().int().min(1).max(30).default(12) }).strict(),
  bannerGroup: z.object({ bannerIds: boundedStringArray(10) }).strict(),
  blogFeed: z.object({ blogCategoryId: documentIdSchema.nullable().default(null), limit: z.number().int().min(1).max(12).default(3) }).strict(),
} as const;

export const homepageSectionRegistry = homepageSectionConfigs;
const sectionBaseFields = { title: z.string().trim().min(1).max(120), visible: z.boolean().default(true), status: z.enum(contentStatuses).default("draft"), displayOrder: z.number().int().min(0).max(1_000_000) };
const sectionDocumentFields = { ...persistedMetadataSchema.shape, scheduledAt: storedScheduleSchema, publishedAt: storedScheduleSchema.default(null) };
export const homepageSectionWriteSchema = z.discriminatedUnion("sectionType", [
  z.object({ ...sectionBaseFields, sectionType: z.literal("hero"), config: homepageSectionConfigs.hero, scheduledAt: z.string().datetime({ offset: true }).nullable().default(null) }).strict(),
  z.object({ ...sectionBaseFields, sectionType: z.literal("categoryGrid"), config: homepageSectionConfigs.categoryGrid, scheduledAt: z.string().datetime({ offset: true }).nullable().default(null) }).strict(),
  z.object({ ...sectionBaseFields, sectionType: z.literal("productRail"), config: homepageSectionConfigs.productRail, scheduledAt: z.string().datetime({ offset: true }).nullable().default(null) }).strict(),
  z.object({ ...sectionBaseFields, sectionType: z.literal("bannerGroup"), config: homepageSectionConfigs.bannerGroup, scheduledAt: z.string().datetime({ offset: true }).nullable().default(null) }).strict(),
  z.object({ ...sectionBaseFields, sectionType: z.literal("blogFeed"), config: homepageSectionConfigs.blogFeed, scheduledAt: z.string().datetime({ offset: true }).nullable().default(null) }).strict(),
]);
export const homepageSectionDocumentSchema = z.discriminatedUnion("sectionType", [
  z.object({ ...sectionBaseFields, ...sectionDocumentFields, sectionType: z.literal("hero"), config: homepageSectionConfigs.hero }).strict(),
  z.object({ ...sectionBaseFields, ...sectionDocumentFields, sectionType: z.literal("categoryGrid"), config: homepageSectionConfigs.categoryGrid }).strict(),
  z.object({ ...sectionBaseFields, ...sectionDocumentFields, sectionType: z.literal("productRail"), config: homepageSectionConfigs.productRail }).strict(),
  z.object({ ...sectionBaseFields, ...sectionDocumentFields, sectionType: z.literal("bannerGroup"), config: homepageSectionConfigs.bannerGroup }).strict(),
  z.object({ ...sectionBaseFields, ...sectionDocumentFields, sectionType: z.literal("blogFeed"), config: homepageSectionConfigs.blogFeed }).strict(),
]);

export const faqWriteSchema = contentBaseWriteSchema.extend({ answer: safeContentSchema, faqCategoryId: documentIdSchema }).strict();
export const testimonialWriteSchema = contentBaseWriteSchema.extend({ quote: z.string().trim().min(1).max(5000), personName: z.string().trim().min(1).max(150), roleOrCompany: z.string().max(180).nullable().default(null), portrait: mediaReferenceSchema.nullable().default(null) }).strict();
