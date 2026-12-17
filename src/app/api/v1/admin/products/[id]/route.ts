import { NextRequest } from "next/server";
import { routeIdSchema } from "@/lib/validation/admin-api";
import { validateJson } from "@/lib/api/validate";
import { apiResponse } from "@/server/security/api-handler";
import { requireSessionCsrf } from "@/server/security/request-guards";
import { requirePermission } from "@/server/services/admin-auth";
import { getProduct, updateProduct, updateProductSchema } from "@/server/services/products";

export const runtime = "nodejs";
type Context = { params: Promise<{ id: string }> };
export function GET(request: NextRequest, context: Context) {
  return apiResponse(request, async () => {
    await requirePermission(request, "products.view");
    const id = routeIdSchema.parse((await context.params).id);
    return { data: await getProduct(id) };
  });
}
export function PATCH(request: NextRequest, context: Context) {
  return apiResponse(request, async (requestId) => {
    requireSessionCsrf(request);
    const actor = await requirePermission(request, "products.update");
    const id = routeIdSchema.parse((await context.params).id);
    const body = await validateJson(request, updateProductSchema);
    return { data: await updateProduct(actor, id, body, requestId) };
  });
}
