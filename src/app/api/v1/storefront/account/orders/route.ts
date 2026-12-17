import { NextRequest } from "next/server";
import type { Timestamp } from "firebase-admin/firestore";
import { getDatabase } from "@/server/db/firestore";
import { apiResponse } from "@/server/security/api-handler";
import { requireAuthenticatedCustomer } from "@/server/services/customer-auth";

export const runtime = "nodejs";

export function GET(request: NextRequest) {
  return apiResponse(request, async () => {
    const customer = await requireAuthenticatedCustomer(request);
    const snap = await getDatabase()
      .collection("orders")
      .where("customerId", "==", customer.id)
      .limit(50)
      .get();

    const orders = snap.docs
      .map((doc) => {
        const d = doc.data() as Record<string, unknown>;
        const createdAt = d.createdAt as Timestamp | undefined;
        return {
          id: doc.id,
          orderNumber: String(d.orderNumber ?? ""),
          status: String(d.status ?? "confirmed"),
          paymentStatus: String(d.paymentStatus ?? "cod_due"),
          fulfillmentStatus: String(d.fulfillmentStatus ?? "unfulfilled"),
          totalMinor: Number(d.totalMinor ?? 0),
          currency: String(d.currency ?? "INR"),
          items: Array.isArray(d.items) ? d.items : [],
          createdAt: createdAt?.toDate ? createdAt.toDate().toISOString() : new Date(0).toISOString(),
        };
      })
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

    return { data: { orders } };
  });
}
