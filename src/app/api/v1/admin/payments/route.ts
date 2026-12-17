import { NextRequest } from "next/server";
import { apiResponse } from "@/server/security/api-handler";
import { requirePermission } from "@/server/services/admin-auth";
import { listPayments, paymentListQuerySchema } from "@/server/services/payments";

export const runtime = "nodejs";

export function GET(request: NextRequest) {
  return apiResponse(request, async () => {
    await requirePermission(request, "payments.view");
    const query = paymentListQuerySchema.parse(Object.fromEntries(request.nextUrl.searchParams.entries()));
    return { data: await listPayments(query), meta: { limit: query.limit } };
  });
}
