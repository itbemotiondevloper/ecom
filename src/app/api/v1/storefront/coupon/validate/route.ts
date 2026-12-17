import { NextRequest } from "next/server";
import { z } from "zod";
import { AppError } from "@/lib/api/errors";
import { validateJson } from "@/lib/api/validate";
import { apiResponse } from "@/server/security/api-handler";
import { csrfCookieNames, verifyCsrf } from "@/server/security/csrf";
import { consumeRateLimit, requireRateLimit } from "@/server/security/rate-limit";
import { validateCoupon } from "@/server/services/coupons";

export const runtime = "nodejs";
const schema = z.object({
  code: z.string().trim().min(1).max(40),
  totalMinor: z.number().int().min(0).max(1_000_000_000).optional(),
  subtotalMinor: z.number().int().min(0).max(1_000_000_000).optional(),
  items: z.array(z.object({
    productId: z.string().min(1).max(150),
    categoryIds: z.array(z.string().min(1).max(150)).max(30).default([]),
    lineTotalMinor: z.number().int().min(0).max(1_000_000_000),
  }).strict()).max(100).default([]),
  customerEmail: z.string().trim().email().max(254).optional(),
}).strict();

export function POST(request: NextRequest) {
  return apiResponse(request, async () => {
    const names = csrfCookieNames();
    const preAuth = request.cookies.get(names.preauth)?.value;
    if (!preAuth) throw new AppError("CSRF_REJECTED", "A valid CSRF context is required", 403);
    verifyCsrf(request, `pre:${preAuth}`);
    const ip = (request.headers.get("x-forwarded-for") ?? "").split(",")[0]?.trim() || "anonymous";
    requireRateLimit(await consumeRateLimit("storefront.coupon", ip, { limit: 10, windowSeconds: 300 }));
    const body = await validateJson(request, schema);
    const subtotalMinor = body.subtotalMinor ?? body.totalMinor ?? 0;
    const result = await validateCoupon(body.code, {
      subtotalMinor,
      items: body.items,
      customerEmail: body.customerEmail,
    });
    return { data: result };
  });
}