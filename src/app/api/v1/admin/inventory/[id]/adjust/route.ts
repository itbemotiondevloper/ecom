import { NextRequest } from "next/server";
import { routeIdSchema } from "@/lib/validation/admin-api";
import { validateJson } from "@/lib/api/validate";
import { apiResponse } from "@/server/security/api-handler";
import { requireSessionCsrf } from "@/server/security/request-guards";
import { consumeRateLimit, requireRateLimit } from "@/server/security/rate-limit";
import { requirePermission } from "@/server/services/admin-auth";
import { adjustInventory, inventoryAdjustSchema } from "@/server/services/inventory";

export const runtime = "nodejs";
type Context = { params: Promise<{ id: string }> };

export function POST(request: NextRequest, context: Context) {
  return apiResponse(request, async (requestId) => {
    requireSessionCsrf(request);
    const actor = await requirePermission(request, "inventory.adjust");
    requireRateLimit(await consumeRateLimit("admin.inventory.adjust", actor.uid, { limit: 120, windowSeconds: 3600 }));
    const id = routeIdSchema.parse((await context.params).id);
    const body = await validateJson(request, inventoryAdjustSchema);
    return { data: await adjustInventory(actor, id, body, requestId) };
  });
}
