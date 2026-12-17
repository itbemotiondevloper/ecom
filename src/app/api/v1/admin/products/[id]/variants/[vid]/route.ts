import { NextRequest } from "next/server";
import { routeIdSchema } from "@/lib/validation/admin-api";
import { validateJson } from "@/lib/api/validate";
import { apiResponse } from "@/server/security/api-handler";
import { requireSessionCsrf } from "@/server/security/request-guards";
import { requirePermission } from "@/server/services/admin-auth";
import { updateVariant, updateVariantSchema } from "@/server/services/products";
export const runtime = "nodejs";
type Context = { params: Promise<{ id: string; vid: string }> };

export function PATCH(request: NextRequest, context: Context) {
  return apiResponse(request, async (requestId) => {
    requireSessionCsrf(request);
    const actor = await requirePermission(request, "products.update");
    const { id, vid } = await context.params;
    const productId = routeIdSchema.parse(id);
    const variantId = routeIdSchema.parse(vid);
    const body = await validateJson(request, updateVariantSchema);
    return { data: await updateVariant(actor, productId, variantId, body, requestId) };
  });
}
