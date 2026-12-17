import { NextRequest } from "next/server";
import { z } from "zod";
import { pageQuerySchema } from "@/lib/validation/admin-api";
import { validateJson } from "@/lib/api/validate";
import { apiResponse } from "@/server/security/api-handler";
import { requireSessionCsrf } from "@/server/security/request-guards";
import { consumeRateLimit, requireRateLimit } from "@/server/security/rate-limit";
import { requirePermission } from "@/server/services/admin-auth";
import type { PermissionKey } from "@/server/security/permissions";
import { contentWriteSchema } from "@/server/content/schema";
import { createContentRecord, listContentRecords, resolveContentModule } from "@/server/services/content-records";

export const runtime = "nodejs";

const listQuerySchema = pageQuerySchema.extend({ status: z.string().max(80).optional() }).strict();

type Context = { params: Promise<{ module: string }> };

export function GET(request: NextRequest, context: Context) {
  return apiResponse(request, async () => {
    const moduleId = z.string().min(1).max(80).parse((await context.params).module);
    const contentModule = resolveContentModule(moduleId);
    await requirePermission(request, contentModule.permissionView as PermissionKey);
    const query = listQuerySchema.parse(Object.fromEntries(request.nextUrl.searchParams.entries()));
    return { data: await listContentRecords(moduleId, query) };
  });
}

export function POST(request: NextRequest, context: Context) {
  return apiResponse(request, async (requestId) => {
    requireSessionCsrf(request);
    const moduleId = z.string().min(1).max(80).parse((await context.params).module);
    const contentModule = resolveContentModule(moduleId);
    const actor = await requirePermission(request, contentModule.permissionManage as PermissionKey);
    requireRateLimit(await consumeRateLimit("admin.content.write", actor.uid, { limit: 120, windowSeconds: 60 }));
    const body = await validateJson(request, contentWriteSchema(contentModule));
    return { data: await createContentRecord(moduleId, actor, body, requestId), status: 201 };
  });
}
