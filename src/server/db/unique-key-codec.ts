import "server-only";
import { createHash } from "node:crypto";
import { slugSchema } from "@/server/db/schemas/common";
import { uniqueKeyNamespaces } from "@/server/db/schemas/enums";

export type UniqueKeyNamespace = (typeof uniqueKeyNamespaces)[number];
const namespaceSet = new Set<string>(uniqueKeyNamespaces);

export function normalizeUniqueKey(namespace: UniqueKeyNamespace, rawValue: string): string {
  if (!namespaceSet.has(namespace)) throw new Error("Unsupported unique key namespace");
  const value = rawValue.normalize("NFKC").trim();
  const maxLength = namespace === "product-variant-combination" ? 1000 : 200;
  if (!value || value.length > maxLength) throw new Error("Unique key is empty or too long");
  if (namespace.endsWith("-slug")) {
    const slug = value.toLocaleLowerCase("en-US").replace(/[\s_]+/g, "-").replace(/-+/g, "-").replace(/^-|-$/g, "");
    return slugSchema.parse(slug);
  }
  if (namespace === "product-variant-combination") return value;
  const normalized = value.toLocaleUpperCase("en-US").replace(/\s+/g, "-");
  const pattern = namespace === "product-sku" || namespace === "attribute-key" ? /^[A-Z0-9][A-Z0-9._-]{0,79}$/ : /^[A-Z0-9][A-Z0-9-]{0,79}$/;
  if (!pattern.test(normalized)) throw new Error("Unique key contains unsupported characters");
  return normalized;
}

export function canonicalVariantCombination(productId: string, attributes: readonly { attributeId: string; valueKey: string }[]): string {
  if (attributes.length > 20) throw new Error("A variant may contain at most 20 attribute values");
  const sorted = attributes.map(({ attributeId, valueKey }) => ({ attributeId: attributeId.normalize("NFKC").trim(), valueKey: valueKey.normalize("NFKC").trim().toLocaleLowerCase("en-US") })).sort((a, b) => a.attributeId.localeCompare(b.attributeId));
  if (sorted.some((item) => !item.attributeId || !item.valueKey) || new Set(sorted.map((item) => item.attributeId)).size !== sorted.length) {
    throw new Error("Variant attributes must have unique IDs and non-empty values");
  }
  return JSON.stringify({ productId: productId.normalize("NFKC").trim(), attributes: sorted });
}

export function uniqueKeyDocumentId(namespace: UniqueKeyNamespace, normalizedKey: string): string {
  return createHash("sha256").update(`${namespace}\0${normalizedKey}`, "utf8").digest("hex");
}

export function inventoryDocumentId(warehouseId: string, variantId: string): string {
  return createHash("sha256").update(`${warehouseId.length}:${warehouseId}\0${variantId.length}:${variantId}`, "utf8").digest("hex");
}
