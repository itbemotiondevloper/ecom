import { NextRequest } from "next/server";
import { z } from "zod";
import { routeIdSchema } from "@/lib/validation/admin-api";
import { validateJson } from "@/lib/api/validate";
import { apiResponse } from "@/server/security/api-handler";
import { requireSessionCsrf } from "@/server/security/request-guards";
import { consumeRateLimit, requireRateLimit } from "@/server/security/rate-limit";
import { requirePermission } from "@/server/services/admin-auth";
import type { PermissionKey } from "@/server/security/permissions";
import { contentWriteSchema } from "@/server/content/schema";
import { getContentRecord, resolveContentModule, updateContentRecord } from "@/server/services/content-records";

export const runtime = "nodejs";

type Context = { params: Promise<{ module: string; id: string }> };

export function GET(request: NextRequest, context: Context) {
  return apiResponse(request, async () => {
    const params = await context.params;
    const moduleId = z.string().min(1).max(80).parse(params.module);
    const contentModule = resolveContentModule(moduleId);
    await requirePermission(request, contentModule.permissionView as PermissionKey);
    return { data: await getContentRecord(moduleId, routeIdSchema.parse(params.id)) };
  });
}

export function PATCH(request: NextRequest, context: Context) {
  return apiResponse(request, async (requestId) => {
    requireSessionCsrf(request);
    const params = await context.params;
    const moduleId = z.string().min(1).max(80).parse(params.module);
    const contentModule = resolveContentModule(moduleId);
    const actor = await requirePermission(request, contentModule.permissionManage as PermissionKey);
    requireRateLimit(await consumeRateLimit("admin.content.write", actor.uid, { limit: 120, windowSeconds: 60 }));
    const body = await validateJson(request, contentWriteSchema(contentModule));
    return { data: await updateContentRecord(moduleId, actor, routeIdSchema.parse(params.id), body, requestId) };
  });
}
