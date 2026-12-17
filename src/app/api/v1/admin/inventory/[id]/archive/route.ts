import { NextRequest } from "next/server";
import { routeIdSchema } from "@/lib/validation/admin-api";
import { apiResponse } from "@/server/security/api-handler";
import { requireSessionCsrf } from "@/server/security/request-guards";
import { consumeRateLimit, requireRateLimit } from "@/server/security/rate-limit";
import { requirePermission } from "@/server/services/admin-auth";
import { archiveInventory } from "@/server/services/inventory";

export const runtime = "nodejs";
type Context = { params: Promise<{ id: string }> };

export function POST(request: NextRequest, context: Context) {
  return apiResponse(request, async (requestId) => {
    requireSessionCsrf(request);
    const actor = await requirePermission(request, "inventory.adjust");
    requireRateLimit(await consumeRateLimit("admin.inventory.archive", actor.uid, { limit: 30, windowSeconds: 3600 }));
    const id = routeIdSchema.parse((await context.params).id);
    return { data: await archiveInventory(actor, id, requestId) };
  });
}
