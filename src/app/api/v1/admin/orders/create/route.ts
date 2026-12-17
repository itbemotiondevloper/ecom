import { NextRequest } from "next/server";
import { validateJson } from "@/lib/api/validate";
import { apiResponse } from "@/server/security/api-handler";
import { requireSessionCsrf } from "@/server/security/request-guards";
import { consumeRateLimit, requireRateLimit } from "@/server/security/rate-limit";
import { requirePermission } from "@/server/services/admin-auth";
import { createManualOrder, manualOrderCreateSchema } from "@/server/services/manual-orders";

export const runtime = "nodejs";

export function POST(request: NextRequest) {
  return apiResponse(request, async (requestId) => {
    requireSessionCsrf(request);
    const actor = await requirePermission(request, "orders.create");
    requireRateLimit(await consumeRateLimit("admin.order.create", actor.uid, { limit: 60, windowSeconds: 3600 }));
    const body = await validateJson(request, manualOrderCreateSchema);
    return { data: await createManualOrder(actor, body, requestId), status: 201 };
  });
}
