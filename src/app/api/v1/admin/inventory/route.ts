import { NextRequest } from "next/server";
import { validateJson } from "@/lib/api/validate";
import { apiResponse } from "@/server/security/api-handler";
import { requireSessionCsrf } from "@/server/security/request-guards";
import { consumeRateLimit, requireRateLimit } from "@/server/security/rate-limit";
import { requirePermission } from "@/server/services/admin-auth";
import {
  createInventory,
  inventoryCreateSchema,
  inventoryListQuerySchema,
  listInventory,
} from "@/server/services/inventory";

export const runtime = "nodejs";

export function GET(request: NextRequest) {
  return apiResponse(request, async () => {
    await requirePermission(request, "inventory.view");
    const query = inventoryListQuerySchema.parse(Object.fromEntries(request.nextUrl.searchParams.entries()));
    return { data: await listInventory(query), meta: { limit: query.limit } };
  });
}

export function POST(request: NextRequest) {
  return apiResponse(request, async (requestId) => {
    requireSessionCsrf(request);
    const actor = await requirePermission(request, "inventory.adjust");
    requireRateLimit(await consumeRateLimit("admin.inventory.create", actor.uid, { limit: 60, windowSeconds: 3600 }));
    const body = await validateJson(request, inventoryCreateSchema);
    return { data: await createInventory(actor, body, requestId), status: 201 };
  });
}
