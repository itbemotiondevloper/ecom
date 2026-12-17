import { NextRequest } from "next/server";
import { adminRoleInputSchema } from "@/server/db/schemas/admin";
import { pageQuerySchema } from "@/lib/validation/admin-api";
import { validateJson } from "@/lib/api/validate";
import { apiResponse } from "@/server/security/api-handler";
import { requireSessionCsrf } from "@/server/security/request-guards";
import { consumeRateLimit, requireRateLimit } from "@/server/security/rate-limit";
import { requireAnyPermission, requirePermission } from "@/server/services/admin-auth";
import { createRole, listRoles } from "@/server/services/admin-roles";

export const runtime = "nodejs";

export function GET(request: NextRequest) {
  return apiResponse(request, async () => {
    const actor = await requireAnyPermission(request, ["roles.view", "admin_users.assign_roles", "admin_users.create"]);
    const query = pageQuerySchema.parse(Object.fromEntries(request.nextUrl.searchParams.entries()));
    return { data: await listRoles(query, actor), meta: { limit: query.limit } };
  });
}

export function POST(request: NextRequest) {
  return apiResponse(request, async (requestId) => {
    requireSessionCsrf(request);
    const actor = await requirePermission(request, "roles.create");
    requireRateLimit(await consumeRateLimit("admin.role.create", actor.uid, { limit: 20, windowSeconds: 3600 }));
    const body = await validateJson(request, adminRoleInputSchema);
    return { data: await createRole(actor, body, requestId), status: 201 };
  });
}
