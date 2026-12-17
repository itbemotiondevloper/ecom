import { NextRequest } from "next/server";
import { apiResponse } from "@/server/security/api-handler";
import { requirePermission } from "@/server/services/admin-auth";
import { bulkOrderListQuerySchema, listBulkOrders } from "@/server/services/bulk-orders";

export const runtime = "nodejs";

export function GET(request: NextRequest) {
  return apiResponse(request, async () => {
    await requirePermission(request, "bulk_orders.manage");
    const query = bulkOrderListQuerySchema.parse(Object.fromEntries(request.nextUrl.searchParams.entries()));
    return { data: await listBulkOrders(query) };
  });
}
