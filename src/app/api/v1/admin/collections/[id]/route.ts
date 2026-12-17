import { NextRequest } from "next/server";
import { collectionWriteSchema } from "@/server/db/schemas/catalog";
import { routeIdSchema } from "@/lib/validation/admin-api";
import { validateJson } from "@/lib/api/validate";
import { apiResponse } from "@/server/security/api-handler";
import { requireSessionCsrf } from "@/server/security/request-guards";
import { requirePermission } from "@/server/services/admin-auth";
import { archiveTaxonomy, getTaxonomy, updateTaxonomy } from "@/server/services/catalog-taxonomy";

export const runtime = "nodejs";
type Context = { params: Promise<{ id: string }> };

export function GET(request: NextRequest, context: Context) {
  return apiResponse(request, async () => {
    await requirePermission(request, "products.view");
    const id = routeIdSchema.parse((await context.params).id);
    return { data: await getTaxonomy("collections", id) };
  });
}

export function PATCH(request: NextRequest, context: Context) {
  return apiResponse(request, async (requestId) => {
    requireSessionCsrf(request);
    const actor = await requirePermission(request, "collections.manage");
    const id = routeIdSchema.parse((await context.params).id);
    const body = await validateJson(request, collectionWriteSchema);
    return { data: await updateTaxonomy("collections", actor, id, body, requestId) };
  });
}

export function DELETE(request: NextRequest, context: Context) {
  return apiResponse(request, async (requestId) => {
    requireSessionCsrf(request);
    const actor = await requirePermission(request, "collections.manage");
    const id = routeIdSchema.parse((await context.params).id);
    await archiveTaxonomy("collections", actor, id, requestId);
    return { data: { archived: true } };
  });
}
