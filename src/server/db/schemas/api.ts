import "server-only";
import { z } from "zod";
import { productWriteSchema, productVariantWriteSchema } from "@/server/db/schemas/catalog";
import { documentIdSchema } from "@/server/db/schemas/common";
import { moneySchema } from "@/server/db/schemas/money";

export const apiDateSchema = z.string().datetime({ offset: true });
export const apiDocumentMetadataSchema = z.object({ schemaVersion: z.number().int().min(1), createdAt: apiDateSchema, updatedAt: apiDateSchema, createdBy: documentIdSchema, updatedBy: documentIdSchema, deletedAt: apiDateSchema.nullable().optional(), deletedBy: documentIdSchema.nullable().optional() });
export const productApiSchema = productWriteSchema.safeExtend({ id: documentIdSchema, ...apiDocumentMetadataSchema.shape });
export const productVariantApiSchema = productVariantWriteSchema.safeExtend({ id: documentIdSchema, ...apiDocumentMetadataSchema.shape });
export const moneyApiSchema = moneySchema;
