import { NextRequest } from "next/server";
import { apiResponse } from "@/server/security/api-handler";
import { requirePermission } from "@/server/services/admin-auth";
import { listOrders, orderListQuerySchema } from "@/server/services/orders";

export const runtime = "nodejs";

export function GET(request: NextRequest) {
  return apiResponse(request, async () => {
    await requirePermission(request, "orders.view");
    const query = orderListQuerySchema.parse(Object.fromEntries(request.nextUrl.searchParams.entries()));
    return { data: await listOrders(query) };
  });
}
