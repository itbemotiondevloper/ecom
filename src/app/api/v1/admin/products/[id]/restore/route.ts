import { NextRequest } from "next/server";
import { routeIdSchema } from "@/lib/validation/admin-api";
import { apiResponse } from "@/server/security/api-handler";
import { requireSessionCsrf } from "@/server/security/request-guards";
import { requirePermission } from "@/server/services/admin-auth";
import { restoreProduct } from "@/server/services/products";

export const runtime = "nodejs";
export function POST(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  return apiResponse(request, async (requestId) => {
    requireSessionCsrf(request);
    const actor = await requirePermission(request, "products.archive");
    const id = routeIdSchema.parse((await context.params).id);
    return { data: await restoreProduct(actor, id, requestId) };
  });
}
