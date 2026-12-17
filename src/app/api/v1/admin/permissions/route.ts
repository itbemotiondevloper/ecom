import { NextRequest } from "next/server";
import { apiResponse } from "@/server/security/api-handler";
import { requirePermission } from "@/server/services/admin-auth";
import { permissionCatalogueFor } from "@/server/services/admin-roles";

export const runtime = "nodejs";
export function GET(request: NextRequest) {
  return apiResponse(request, async () => {
    const actor = await requirePermission(request, "roles.view");
    return { data: await permissionCatalogueFor(actor) };
  });
}
