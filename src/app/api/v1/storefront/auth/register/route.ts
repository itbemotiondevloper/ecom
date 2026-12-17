import { NextRequest, NextResponse } from "next/server";
import { getServerEnv } from "@/config/env";
import { validateJson } from "@/lib/api/validate";
import { apiResponse } from "@/server/security/api-handler";
import { verifyStorefrontOrigin } from "@/server/security/csrf";
import { consumeRateLimit, requireRateLimit } from "@/server/security/rate-limit";
import { customerSessionCookieName, registerCustomer, customerRegisterSchema } from "@/server/services/customer-auth";

export const runtime = "nodejs";

export function POST(request: NextRequest) {
  return apiResponse(request, async (requestId) => {
    verifyStorefrontOrigin(request);
    const ip = (request.headers.get("x-forwarded-for") ?? "").split(",")[0]?.trim() || "anonymous";
    requireRateLimit(await consumeRateLimit("storefront.auth.register", ip, { limit: 10, windowSeconds: 3600 }));
    const body = await validateJson(request, customerRegisterSchema);
    const result = await registerCustomer(body);
    const response = NextResponse.json(
      { success: true, data: { customer: result.customer }, requestId },
      { status: 201, headers: { "Cache-Control": "no-store", "X-Request-ID": requestId } },
    );
    response.cookies.set(customerSessionCookieName(), result.cookie, {
      httpOnly: true,
      secure: getServerEnv().NODE_ENV === "production",
      sameSite: "lax",
      path: "/",
      expires: result.expiresAt,
    });
    return response;
  });
}
