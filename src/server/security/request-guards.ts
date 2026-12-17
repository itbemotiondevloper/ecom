import "server-only";
import type { NextRequest } from "next/server";
import { AppError } from "@/lib/api/errors";
import { verifyCsrf } from "@/server/security/csrf";
import { hashSession, sessionCookieName } from "@/server/services/admin-auth";

export function requireSessionCsrf(request: NextRequest): string {
  const cookie = request.cookies.get(sessionCookieName())?.value;
  if (!cookie) throw new AppError("UNAUTHENTICATED", "Authentication is required", 401);
  verifyCsrf(request, `session:${hashSession(cookie)}`);
  return cookie;
}
