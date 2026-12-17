import { NextRequest } from "next/server";
import { z } from "zod";
import { validateJson } from "@/lib/api/validate";
import { apiResponse } from "@/server/security/api-handler";
import { requireSessionCsrf } from "@/server/security/request-guards";
import { consumeRateLimit, requireRateLimit } from "@/server/security/rate-limit";
import { requirePermission } from "@/server/services/admin-auth";
import { couponWriteSchema, createCoupon, listCoupons } from "@/server/services/coupons";

export const runtime = "nodejs";
const listSchema = z.object({ limit: z.coerce.number().int().min(1).max(100).default(25), cursor: z.string().max(1200).optional(), status: z.string().optional() }).strict();

export function GET(request: NextRequest) {
  return apiResponse(request, async () => {
    await requirePermission(request, "coupons.manage");
    const query = listSchema.parse(Object.fromEntries(request.nextUrl.searchParams.entries()));
    return { data: await listCoupons(query) };
  });
}

export function POST(request: NextRequest) {
  return apiResponse(request, async (requestId) => {
    requireSessionCsrf(request);
    const actor = await requirePermission(request, "coupons.manage");
    requireRateLimit(await consumeRateLimit("admin.coupon.create", actor.uid, { limit: 20, windowSeconds: 3600 }));
    const body = await validateJson(request, couponWriteSchema);
    return { data: await createCoupon(actor, body, requestId), status: 201 };
  });
}
