import { NextRequest } from "next/server";
import { routeIdSchema } from "@/lib/validation/admin-api";
import { validateJson } from "@/lib/api/validate";
import { apiResponse } from "@/server/security/api-handler";
import { requireSessionCsrf } from "@/server/security/request-guards";
import { consumeRateLimit, requireRateLimit } from "@/server/security/rate-limit";
import { requirePermission } from "@/server/services/admin-auth";
import { updateBulkOrder } from "@/server/services/bulk-orders";
import { bulkOrderUpdateSchema } from "@/server/db/schemas/bulk-orders";

export const runtime = "nodejs";
type Context = { params: Promise<{ id: string }> };

export function PATCH(request: NextRequest, context: Context) {
  return apiResponse(request, async (requestId) => {
    requireSessionCsrf(request);
    const actor = await requirePermission(request, "bulk_orders.manage");
    requireRateLimit(await consumeRateLimit("admin.bulk_order.update", actor.uid, { limit: 60, windowSeconds: 3600 }));
    const id = routeIdSchema.parse((await context.params).id);
    const body = await validateJson(request, bulkOrderUpdateSchema);
    return { data: await updateBulkOrder(actor, id, body, requestId) };
  });
}
