import { NextRequest } from "next/server";
import { apiResponse } from "@/server/security/api-handler";
import { requirePermission } from "@/server/services/admin-auth";
import { listStockOptions } from "@/server/services/inventory";

export const runtime = "nodejs";

export function GET(request: NextRequest) {
  return apiResponse(request, async () => {
    await requirePermission(request, "inventory.view");
    return { data: await listStockOptions() };
  });
}
