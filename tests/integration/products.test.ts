import { afterEach, describe, expect, it } from "vitest";
import { randomUUID } from "node:crypto";
import { getDatabase } from "@/server/db/firestore";
import { productWriteSchema, productVariantWriteSchema } from "@/server/db/schemas/catalog";
import { normalizeUniqueKey, uniqueKeyDocumentId } from "@/server/db/unique-key-codec";
import { archiveProduct, createProduct, getProduct, listProducts, updateProduct } from "@/server/services/products";
import type { CurrentAdmin } from "@/server/services/admin-auth";

const actor: CurrentAdmin = { uid: "product-test-admin", email: "product-test@example.test", displayName: "Product Test", status: "active", roleIds: ["super-admin"], securityVersion: 1, permissions: new Set(["products.create", "products.view", "products.update", "products.archive"]), isSuperAdmin: true, sessionDigest: "product-test" };
const created: { id: string; slug: string; sku: string }[] = [];
afterEach(async () => {
  const db = getDatabase();
  for (const item of created.splice(0)) {
    const ref = db.collection("products").doc(item.id);
    const variants = await ref.collection("variants").get();
    const batch = db.batch();
    variants.docs.forEach((doc) => batch.delete(doc.ref));
    batch.delete(ref);
    for (const [namespace, value] of [["product-slug", item.slug], ["product-sku", item.sku]] as const) batch.delete(db.collection("uniqueKeys").doc(uniqueKeyDocumentId(namespace, normalizeUniqueKey(namespace, value))));
    await batch.commit();
  }
});

function input(slug: string, sku: string) {
  return {
    product: productWriteSchema.parse({ name: "Emulator product", slug, categoryIds: [], publicationStatus: "draft" }),
    variant: productVariantWriteSchema.parse({ sku, mrpMinor: 1200, sellingPriceMinor: 1000, currency: "INR" }),
  };
}

describe("products", () => {
  it("creates a default variant, lists, edits and archives a real product", async () => {
    const slug = `product-${randomUUID()}`;
    const sku = `SKU-${randomUUID().slice(0, 12)}`;
    const createdProduct = await createProduct(actor, input(slug, sku), randomUUID());
    created.push({ id: createdProduct.id, slug, sku });
    const saved = await getProduct(createdProduct.id);
    expect(saved.defaultVariant?.sku).toBe(sku);
    expect(saved.defaultVariant?.sellingPriceMinor).toBe(1000);
    expect((await listProducts({ limit: 100 })).items.some((item) => item.id === createdProduct.id)).toBe(true);
    const updated = await updateProduct(actor, createdProduct.id, { name: "Updated emulator product", featured: true }, randomUUID());
    expect(updated.name).toBe("Updated emulator product");
    expect(updated.featured).toBe(true);
    await archiveProduct(actor, createdProduct.id, randomUUID());
    expect((await getProduct(createdProduct.id)).publicationStatus).toBe("archived");
    await expect(updateProduct(actor, createdProduct.id, { name: "Blocked" }, randomUUID())).rejects.toMatchObject({ status: 409 });
  });

  it("rejects a duplicate slug or SKU transactionally", async () => {
    const slug = `product-${randomUUID()}`;
    const sku = `SKU-${randomUUID().slice(0, 12)}`;
    const first = await createProduct(actor, input(slug, sku), randomUUID());
    created.push({ id: first.id, slug, sku });
    await expect(createProduct(actor, input(slug, `SKU-${randomUUID().slice(0, 12)}`), randomUUID())).rejects.toThrow();
    await expect(createProduct(actor, input(`product-${randomUUID()}`, sku), randomUUID())).rejects.toThrow();
  });
});
