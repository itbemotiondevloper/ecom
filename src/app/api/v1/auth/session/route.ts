import { z } from "zod";
import { NextRequest, NextResponse } from "next/server";
import { getServerEnv } from "@/config/env";
import { AppError } from "@/lib/api/errors";
import { validateJson } from "@/lib/api/validate";
import { apiResponse } from "@/server/security/api-handler";
import { csrfCookieNames, csrfCookieOptions, issueCsrfToken, verifyCsrf } from "@/server/security/csrf";
import { consumeRateLimit, requireRateLimit } from "@/server/security/rate-limit";
import { endAdminSession, establishAdminSession, hashSession, sessionCookieName } from "@/server/services/admin-auth";
import { recordAuthenticationFailure } from "@/server/services/auth-audit";

export const runtime = "nodejs";
const sessionBodySchema = z.object({ email: z.string().trim().min(3).max(254), password: z.string().min(1).max(256) }).strict();

export async function POST(request: NextRequest) {
  return apiResponse(request, async (requestId) => {
    const names = csrfCookieNames();
    const preAuth = request.cookies.get(names.preauth)?.value;
    if (!preAuth) throw new AppError("CSRF_REJECTED", "A valid CSRF context is required", 403);
    verifyCsrf(request, `pre:${preAuth}`);
    const body = await validateJson(request, sessionBodySchema);
    requireRateLimit(await consumeRateLimit("auth.session", body.email, { limit: 8, windowSeconds: 900 }));
    let established;
    try { established = await establishAdminSession(body.email, body.password, requestId); }
    catch (error) {
      await recordAuthenticationFailure(requestId, error instanceof AppError && error.code === "UNAUTHENTICATED" ? "session_error" : "invalid_credentials");
      throw error;
    }
    const cookieName = sessionCookieName();
    const csrfToken = issueCsrfToken(`session:${hashSession(established.cookie)}`);
    const response = NextResponse.json({ success: true, data: { admin: established.admin, csrfToken, expiresAt: established.expiresAt.toISOString() }, requestId }, { status: 201, headers: { "Cache-Control": "no-store", "X-Request-ID": requestId } });
    response.cookies.set(cookieName, established.cookie, { httpOnly: true, secure: getServerEnv().NODE_ENV === "production", sameSite: "lax", path: "/", expires: established.expiresAt });
    response.cookies.set(names.token, csrfToken, csrfCookieOptions(false));
    response.cookies.set(names.preauth, "", { ...csrfCookieOptions(true, 0), expires: new Date(0) });
    return response;
  });
}

export async function DELETE(request: NextRequest) {
  return apiResponse(request, async (requestId) => {
    const cookieValue = request.cookies.get(sessionCookieName())?.value;
    if (!cookieValue) throw new AppError("UNAUTHENTICATED", "Authentication is required", 401);
    verifyCsrf(request, `session:${hashSession(cookieValue)}`);
    await endAdminSession(request, requestId);
    const response = NextResponse.json({ success: true, data: { signedOut: true }, requestId }, { headers: { "Cache-Control": "no-store", "X-Request-ID": requestId } });
    const names = csrfCookieNames();
    response.cookies.set(sessionCookieName(), "", { httpOnly: true, secure: getServerEnv().NODE_ENV === "production", sameSite: "lax", path: "/", expires: new Date(0) });
    response.cookies.set(names.token, "", { ...csrfCookieOptions(false, 0), expires: new Date(0) });
    response.cookies.set(names.preauth, "", { ...csrfCookieOptions(true, 0), expires: new Date(0) });
    return response;
  });
}
