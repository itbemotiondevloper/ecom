import { NextRequest } from "next/server";
import { z } from "zod";
import { routeIdSchema } from "@/lib/validation/admin-api";
import { apiResponse } from "@/server/security/api-handler";
import { requireSessionCsrf } from "@/server/security/request-guards";
import { requirePermission } from "@/server/services/admin-auth";
import type { PermissionKey } from "@/server/security/permissions";
import { archiveContentRecord, resolveContentModule } from "@/server/services/content-records";

export const runtime = "nodejs";

type Context = { params: Promise<{ module: string; id: string }> };

export function POST(request: NextRequest, context: Context) {
  return apiResponse(request, async (requestId) => {
    requireSessionCsrf(request);
    const params = await context.params;
    const moduleId = z.string().min(1).max(80).parse(params.module);
    const contentModule = resolveContentModule(moduleId);
    const actor = await requirePermission(request, contentModule.permissionManage as PermissionKey);
    await archiveContentRecord(moduleId, actor, routeIdSchema.parse(params.id), requestId);
    return { data: { id: routeIdSchema.parse(params.id), archived: true } };
  });
}
