import { NextRequest } from "next/server";
import { validateJson } from "@/lib/api/validate";
import { apiResponse } from "@/server/security/api-handler";
import { requireSessionCsrf } from "@/server/security/request-guards";
import { consumeRateLimit, requireRateLimit } from "@/server/security/rate-limit";
import { requirePermission } from "@/server/services/admin-auth";
import { createRate, listRates, rateListQuerySchema } from "@/server/services/shipping";
import { shippingRateWriteSchema } from "@/server/db/schemas/shipping";

export const runtime = "nodejs";

export function GET(request: NextRequest) {
  return apiResponse(request, async () => {
    await requirePermission(request, "shipping.manage");
    const query = rateListQuerySchema.parse(Object.fromEntries(request.nextUrl.searchParams.entries()));
    return { data: await listRates(query) };
  });
}

export function POST(request: NextRequest) {
  return apiResponse(request, async (requestId) => {
    requireSessionCsrf(request);
    const actor = await requirePermission(request, "shipping.manage");
    requireRateLimit(await consumeRateLimit("admin.shipping_rate.create", actor.uid, { limit: 60, windowSeconds: 3600 }));
    const body = await validateJson(request, shippingRateWriteSchema);
    return { data: await createRate(actor, body, requestId), status: 201 };
  });
}
