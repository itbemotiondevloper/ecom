import "server-only";
import { z } from "zod";
import { persistedMetadataSchema, slugSchema } from "@/server/db/schemas/common";
import type { ContentModuleDef, FieldDef } from "@/features/content/modules";

const safeRichText = z.string().max(200_000).refine(
  (value) => !/<script\b|javascript\s*:|\bon[a-z]+\s*=/i.test(value),
  "Executable HTML must not be stored in content",
);

const safeLink = z.string().max(1000).refine(
  (value) => value === "" || value.startsWith("/") || /^https?:\/\//i.test(value),
  "Links must be local paths or HTTP(S) URLs",
);

const dateString = z.string().max(40).refine((value) => value === "" || !Number.isNaN(Date.parse(value)), "Use a valid date");
const tagArray = z.array(z.string().trim().min(1).max(500)).max(100);

function baseSchema(field: FieldDef): z.ZodTypeAny {
  switch (field.type) {
    case "text":
      return field.required ? z.string().trim().min(1).max(500) : z.string().max(500);
    case "textarea":
      return field.required ? z.string().trim().min(1).max(20_000) : z.string().max(20_000);
    case "richtext":
      return field.required ? safeRichText.refine((value) => value.trim().length > 0, "Content is required") : safeRichText;
    case "number":
      return z.number().int().min(-1_000_000_000).max(1_000_000_000);
    case "money":
      return z.number().int().min(0).max(Number.MAX_SAFE_INTEGER);
    case "percent":
      return z.number().int().min(0).max(100_000);
    case "boolean":
      return z.boolean();
    case "select": {
      const values = new Set((field.options ?? []).map((option) => option.value));
      return z.string().max(80).refine((value) => values.has(value), "Choose a valid option");
    }
    case "date":
      return dateString;
    case "datetime":
      return dateString;
    case "slug":
      return field.required ? slugSchema : z.union([slugSchema, z.literal("")]);
    case "tags":
      return tagArray;
    case "url":
      return field.required ? safeLink.refine((value) => value.length > 0, "A URL is required") : safeLink;
    case "email":
      return field.required ? z.string().trim().email().max(254) : z.union([z.string().trim().email().max(254), z.literal("")]);
    case "color":
      return z.string().max(40).refine((value) => value === "" || /^#[0-9a-f]{3,8}$/i.test(value), "Use a hex colour");
    default:
      return z.string().max(500);
  }
}

function defaultValue(field: FieldDef): unknown {
  if (field.defaultValue !== undefined) return field.defaultValue;
  switch (field.type) {
    case "boolean": return false;
    case "number":
    case "money":
    case "percent": return 0;
    case "tags": return [];
    case "date":
    case "datetime": return "";
    case "select": return field.options?.[0]?.value ?? "";
    default: return "";
  }
}

function fieldSchema(field: FieldDef): z.ZodTypeAny {
  const schema = baseSchema(field);
  if (field.required && field.defaultValue === undefined) return schema;
  return schema.default(defaultValue(field));
}

const shapeCache = new WeakMap<ContentModuleDef, z.ZodObject<Record<string, z.ZodTypeAny>>>();

export function contentWriteSchema(module: ContentModuleDef): z.ZodObject<Record<string, z.ZodTypeAny>> {
  const cached = shapeCache.get(module);
  if (cached) return cached;
  const shape: Record<string, z.ZodTypeAny> = {};
  for (const field of module.fields) shape[field.name] = fieldSchema(field);
  const schema = z.object(shape).strict();
  shapeCache.set(module, schema);
  return schema;
}

export function contentDocumentSchema(module: ContentModuleDef) {
  return contentWriteSchema(module).extend(persistedMetadataSchema.shape);
}

export type ContentWrite = Record<string, unknown>;
