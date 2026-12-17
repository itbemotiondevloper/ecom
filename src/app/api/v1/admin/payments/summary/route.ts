import { NextRequest } from "next/server";
import { apiResponse } from "@/server/security/api-handler";
import { requirePermission } from "@/server/services/admin-auth";
import { getPaymentSummary, paymentGatewayStatus } from "@/server/services/payments";

export const runtime = "nodejs";

export function GET(request: NextRequest) {
  return apiResponse(request, async () => {
    await requirePermission(request, "payments.view");
    return { data: { summary: await getPaymentSummary(), gateway: paymentGatewayStatus() } };
  });
}
