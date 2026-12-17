import { NextRequest } from "next/server";
import { routeIdSchema } from "@/lib/validation/admin-api";
import { validateJson } from "@/lib/api/validate";
import { apiResponse } from "@/server/security/api-handler";
import { requireSessionCsrf } from "@/server/security/request-guards";
import { requirePermission } from "@/server/services/admin-auth";
import { couponWriteSchema, getCoupon, updateCoupon } from "@/server/services/coupons";

export const runtime = "nodejs";
type Ctx = { params: Promise<{ id: string }> };

export function GET(request: NextRequest, context: Ctx) {
  return apiResponse(request, async () => {
    await requirePermission(request, "coupons.manage");
    return { data: await getCoupon(routeIdSchema.parse((await context.params).id)) };
  });
}

export function PATCH(request: NextRequest, context: Ctx) {
  return apiResponse(request, async (requestId) => {
    requireSessionCsrf(request);
    const actor = await requirePermission(request, "coupons.manage");
    const id = routeIdSchema.parse((await context.params).id);
    const body = await validateJson(request, couponWriteSchema);
    return { data: await updateCoupon(actor, id, body, requestId) };
  });
}
