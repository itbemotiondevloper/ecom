import { NextRequest } from "next/server";
import { routeIdSchema } from "@/lib/validation/admin-api";
import { validateJson } from "@/lib/api/validate";
import { z } from "zod";
import { apiResponse } from "@/server/security/api-handler";
import { requireSessionCsrf } from "@/server/security/request-guards";
import { requirePermission } from "@/server/services/admin-auth";
import { cancelOrder } from "@/server/services/orders";

export const runtime = "nodejs";
type Context = { params: Promise<{ id: string }> };
const cancelSchema = z.object({ reason: z.string().trim().min(3).max(1000) }).strict();

export function POST(request: NextRequest, context: Context) {
  return apiResponse(request, async (requestId) => {
    requireSessionCsrf(request);
    const actor = await requirePermission(request, "orders.cancel");
    const id = routeIdSchema.parse((await context.params).id);
    const body = await validateJson(request, cancelSchema);
    return { data: await cancelOrder(actor, id, body, requestId) };
  });
}
