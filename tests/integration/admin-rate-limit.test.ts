import { afterEach, describe, expect, it } from "vitest";
import { getDatabase } from "@/server/db/firestore";
import { consumeRateLimit } from "@/server/security/rate-limit";

const identity = `rate-test-${crypto.randomUUID()}@example.test`;

afterEach(async () => {
  const crypto = await import("node:crypto");
  const { createHmac } = crypto;
  const key = process.env.SESSION_COOKIE_SECRET ?? `${process.env.FIREBASE_PROJECT_ID ?? "demo-bemotion"}:local-rate-limit`;
  const id = createHmac("sha256", key).update(`admin.test.concurrent\0${identity.toLowerCase()}`).digest("hex");
  await getDatabase().collection("rateLimits").doc(id).delete().catch(() => undefined);
});

describe("persistent administrator rate limits", () => {
  it("atomically allows only the configured number of concurrent requests", async () => {
    const outcomes = await Promise.all(Array.from({ length: 8 }, () => consumeRateLimit("admin.test.concurrent", identity, { limit: 3, windowSeconds: 60 })));
    expect(outcomes.filter((item) => item.allowed)).toHaveLength(3);
    expect(outcomes.filter((item) => !item.allowed)).toHaveLength(5);
    expect(outcomes.filter((item) => !item.allowed).every((item) => item.retryAfterSeconds > 0)).toBe(true);
  });
});
