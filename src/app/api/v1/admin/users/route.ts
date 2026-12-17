import { NextRequest } from "next/server";
import { adminListQuerySchema } from "@/lib/validation/admin-api";
import { validateJson } from "@/lib/api/validate";
import { adminUserInviteSchema } from "@/server/db/schemas/admin";
import { apiResponse } from "@/server/security/api-handler";
import { requireSessionCsrf } from "@/server/security/request-guards";
import { consumeRateLimit, requireRateLimit } from "@/server/security/rate-limit";
import { requirePermission } from "@/server/services/admin-auth";
import { inviteAdministrator, listAdministrators } from "@/server/services/admin-users";

export const runtime = "nodejs";

export function GET(request: NextRequest) {
  return apiResponse(request, async () => {
    await requirePermission(request, "admin_users.view");
    const query = adminListQuerySchema.parse(Object.fromEntries(request.nextUrl.searchParams.entries()));
    return { data: await listAdministrators(query), meta: { limit: query.limit } };
  });
}

export function POST(request: NextRequest) {
  return apiResponse(request, async (requestId) => {
    requireSessionCsrf(request);
    const actor = await requirePermission(request, "admin_users.create");
    requireRateLimit(await consumeRateLimit("admin.user.invite", actor.uid, { limit: 10, windowSeconds: 3600 }));
    const body = await validateJson(request, adminUserInviteSchema);
    return { data: await inviteAdministrator(actor, body, requestId), status: 201 };
  });
}
