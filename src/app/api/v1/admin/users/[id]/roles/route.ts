import { z } from "zod";
import { NextRequest } from "next/server";
import { validateJson } from "@/lib/api/validate";
import { routeIdSchema } from "@/lib/validation/admin-api";
import { apiResponse } from "@/server/security/api-handler";
import { requireSessionCsrf } from "@/server/security/request-guards";
import { consumeRateLimit, requireRateLimit } from "@/server/security/rate-limit";
import { requirePermission } from "@/server/services/admin-auth";
import { assignAdministratorRoles } from "@/server/services/admin-users";

export const runtime = "nodejs";
type Context = { params: Promise<{ id: string }> };
const bodySchema = z.object({ roleIds: z.array(routeIdSchema).max(10) }).strict().superRefine((value, context) => { if (new Set(value.roleIds).size !== value.roleIds.length) context.addIssue({ code: "custom", path: ["roleIds"], message: "Role IDs must be unique" }); });

export function POST(request: NextRequest, context: Context) {
  return apiResponse(request, async (requestId) => {
    requireSessionCsrf(request);
    const actor = await requirePermission(request, "admin_users.assign_roles");
    const { id: rawId } = await context.params;
    const id = routeIdSchema.parse(rawId);
    requireRateLimit(await consumeRateLimit("admin.user.roles", `${actor.uid}:${id}`, { limit: 12, windowSeconds: 3600 }));
    const body = await validateJson(request, bodySchema);
    return { data: await assignAdministratorRoles(actor, id, body.roleIds, requestId) };
  });
}
