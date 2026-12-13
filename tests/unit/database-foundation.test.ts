import { describe, expect, it } from "vitest";
import { assertEmulatorOnly, emulatorProjectId } from "@/lib/firebase/emulator-safety";
import { canonicalVariantCombination, inventoryDocumentId, normalizeUniqueKey, uniqueKeyDocumentId } from "@/server/db/unique-key-codec";
import { addMinorUnits, percentageOfMinorUnits, moneySchema } from "@/server/db/schemas/money";
import { inventoryAvailableQuantity, inventoryWriteSchema } from "@/server/db/schemas/inventory";
import { serializeForApi } from "@/server/db/serialization";
import { Timestamp } from "firebase-admin/firestore";
import { paginationSchema } from "@/lib/api/pagination";
import { deriveVariantPriceRange } from "@/server/db/schemas/catalog";

describe("Firestore database conventions", () => {
  it("uses integer minor units and rejects unsafe or fractional money", () => {
    expect(moneySchema.parse({ amountMinor: 149900, currency: "INR" })).toEqual({ amountMinor: 149900, currency: "INR" });
    expect(moneySchema.safeParse({ amountMinor: 1499.5, currency: "INR" }).success).toBe(false);
    expect(moneySchema.safeParse({ amountMinor: Number.MAX_SAFE_INTEGER + 1, currency: "INR" }).success).toBe(false);
  });

  it("uses integer half-up rounding and safe addition", () => {
    expect(percentageOfMinorUnits(101, 5000)).toBe(51);
    expect(addMinorUnits(149900, 100)).toBe(150000);
    expect(() => addMinorUnits(Number.MAX_SAFE_INTEGER, 1)).toThrow(RangeError);
  });

  it("serializes Firestore timestamps to explicit UTC API strings", () => {
    expect(serializeForApi({ createdAt: Timestamp.fromDate(new Date("2026-12-13T00:00:00.000Z")) })).toEqual({ createdAt: "2026-12-13T00:00:00.000Z" });
  });

  it("validates the inventory availability invariant", () => {
    expect(inventoryAvailableQuantity(12, 5)).toBe(7);
    expect(() => inventoryAvailableQuantity(4, 5)).toThrow(RangeError);
    expect(inventoryWriteSchema.safeParse({ warehouseId: "wh1", variantId: "v1", onHandQuantity: 4, reservedQuantity: 5 }).success).toBe(false);
  });

  it("normalizes unique keys consistently and separates namespaces", () => {
    expect(normalizeUniqueKey("product-slug", "  New   Shirt ")).toBe("new-shirt");
    expect(normalizeUniqueKey("product-sku", " sku 01 ")).toBe("SKU-01");
    expect(uniqueKeyDocumentId("product-sku", "A-1")).not.toBe(uniqueKeyDocumentId("coupon-code", "A-1"));
    expect(canonicalVariantCombination("p1", [{ attributeId: "size", valueKey: "M" }, { attributeId: "color", valueKey: "Blue" }])).toBe(canonicalVariantCombination("p1", [{ attributeId: "color", valueKey: "blue" }, { attributeId: "size", valueKey: "m" }]));
    expect(inventoryDocumentId("wh1", "v1")).toBe(inventoryDocumentId("wh1", "v1"));
    expect(inventoryDocumentId("wh1", "v1")).not.toBe(inventoryDocumentId("wh2", "v1"));
  });

  it("derives product display price from active variants only", () => {
    expect(deriveVariantPriceRange([
      { status: "active", sellingPriceMinor: 1200, currency: "INR" },
      { status: "active", sellingPriceMinor: 900, currency: "INR" },
      { status: "inactive", sellingPriceMinor: 100, currency: "INR" },
    ])).toEqual({ minimumSellingPriceMinor: 900, maximumSellingPriceMinor: 1200, currency: "INR" });
    expect(deriveVariantPriceRange([{ status: "inactive", sellingPriceMinor: 1200, currency: "INR" }])).toBeNull();
  });

  it("refuses emulator operations outside loopback demo configuration", () => {
    expect(() => assertEmulatorOnly({ projectId: emulatorProjectId, firestoreHost: "127.0.0.1:8080", environment: { NODE_ENV: "test" } })).not.toThrow();
    expect(() => assertEmulatorOnly({ projectId: "production-shop", firestoreHost: "127.0.0.1:8080", environment: { NODE_ENV: "test" } })).toThrow();
    expect(() => assertEmulatorOnly({ projectId: emulatorProjectId, firestoreHost: "example.com:443", environment: { NODE_ENV: "test" } })).toThrow();
    expect(() => assertEmulatorOnly({ projectId: emulatorProjectId, firestoreHost: "127.0.0.1:8080", environment: { NODE_ENV: "test", FIREBASE_PROJECT_ID: "production-shop" } })).toThrow();
  });

  it("keeps API pagination bounded", () => {
    expect(paginationSchema.safeParse({ limit: 101 }).success).toBe(false);
  });
});
