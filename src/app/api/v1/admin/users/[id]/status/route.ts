import { NextRequest } from "next/server";
import { z } from "zod";
import { adminStatuses } from "@/types/admin";
import { validateJson } from "@/lib/api/validate";
import { routeIdSchema } from "@/lib/validation/admin-api";
import { apiResponse } from "@/server/security/api-handler";
import { requireSessionCsrf } from "@/server/security/request-guards";
import { consumeRateLimit, requireRateLimit } from "@/server/security/rate-limit";
import { requireAnyPermission } from "@/server/services/admin-auth";
import { updateAdministratorStatus } from "@/server/services/admin-users";

export const runtime = "nodejs";
type Context = { params: Promise<{ id: string }> };
const bodySchema = z.object({ status: z.enum(adminStatuses) }).strict();

export function POST(request: NextRequest, context: Context) {
  return apiResponse(request, async (requestId) => {
    requireSessionCsrf(request);
    const actor = await requireAnyPermission(request, ["admin_users.update", "admin_users.suspend"]);
    const { id: rawId } = await context.params;
    const id = routeIdSchema.parse(rawId);
    requireRateLimit(await consumeRateLimit("admin.user.status", `${actor.uid}:${id}`, { limit: 10, windowSeconds: 3600 }));
    const body = await validateJson(request, bodySchema);
    return { data: await updateAdministratorStatus(actor, id, body.status, requestId) };
  });
}
