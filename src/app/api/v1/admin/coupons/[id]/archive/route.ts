import { NextRequest } from "next/server";
import { routeIdSchema } from "@/lib/validation/admin-api";
import { apiResponse } from "@/server/security/api-handler";
import { requireSessionCsrf } from "@/server/security/request-guards";
import { requirePermission } from "@/server/services/admin-auth";
import { archiveCoupon } from "@/server/services/coupons";

export const runtime = "nodejs";
type Ctx = { params: Promise<{ id: string }> };

export function POST(request: NextRequest, context: Ctx) {
  return apiResponse(request, async (requestId) => {
    requireSessionCsrf(request);
    const actor = await requirePermission(request, "coupons.manage");
    const id = routeIdSchema.parse((await context.params).id);
    await archiveCoupon(actor, id, requestId);
    return { data: { archived: true } };
  });
}
