import { NextRequest } from "next/server";
import { routeIdSchema } from "@/lib/validation/admin-api";
import { apiResponse } from "@/server/security/api-handler";
import { requireSessionCsrf } from "@/server/security/request-guards";
import { requirePermission } from "@/server/services/admin-auth";
import { archiveProduct } from "@/server/services/products";

export const runtime = "nodejs";
export function POST(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  return apiResponse(request, async (requestId) => {
    requireSessionCsrf(request);
    const actor = await requirePermission(request, "products.archive");
    const { id: rawId } = await context.params;
    const id = routeIdSchema.parse(rawId);
    await archiveProduct(actor, id, requestId);
    return { data: { archived: true } };
  });
}
