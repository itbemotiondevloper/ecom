import { NextRequest } from "next/server";
import { apiResponse } from "@/server/security/api-handler";
import { getCurrentCustomer } from "@/server/services/customer-auth";

export const runtime = "nodejs";

export function GET(request: NextRequest) {
  return apiResponse(request, async () => {
    const customer = await getCurrentCustomer(request);
    return { data: { customer } };
  });
}
