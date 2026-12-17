import { NextRequest } from "next/server";
import { z } from "zod";
import { routeIdSchema } from "@/lib/validation/admin-api";
import { validateJson } from "@/lib/api/validate";
import { apiResponse } from "@/server/security/api-handler";
import { requireSessionCsrf } from "@/server/security/request-guards";
import { requirePermission } from "@/server/services/admin-auth";
import { orderStatusSchema, updateOrderStatus } from "@/server/services/orders";

export const runtime = "nodejs";
type Context = { params: Promise<{ id: string }> };
const statusSchema = z.object({ status: orderStatusSchema, note: z.string().trim().max(2000).default("") }).strict();

export function POST(request: NextRequest, context: Context) {
  return apiResponse(request, async (requestId) => {
    requireSessionCsrf(request);
    const actor = await requirePermission(request, "orders.update");
    const id = routeIdSchema.parse((await context.params).id);
    const body = await validateJson(request, statusSchema);
    return { data: await updateOrderStatus(actor, id, body, requestId) };
  });
}

export const PATCH = POST;
