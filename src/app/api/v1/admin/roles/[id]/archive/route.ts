import { NextRequest } from "next/server";
import { routeIdSchema } from "@/lib/validation/admin-api";
import { apiResponse } from "@/server/security/api-handler";
import { requireSessionCsrf } from "@/server/security/request-guards";
import { consumeRateLimit, requireRateLimit } from "@/server/security/rate-limit";
import { requirePermission } from "@/server/services/admin-auth";
import { archiveRole } from "@/server/services/admin-roles";

export const runtime = "nodejs";
type Context = { params: Promise<{ id: string }> };

export function POST(request: NextRequest, context: Context) {
  return apiResponse(request, async (requestId) => {
    requireSessionCsrf(request);
    const actor = await requirePermission(request, "roles.archive");
    const { id: rawId } = await context.params;
    const id = routeIdSchema.parse(rawId);
    requireRateLimit(await consumeRateLimit("admin.role.archive", `${actor.uid}:${id}`, { limit: 10, windowSeconds: 3600 }));
    await archiveRole(actor, id, requestId);
    return { data: { archived: true } };
  });
}
