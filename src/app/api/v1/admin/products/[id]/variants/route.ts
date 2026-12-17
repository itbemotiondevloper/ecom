import { NextRequest } from "next/server";
import { routeIdSchema } from "@/lib/validation/admin-api";
import { validateJson } from "@/lib/api/validate";
import { apiResponse } from "@/server/security/api-handler";
import { requireSessionCsrf } from "@/server/security/request-guards";
import { requirePermission } from "@/server/services/admin-auth";
import { createVariant, createVariantSchema } from "@/server/services/products";

export const runtime = "nodejs";
type Context = { params: Promise<{ id: string }> };

export function POST(request: NextRequest, context: Context) {
  return apiResponse(request, async (requestId) => {
    requireSessionCsrf(request);
    const actor = await requirePermission(request, "products.update");
    const productId = routeIdSchema.parse((await context.params).id);
    const body = await validateJson(request, createVariantSchema);
    return { data: await createVariant(actor, productId, body, requestId), status: 201 };
  });
}
