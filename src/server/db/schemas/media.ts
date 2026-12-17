import "server-only";
import { z } from "zod";
import { boundedStringArray, documentIdSchema, persistedMetadataSchema } from "@/server/db/schemas/common";
import { uploadStatuses } from "@/server/db/schemas/enums";

export const mediaAssetWriteSchema = z.object({
  cloudinaryAssetId: z.string().trim().min(1).max(200), publicId: z.string().trim().min(1).max(500), resourceType: z.enum(["image", "video", "raw"]),
  deliveryType: z.enum(["upload", "private", "authenticated"]), version: z.number().int().positive(), secureUrl: z.string().url(), format: z.string().regex(/^[a-z0-9]{1,12}$/i),
  width: z.number().int().min(0).max(100_000).nullable(), height: z.number().int().min(0).max(100_000).nullable(), bytes: z.number().int().min(0).max(100_000_000),
  originalFilename: z.string().max(255), altText: z.string().max(500).default(""), folder: z.string().max(300), assetFolder: z.string().max(300).nullable().default(null), tags: boundedStringArray(30).default([]),
  uploadStatus: z.enum(uploadStatuses), uploadedBy: documentIdSchema,
}).strict();
export const mediaAssetDocumentSchema = mediaAssetWriteSchema.extend(persistedMetadataSchema.shape);
export const mediaUpdateSchema = z.object({ altText: z.string().max(500), tags: boundedStringArray(30) }).strict();
