import { NextRequest } from "next/server";
import type { Timestamp } from "firebase-admin/firestore";
import { AppError } from "@/lib/api/errors";
import { getDatabase } from "@/server/db/firestore";
import { apiResponse } from "@/server/security/api-handler";
import { requireAuthenticatedCustomer } from "@/server/services/customer-auth";

export const runtime = "nodejs";

export function GET(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  return apiResponse(request, async () => {
    const customer = await requireAuthenticatedCustomer(request);
    const { id } = await context.params;
    const snap = await getDatabase().collection("orders").doc(id).get();
    if (!snap.exists) throw new AppError("NOT_FOUND", "Order was not found.", 404);
    const d = snap.data() as Record<string, unknown>;
    if (d.customerId !== customer.id) {
      throw new AppError("FORBIDDEN", "You do not have access to this order.", 403);
    }
    const createdAt = d.createdAt as Timestamp | undefined;
    return {
      data: {
        order: {
          id: snap.id,
          orderNumber: String(d.orderNumber ?? ""),
          status: String(d.status ?? ""),
          paymentMethod: String(d.paymentMethod ?? "cod"),
          paymentStatus: String(d.paymentStatus ?? "cod_due"),
          fulfillmentStatus: String(d.fulfillmentStatus ?? "unfulfilled"),
          subtotalMinor: Number(d.subtotalMinor ?? 0),
          discountMinor: Number(d.discountMinor ?? 0),
          shippingMinor: Number(d.shippingMinor ?? 0),
          taxMinor: Number(d.taxMinor ?? 0),
          totalMinor: Number(d.totalMinor ?? 0),
          currency: String(d.currency ?? "INR"),
          items: Array.isArray(d.items) ? d.items : [],
          shippingAddress: d.shippingAddress ?? null,
          billingAddress: d.billingAddress ?? null,
          createdAt: createdAt?.toDate ? createdAt.toDate().toISOString() : new Date(0).toISOString(),
        },
      },
    };
  });
}
