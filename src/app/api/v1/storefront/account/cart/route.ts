import { FieldValue } from "firebase-admin/firestore";
import { NextRequest } from "next/server";
import { z } from "zod";
import { validateJson } from "@/lib/api/validate";
import { getDatabase } from "@/server/db/firestore";
import { apiResponse } from "@/server/security/api-handler";
import { verifyStorefrontOrigin } from "@/server/security/csrf";
import { requireAuthenticatedCustomer } from "@/server/services/customer-auth";

export const runtime = "nodejs";

const cartItemSchema = z.object({
  productId: z.string().min(1).max(150),
  variantId: z.string().min(1).max(150),
  slug: z.string().min(1).max(200),
  name: z.string().min(1).max(240),
  sku: z.string().min(1).max(100),
  variantLabel: z.string().max(240).default(""),
  unitPriceMinor: z.number().int().min(0).max(1_000_000_000),
  currency: z.string().min(3).max(8).default("INR"),
  imageUrl: z.string().max(1000).optional(),
  quantity: z.number().int().min(1).max(100),
}).strict();

const putCartSchema = z.object({ items: z.array(cartItemSchema).max(50) }).strict();

export function GET(request: NextRequest) {
  return apiResponse(request, async () => {
    const customer = await requireAuthenticatedCustomer(request);
    const snap = await getDatabase().collection("customers").doc(customer.id).get();
    const items = Array.isArray(snap.data()?.cartItems) ? snap.data()?.cartItems : [];
    return { data: { items } };
  });
}

export function PUT(request: NextRequest) {
  return apiResponse(request, async () => {
    verifyStorefrontOrigin(request);
    const customer = await requireAuthenticatedCustomer(request);
    const { items } = await validateJson(request, putCartSchema);
    await getDatabase().collection("customers").doc(customer.id).update({
      cartItems: items,
      updatedAt: FieldValue.serverTimestamp(),
    });
    return { data: { items } };
  });
}
