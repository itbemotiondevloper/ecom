import { NextRequest } from "next/server";
import { routeIdSchema } from "@/lib/validation/admin-api";
import { validateJson } from "@/lib/api/validate";
import { apiResponse } from "@/server/security/api-handler";
import { requireSessionCsrf } from "@/server/security/request-guards";
import { consumeRateLimit, requireRateLimit } from "@/server/security/rate-limit";
import { requirePermission } from "@/server/services/admin-auth";
import { archiveZone, updateZone } from "@/server/services/shipping";
import { shippingZoneUpdateSchema } from "@/server/db/schemas/shipping";

export const runtime = "nodejs";
type Context = { params: Promise<{ id: string }> };

export function PATCH(request: NextRequest, context: Context) {
  return apiResponse(request, async (requestId) => {
    requireSessionCsrf(request);
    const actor = await requirePermission(request, "shipping.manage");
    requireRateLimit(await consumeRateLimit("admin.shipping_zone.update", actor.uid, { limit: 60, windowSeconds: 3600 }));
    const id = routeIdSchema.parse((await context.params).id);
    const body = await validateJson(request, shippingZoneUpdateSchema);
    return { data: await updateZone(actor, id, body, requestId) };
  });
}

export function DELETE(request: NextRequest, context: Context) {
  return apiResponse(request, async (requestId) => {
    requireSessionCsrf(request);
    const actor = await requirePermission(request, "shipping.manage");
    requireRateLimit(await consumeRateLimit("admin.shipping_zone.archive", actor.uid, { limit: 30, windowSeconds: 3600 }));
    const id = routeIdSchema.parse((await context.params).id);
    return { data: await archiveZone(actor, id, requestId) };
  });
}
