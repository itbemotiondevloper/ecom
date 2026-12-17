import { NextRequest } from "next/server";
import { validateJson } from "@/lib/api/validate";
import { apiResponse } from "@/server/security/api-handler";
import { requireSessionCsrf } from "@/server/security/request-guards";
import { consumeRateLimit, requireRateLimit } from "@/server/security/rate-limit";
import { requirePermission } from "@/server/services/admin-auth";
import { createZone, listZones, zoneListQuerySchema } from "@/server/services/shipping";
import { shippingZoneWriteSchema } from "@/server/db/schemas/shipping";

export const runtime = "nodejs";

export function GET(request: NextRequest) {
  return apiResponse(request, async () => {
    await requirePermission(request, "shipping.manage");
    const query = zoneListQuerySchema.parse(Object.fromEntries(request.nextUrl.searchParams.entries()));
    return { data: await listZones(query) };
  });
}

export function POST(request: NextRequest) {
  return apiResponse(request, async (requestId) => {
    requireSessionCsrf(request);
    const actor = await requirePermission(request, "shipping.manage");
    requireRateLimit(await consumeRateLimit("admin.shipping_zone.create", actor.uid, { limit: 40, windowSeconds: 3600 }));
    const body = await validateJson(request, shippingZoneWriteSchema);
    return { data: await createZone(actor, body, requestId), status: 201 };
  });
}
