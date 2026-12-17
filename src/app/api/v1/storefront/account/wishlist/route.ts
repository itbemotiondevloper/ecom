import { FieldValue } from "firebase-admin/firestore";
import { NextRequest } from "next/server";
import { z } from "zod";
import { validateJson } from "@/lib/api/validate";
import { getDatabase } from "@/server/db/firestore";
import { apiResponse } from "@/server/security/api-handler";
import { verifyStorefrontOrigin } from "@/server/security/csrf";
import { requireAuthenticatedCustomer } from "@/server/services/customer-auth";

export const runtime = "nodejs";

const wishlistSchema = z.object({ productId: z.string().min(1).max(150) }).strict();

export function GET(request: NextRequest) {
  return apiResponse(request, async () => {
    const customer = await requireAuthenticatedCustomer(request);
    const snap = await getDatabase().collection("customers").doc(customer.id).get();
    const ids = Array.isArray(snap.data()?.wishlistProductIds) ? (snap.data()?.wishlistProductIds as string[]) : [];
    return { data: { productIds: ids } };
  });
}

export function POST(request: NextRequest) {
  return apiResponse(request, async () => {
    verifyStorefrontOrigin(request);
    const customer = await requireAuthenticatedCustomer(request);
    const { productId } = await validateJson(request, wishlistSchema);
    await getDatabase().collection("customers").doc(customer.id).update({
      wishlistProductIds: FieldValue.arrayUnion(productId),
      updatedAt: FieldValue.serverTimestamp(),
    });
    return { data: { added: true } };
  });
}

export function DELETE(request: NextRequest) {
  return apiResponse(request, async () => {
    verifyStorefrontOrigin(request);
    const customer = await requireAuthenticatedCustomer(request);
    const { productId } = await validateJson(request, wishlistSchema);
    await getDatabase().collection("customers").doc(customer.id).update({
      wishlistProductIds: FieldValue.arrayRemove(productId),
      updatedAt: FieldValue.serverTimestamp(),
    });
    return { data: { removed: true } };
  });
}
