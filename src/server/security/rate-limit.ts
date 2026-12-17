import "server-only";
import { createHmac } from "node:crypto";
import { FieldValue, Timestamp } from "firebase-admin/firestore";
import { getServerEnv } from "@/config/env";
import { AppError } from "@/lib/api/errors";
import { getDatabase } from "@/server/db/firestore";

export interface RatePolicy { limit: number; windowSeconds: number; }
export interface RateLimitResult { allowed: boolean; retryAfterSeconds: number; remaining: number; }

function digestBucket(scope: string, identity: string): string {
  const env = getServerEnv();
  const key = env.SESSION_COOKIE_SECRET ?? `${env.FIREBASE_PROJECT_ID ?? "demo-bemotion"}:local-rate-limit`;
  return createHmac("sha256", key).update(`${scope}\0${identity.normalize("NFKC").trim().toLowerCase()}`).digest("hex");
}

export async function consumeRateLimit(scope: string, identity: string, policy: RatePolicy, now = Date.now()): Promise<RateLimitResult> {
  if (!/^[a-z0-9._-]{1,80}$/i.test(scope) || !identity || identity.length > 300 || !Number.isSafeInteger(policy.limit) || policy.limit < 1 || !Number.isSafeInteger(policy.windowSeconds) || policy.windowSeconds < 1 || policy.windowSeconds > 86_400) {
    throw new Error("Invalid rate-limit policy");
  }
  const windowMs = policy.windowSeconds * 1000;
  const windowStartMs = Math.floor(now / windowMs) * windowMs;
  const retryAfterSeconds = Math.max(1, Math.ceil((windowStartMs + windowMs - now) / 1000));
  const database = getDatabase();
  const reference = database.collection("rateLimits").doc(digestBucket(scope, identity));
  return database.runTransaction(async (transaction) => {
    const snapshot = await transaction.get(reference);
    const current = snapshot.data();
    const currentStart = current?.windowStart instanceof Timestamp ? current.windowStart.toMillis() : -1;
    const count = currentStart === windowStartMs && typeof current?.hitCount === "number" ? current.hitCount : 0;
    if (count >= policy.limit) return { allowed: false, retryAfterSeconds, remaining: 0 };
    transaction.set(reference, {
      schemaVersion: 1,
      bucketDigest: reference.id,
      windowStart: Timestamp.fromMillis(windowStartMs),
      windowSeconds: policy.windowSeconds,
      hitCount: count + 1,
      expiresAt: Timestamp.fromMillis(windowStartMs + windowMs + 86_400_000),
      updatedAt: FieldValue.serverTimestamp(),
    });
    return { allowed: true, retryAfterSeconds, remaining: policy.limit - count - 1 };
  });
}

export function requireRateLimit(result: RateLimitResult): void {
  if (!result.allowed) {
    throw Object.assign(new AppError("RATE_LIMITED", "Too many attempts. Try again later.", 429), { retryAfterSeconds: result.retryAfterSeconds });
  }
}
