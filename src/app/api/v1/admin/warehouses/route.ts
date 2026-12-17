import { NextRequest } from "next/server";
import { validateJson } from "@/lib/api/validate";
import { apiResponse } from "@/server/security/api-handler";
import { requireSessionCsrf } from "@/server/security/request-guards";
import { consumeRateLimit, requireRateLimit } from "@/server/security/rate-limit";
import { requirePermission } from "@/server/services/admin-auth";
import { createWarehouse, listWarehouses, warehouseListQuerySchema } from "@/server/services/inventory";
import { warehouseWriteSchema } from "@/server/db/schemas/inventory";

export const runtime = "nodejs";

export function GET(request: NextRequest) {
  return apiResponse(request, async () => {
    await requirePermission(request, "inventory.view");
    const query = warehouseListQuerySchema.parse(Object.fromEntries(request.nextUrl.searchParams.entries()));
    return { data: await listWarehouses(query), meta: { limit: query.limit } };
  });
}

export function POST(request: NextRequest) {
  return apiResponse(request, async (requestId) => {
    requireSessionCsrf(request);
    const actor = await requirePermission(request, "warehouses.manage");
    requireRateLimit(await consumeRateLimit("admin.warehouse.create", actor.uid, { limit: 20, windowSeconds: 3600 }));
    const body = await validateJson(request, warehouseWriteSchema);
    return { data: await createWarehouse(actor, body, requestId), status: 201 };
  });
}
