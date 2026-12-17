import { describe, expect, it } from "vitest";
import { manualOrderCreateSchema } from "@/server/services/manual-orders";

const address = {
  fullName: "Asha Rao",
  line1: "12 MG Road",
  city: "Bengaluru",
  state: "Karnataka",
  postalCode: "560001",
  country: "India",
};

const validOrder = {
  idempotencyKey: "d9a2f3c4-5b6e-4a7f-8c90-1d2e3f4a5b6c",
  customerName: "Asha Rao",
  customerEmail: "asha@example.com",
  warehouseId: "main",
  paymentMethod: "cod",
  shippingAddress: address,
  items: [{ productId: "product1", variantId: "variant1", quantity: 2 }],
};

describe("manual order input", () => {
  it("accepts a complete server-authoritative request with defaults", () => {
    const parsed = manualOrderCreateSchema.parse(validOrder);
    expect(parsed.shippingMinor).toBe(0);
    expect(parsed.taxMinor).toBe(0);
    expect(parsed.discountMinor).toBe(0);
    expect(parsed.billingAddress).toBeUndefined();
    expect(parsed.customerEmail).toBe("asha@example.com");
  });

  it("rejects client-supplied prices because totals must be computed on the server", () => {
    const result = manualOrderCreateSchema.safeParse({
      ...validOrder,
      items: [{ ...validOrder.items[0], unitPriceMinor: 1 }],
    });
    expect(result.success).toBe(false);
  });

  it("rejects zero quantities and incomplete shipping addresses", () => {
    expect(manualOrderCreateSchema.safeParse({ ...validOrder, items: [{ ...validOrder.items[0], quantity: 0 }] }).success).toBe(false);
    expect(manualOrderCreateSchema.safeParse({ ...validOrder, shippingAddress: { ...address, city: "" } }).success).toBe(false);
  });

  it("requires a real idempotency key to prevent duplicate order creation", () => {
    expect(manualOrderCreateSchema.safeParse({ ...validOrder, idempotencyKey: "duplicate" }).success).toBe(false);
  });
});
