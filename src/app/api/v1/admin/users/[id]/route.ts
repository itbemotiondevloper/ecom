import { NextRequest } from "next/server";
import { adminUserPatchSchema } from "@/server/db/schemas/admin";
import { routeIdSchema } from "@/lib/validation/admin-api";
import { validateJson } from "@/lib/api/validate";
import { apiResponse } from "@/server/security/api-handler";
import { requireSessionCsrf } from "@/server/security/request-guards";
import { consumeRateLimit, requireRateLimit } from "@/server/security/rate-limit";
import { requirePermission } from "@/server/services/admin-auth";
import { getAdministrator, updateAdministrator } from "@/server/services/admin-users";

export const runtime = "nodejs";
type Context = { params: Promise<{ id: string }> };

export function GET(request: NextRequest, context: Context) {
  return apiResponse(request, async () => {
    await requirePermission(request, "admin_users.view");
    const { id } = await context.params;
    return { data: await getAdministrator(routeIdSchema.parse(id)) };
  });
}

export function PATCH(request: NextRequest, context: Context) {
  return apiResponse(request, async (requestId) => {
    requireSessionCsrf(request);
    const actor = await requirePermission(request, "admin_users.update");
    const { id: rawId } = await context.params;
    const id = routeIdSchema.parse(rawId);
    requireRateLimit(await consumeRateLimit("admin.user.update", `${actor.uid}:${id}`, { limit: 20, windowSeconds: 3600 }));
    const body = await validateJson(request, adminUserPatchSchema);
    return { data: await updateAdministrator(actor, id, body, requestId) };
  });
}
