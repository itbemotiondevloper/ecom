import { NextRequest } from "next/server";
import { routeIdSchema } from "@/lib/validation/admin-api";
import { apiResponse } from "@/server/security/api-handler";
import { requireSessionCsrf } from "@/server/security/request-guards";
import { requirePermission } from "@/server/services/admin-auth";
import { archiveVariant } from "@/server/services/products";

export const runtime = "nodejs";
type Context = { params: Promise<{ id: string; vid: string }> };

export function POST(request: NextRequest, context: Context) {
  return apiResponse(request, async (requestId) => {
    requireSessionCsrf(request);
    const actor = await requirePermission(request, "products.update");
    const { id, vid } = await context.params;
    const productId = routeIdSchema.parse(id);
    const variantId = routeIdSchema.parse(vid);
    return { data: await archiveVariant(actor, productId, variantId, requestId) };
  });
}
