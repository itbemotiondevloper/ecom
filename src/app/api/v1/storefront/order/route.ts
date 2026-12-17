import { NextRequest } from "next/server";
import { validateJson } from "@/lib/api/validate";
import { apiResponse } from "@/server/security/api-handler";
import { verifyStorefrontOrigin } from "@/server/security/csrf";
import { consumeRateLimit, requireRateLimit } from "@/server/security/rate-limit";
import { getCurrentCustomer } from "@/server/services/customer-auth";
import { placeStorefrontCodOrder, storefrontCheckoutSchema } from "@/server/services/storefront-checkout";

export const runtime = "nodejs";

export function POST(request: NextRequest) {
  return apiResponse(request, async (requestId) => {
    verifyStorefrontOrigin(request);
    const ip = (request.headers.get("x-forwarded-for") ?? "").split(",")[0]?.trim() || "anonymous";
    requireRateLimit(await consumeRateLimit("storefront.order", ip, { limit: 20, windowSeconds: 3600 }));
    const customer = await getCurrentCustomer(request);
    const body = await validateJson(request, storefrontCheckoutSchema);
    return { data: await placeStorefrontCodOrder(body, requestId, customer?.id ?? null), status: 201 };
  });
}
