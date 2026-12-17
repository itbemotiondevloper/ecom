import { NextRequest } from "next/server";
import { routeIdSchema } from "@/lib/validation/admin-api";
import { apiResponse } from "@/server/security/api-handler";
import { requirePermission } from "@/server/services/admin-auth";
import { getOrder } from "@/server/services/orders";

export const runtime = "nodejs";
type Ctx = { params: Promise<{ id: string }> };

export function GET(request: NextRequest, context: Ctx) {
  return apiResponse(request, async () => {
    await requirePermission(request, "orders.view");
    const id = routeIdSchema.parse((await context.params).id);
    return { data: await getOrder(id) };
  });
}
