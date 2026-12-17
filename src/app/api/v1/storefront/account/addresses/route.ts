import { FieldValue } from "firebase-admin/firestore";
import { NextRequest } from "next/server";
import { z } from "zod";
import { AppError } from "@/lib/api/errors";
import { validateJson } from "@/lib/api/validate";
import { getDatabase } from "@/server/db/firestore";
import { apiResponse } from "@/server/security/api-handler";
import { verifyStorefrontOrigin } from "@/server/security/csrf";
import { requireAuthenticatedCustomer } from "@/server/services/customer-auth";

export const runtime = "nodejs";

const addressInputSchema = z.object({
  label: z.string().trim().min(1).max(60).default("Home"),
  fullName: z.string().trim().min(1).max(180),
  phone: z.string().trim().min(5).max(40),
  line1: z.string().trim().min(1).max(240),
  line2: z.string().trim().max(240).default(""),
  city: z.string().trim().min(1).max(120),
  state: z.string().trim().min(1).max(120),
  postalCode: z.string().trim().min(3).max(24),
  country: z.string().trim().min(2).max(80).default("India"),
  isDefaultShipping: z.boolean().default(false),
  isDefaultBilling: z.boolean().default(false),
}).strict();

export function GET(request: NextRequest) {
  return apiResponse(request, async () => {
    const customer = await requireAuthenticatedCustomer(request);
    const snap = await getDatabase().collection("customers").doc(customer.id).collection("addresses").limit(30).get();
    return { data: { addresses: snap.docs.map((d) => ({ id: d.id, ...d.data() })) } };
  });
}

export function POST(request: NextRequest) {
  return apiResponse(request, async () => {
    verifyStorefrontOrigin(request);
    const customer = await requireAuthenticatedCustomer(request);
    const body = await validateJson(request, addressInputSchema);
    const col = getDatabase().collection("customers").doc(customer.id).collection("addresses");
    const ref = col.doc();
    await ref.set({
      ...body,
      createdAt: FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp(),
    });
    return { data: { id: ref.id, ...body }, status: 201 };
  });
}

export function DELETE(request: NextRequest) {
  return apiResponse(request, async () => {
    verifyStorefrontOrigin(request);
    const customer = await requireAuthenticatedCustomer(request);
    const id = request.nextUrl.searchParams.get("id") ?? "";
    if (!id) throw new AppError("VALIDATION_ERROR", "Address id is required", 422);
    const ref = getDatabase().collection("customers").doc(customer.id).collection("addresses").doc(id);
    await ref.delete();
    return { data: { deleted: true } };
  });
}
