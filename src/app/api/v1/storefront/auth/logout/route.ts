import { NextRequest, NextResponse } from "next/server";
import { getServerEnv } from "@/config/env";
import { apiResponse } from "@/server/security/api-handler";
import { verifyStorefrontOrigin } from "@/server/security/csrf";
import { customerSessionCookieName, logoutCustomer } from "@/server/services/customer-auth";

export const runtime = "nodejs";

export function POST(request: NextRequest) {
  return apiResponse(request, async (requestId) => {
    verifyStorefrontOrigin(request);
    await logoutCustomer(request);
    const response = NextResponse.json(
      { success: true, data: { signedOut: true }, requestId },
      { headers: { "Cache-Control": "no-store", "X-Request-ID": requestId } },
    );
    response.cookies.set(customerSessionCookieName(), "", {
      httpOnly: true,
      secure: getServerEnv().NODE_ENV === "production",
      sameSite: "lax",
      path: "/",
      expires: new Date(0),
    });
    return response;
  });
}
