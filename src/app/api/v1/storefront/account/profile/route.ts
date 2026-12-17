import { FieldValue } from "firebase-admin/firestore";
import { NextRequest } from "next/server";
import { z } from "zod";
import { validateJson } from "@/lib/api/validate";
import { getDatabase } from "@/server/db/firestore";
import { apiResponse } from "@/server/security/api-handler";
import { verifyStorefrontOrigin } from "@/server/security/csrf";
import { requireAuthenticatedCustomer } from "@/server/services/customer-auth";

export const runtime = "nodejs";

const updateProfileSchema = z.object({
  fullName: z.string().trim().min(2).max(160),
  phone: z.string().trim().max(40).default(""),
}).strict();

export function GET(request: NextRequest) {
  return apiResponse(request, async () => {
    const customer = await requireAuthenticatedCustomer(request);
    return { data: { profile: customer } };
  });
}

export function PATCH(request: NextRequest) {
  return apiResponse(request, async () => {
    verifyStorefrontOrigin(request);
    const customer = await requireAuthenticatedCustomer(request);
    const body = await validateJson(request, updateProfileSchema);
    await getDatabase().collection("customers").doc(customer.id).update({
      fullName: body.fullName,
      phone: body.phone,
      updatedAt: FieldValue.serverTimestamp(),
    });
    return { data: { profile: { ...customer, fullName: body.fullName, phone: body.phone } } };
  });
}
