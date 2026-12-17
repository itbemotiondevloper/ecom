import { NextRequest } from "next/server";
import { routeIdSchema } from "@/lib/validation/admin-api";
import { apiResponse } from "@/server/security/api-handler";
import { requireSessionCsrf } from "@/server/security/request-guards";
import { consumeRateLimit, requireRateLimit } from "@/server/security/rate-limit";
import { requirePermission } from "@/server/services/admin-auth";
import { revokeAdministratorSessions } from "@/server/services/admin-users";

export const runtime = "nodejs";
type Context = { params: Promise<{ id: string }> };

export function POST(request: NextRequest, context: Context) {
  return apiResponse(request, async (requestId) => {
    requireSessionCsrf(request);
    const actor = await requirePermission(request, "admin_users.revoke_sessions");
    const { id: rawId } = await context.params;
    const id = routeIdSchema.parse(rawId);
    requireRateLimit(await consumeRateLimit("admin.user.revoke", `${actor.uid}:${id}`, { limit: 5, windowSeconds: 3600 }));
    await revokeAdministratorSessions(actor, id, requestId);
    return { data: { revoked: true } };
  });
}
