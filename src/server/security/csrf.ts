import "server-only";
import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import type { NextRequest } from "next/server";
import { getServerEnv } from "@/config/env";
import { AppError } from "@/lib/api/errors";

const TOKEN_COOKIE = "bemotion-csrf";
const PREAUTH_COOKIE_PROD = "__Host-bemotion-preauth";
const PREAUTH_COOKIE_DEV = "bemotion-preauth";
const TOKEN_HEADER = "x-csrf-token";
const TOKEN_TTL_SECONDS = 600;
let ephemeralSecret: Buffer | undefined;

function secret(): Buffer {
  const configured = getServerEnv().SESSION_COOKIE_SECRET;
  if (configured) return Buffer.from(configured, "utf8");
  if (getServerEnv().NODE_ENV === "production") throw new Error("CSRF signing secret is not configured");
  ephemeralSecret ??= randomBytes(32);
  return ephemeralSecret;
}

function mac(payload: string): string { return createHmac("sha256", secret()).update(payload).digest("base64url"); }
function constantEqual(a: string, b: string): boolean {
  const left = Buffer.from(a); const right = Buffer.from(b);
  return left.length === right.length && timingSafeEqual(left, right);
}

export function csrfCookieNames(production = getServerEnv().NODE_ENV === "production") {
  return { token: TOKEN_COOKIE, preauth: production ? PREAUTH_COOKIE_PROD : PREAUTH_COOKIE_DEV };
}

function tokenFor(binding: string): string {
  const nonce = randomBytes(24).toString("base64url");
  return `${nonce}.${mac(`${binding}.${nonce}`)}`;
}

function validToken(token: string, binding: string): boolean {
  const [nonce, signature, ...rest] = token.split(".");
  if (!nonce || !signature || rest.length || nonce.length > 100 || signature.length > 100) return false;
  return constantEqual(signature, mac(`${binding}.${nonce}`));
}

export function csrfCookieOptions(httpOnly: boolean, maxAge = TOKEN_TTL_SECONDS) {
  const production = getServerEnv().NODE_ENV === "production";
  return { httpOnly, secure: production, sameSite: "lax" as const, path: "/", maxAge };
}

export function issuePreAuthBinding(): { binding: string; cookieValue: string } {
  const cookieValue = randomBytes(32).toString("base64url");
  return { binding: `pre:${cookieValue}`, cookieValue };
}

export function issueCsrfToken(binding: string): string { return tokenFor(binding); }

export function issuePreAuthToken(): { token: string; cookieValue: string } {
  const { binding, cookieValue } = issuePreAuthBinding();
  return { token: tokenFor(binding), cookieValue };
}

export function trustedOrigin(request: NextRequest): void {
  const env = getServerEnv();
  const origin = request.headers.get("origin");
  if (!origin || origin !== new URL(env.APP_URL).origin) throw new AppError("CSRF_REJECTED", "Request origin is not allowed", 403);
}

// Storefront mutations: verify same-origin only. CSRF cookie/token not required
// because (1) custom headers like Content-Type prevent simple cross-origin POSTs
// and (2) rate limiting + origin check is sufficient for public unauthenticated endpoints.
export function verifyStorefrontOrigin(request: NextRequest): void {
  trustedOrigin(request);
}

export function verifyCsrf(request: NextRequest, binding: string): void {
  trustedOrigin(request);
  const cookie = request.cookies.get(TOKEN_COOKIE)?.value;
  const header = request.headers.get(TOKEN_HEADER);
  if (!cookie || !header || !constantEqual(cookie, header) || !validToken(header, binding)) {
    throw new AppError("CSRF_REJECTED", "A valid CSRF token is required", 403);
  }
}

export const csrfTokenTtlSeconds = TOKEN_TTL_SECONDS;
