import { NextRequest } from "next/server";
import { routeIdSchema } from "@/lib/validation/admin-api";
import { validateJson } from "@/lib/api/validate";
import { apiResponse } from "@/server/security/api-handler";
import { requireSessionCsrf } from "@/server/security/request-guards";
import { consumeRateLimit, requireRateLimit } from "@/server/security/rate-limit";
import { requirePermission } from "@/server/services/admin-auth";
import { archiveWarehouse, updateWarehouse } from "@/server/services/inventory";
import { warehouseUpdateSchema } from "@/server/db/schemas/inventory";

export const runtime = "nodejs";
type Context = { params: Promise<{ id: string }> };

export function PATCH(request: NextRequest, context: Context) {
  return apiResponse(request, async (requestId) => {
    requireSessionCsrf(request);
    const actor = await requirePermission(request, "warehouses.manage");
    requireRateLimit(await consumeRateLimit("admin.warehouse.update", actor.uid, { limit: 60, windowSeconds: 3600 }));
    const id = routeIdSchema.parse((await context.params).id);
    const body = await validateJson(request, warehouseUpdateSchema);
    return { data: await updateWarehouse(actor, id, body, requestId) };
  });
}

export function DELETE(request: NextRequest, context: Context) {
  return apiResponse(request, async (requestId) => {
    requireSessionCsrf(request);
    const actor = await requirePermission(request, "warehouses.manage");
    requireRateLimit(await consumeRateLimit("admin.warehouse.archive", actor.uid, { limit: 20, windowSeconds: 3600 }));
    const id = routeIdSchema.parse((await context.params).id);
    return { data: await archiveWarehouse(actor, id, requestId) };
  });
}
