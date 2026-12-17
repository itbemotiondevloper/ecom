import { NextRequest } from "next/server";
import { AppError } from "@/lib/api/errors";
import { apiResponse } from "@/server/security/api-handler";
import { verifyStorefrontOrigin } from "@/server/security/csrf";
import { consumeRateLimit, requireRateLimit } from "@/server/security/rate-limit";

export const runtime = "nodejs";

export function POST(request: NextRequest) {
  return apiResponse(request, async () => {
    verifyStorefrontOrigin(request);
    const ip = (request.headers.get("x-forwarded-for") ?? "").split(",")[0]?.trim() || "anonymous";
    requireRateLimit(await consumeRateLimit("storefront.order", ip, { limit: 20, windowSeconds: 3600 }));
    // Safety gate: public checkout must not create orders from client-supplied prices/items.
    // A server-authoritative checkout (product/variant lookup, pricing, tax/shipping, coupon
    // eligibility, idempotency key, unique order number, and transactional stock reservation)
    // is required before enabling this endpoint.
    throw new AppError(
      "CONFIGURATION_REQUIRED",
      "Online checkout is temporarily unavailable while order integrity checks are being completed. Please contact the store to place your order.",
      503,
    );
  });
}