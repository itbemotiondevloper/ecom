import { NextRequest } from "next/server";
import { apiResponse } from "@/server/security/api-handler";
import { requirePermission } from "@/server/services/admin-auth";
import { listShipments, shipmentListQuerySchema } from "@/server/services/shipping";

export const runtime = "nodejs";

export function GET(request: NextRequest) {
  return apiResponse(request, async () => {
    await requirePermission(request, "shipping.manage");
    const query = shipmentListQuerySchema.parse(Object.fromEntries(request.nextUrl.searchParams.entries()));
    return { data: await listShipments(query) };
  });
}
