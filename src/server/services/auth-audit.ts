import "server-only";
import { randomUUID } from "node:crypto";
import { AppError } from "@/lib/api/errors";
import { getDatabase } from "@/server/db/firestore";
import { appendAuditLog } from "@/server/repositories/audit-logs";
import { consumeRateLimit } from "@/server/security/rate-limit";

export async function recordAuthenticationFailure(requestId: string, reason: "invalid_token" | "invalid_credentials" | "not_admin" | "not_verified" | "inactive" | "session_error"): Promise<void> {
  try {
    const allowance = await consumeRateLimit("auth.failure-audit", "global", { limit: 30, windowSeconds: 60 });
    if (!allowance.allowed) return;
    await getDatabase().runTransaction(async (transaction) => {
      appendAuditLog(transaction, {
        actorId: "system-auth", actorType: "system", action: "auth.session.denied", resourceType: "adminSession", resourceId: null,
        requestId: requestId || randomUUID(), changeSummary: { changedFields: [], note: "Administrator session was not established" }, metadata: { reason },
      });
    });
  } catch (error) {
    if (error instanceof AppError && error.status === 429) return;
    // Failure audit is deliberately bounded and must not reveal authentication details to the caller.
    console.error(JSON.stringify({ level: "error", type: "auth_failure_audit_unavailable", requestId }));
  }
}
