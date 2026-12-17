import { NextRequest } from "next/server";
import { routeIdSchema } from "@/lib/validation/admin-api";
import { apiResponse } from "@/server/security/api-handler";
import { requirePermission } from "@/server/services/admin-auth";
import { listMovements, movementListQuerySchema } from "@/server/services/inventory";

export const runtime = "nodejs";
type Context = { params: Promise<{ id: string }> };

export function GET(request: NextRequest, context: Context) {
  return apiResponse(request, async () => {
    await requirePermission(request, "inventory.movements.view");
    const id = routeIdSchema.parse((await context.params).id);
    const query = movementListQuerySchema.parse(Object.fromEntries(request.nextUrl.searchParams.entries()));
    return { data: await listMovements(id, query) };
  });
}
