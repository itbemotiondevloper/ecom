import { NextRequest, NextResponse } from "next/server";
import { getRequestId } from "@/lib/api/request-id";
import { success } from "@/lib/api/response";
import { issuePreAuthToken, issueCsrfToken, csrfCookieNames, csrfCookieOptions, csrfTokenTtlSeconds } from "@/server/security/csrf";
import { sessionCookieName, hashSession } from "@/server/services/admin-auth";

export const runtime = "nodejs";

export function GET(request: NextRequest) {
  const requestId = getRequestId(request);
  const names = csrfCookieNames();
  const session = request.cookies.get(sessionCookieName())?.value;

  let token: string;
  let cookieValue: string | null = null;

  if (session) {
    // Admin session: bind token to session hash
    token = issueCsrfToken(`session:${hashSession(session)}`);
  } else {
    // Storefront / pre-auth: always issue a fresh binding so the token
    // returned in the body always matches the cookie set in this response.
    const issued = issuePreAuthToken();
    token = issued.token;
    cookieValue = issued.cookieValue;
  }

  const response = success({ csrfToken: token, expiresInSeconds: csrfTokenTtlSeconds }, requestId);
  response.cookies.set(names.token, token, csrfCookieOptions(false));
  if (cookieValue) {
    response.cookies.set(names.preauth, cookieValue, csrfCookieOptions(true));
    // Expose the pre-auth value in a response header so storefront JS can echo
    // it back as X-Preauth-Token on the next request, bypassing cookie-commit
    // timing issues in the browser.
    response.headers.set("X-Preauth-Token", cookieValue);
    response.headers.append("Access-Control-Expose-Headers", "X-Preauth-Token");
  }
  response.headers.set("X-Request-ID", requestId);
  return response;
}
