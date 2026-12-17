import { NextRequest } from "next/server";
import { categoryWriteSchema } from "@/server/db/schemas/catalog";
import { routeIdSchema } from "@/lib/validation/admin-api";
import { validateJson } from "@/lib/api/validate";
import { apiResponse } from "@/server/security/api-handler";
import { requireSessionCsrf } from "@/server/security/request-guards";
import { requirePermission } from "@/server/services/admin-auth";
import { updateTaxonomy, archiveTaxonomy } from "@/server/services/catalog-taxonomy";
export const runtime = "nodejs";
type Context = { params: Promise<{ id: string }> };
export function PATCH(request: NextRequest, context: Context) { return apiResponse(request, async (requestId) => { requireSessionCsrf(request); const actor = await requirePermission(request, "categories.update"); const id = routeIdSchema.parse((await context.params).id); const body = await validateJson(request, categoryWriteSchema); return { data: await updateTaxonomy("categories", actor, id, body, requestId) }; }); }
export function DELETE(request: NextRequest, context: Context) { return apiResponse(request, async (requestId) => { requireSessionCsrf(request); const actor = await requirePermission(request, "categories.archive"); const id = routeIdSchema.parse((await context.params).id); await archiveTaxonomy("categories", actor, id, requestId); return { data: { archived: true } }; }); }
