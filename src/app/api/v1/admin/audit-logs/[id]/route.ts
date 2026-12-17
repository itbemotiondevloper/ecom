import { NextRequest } from "next/server";
import { routeIdSchema } from "@/lib/validation/admin-api";
import { apiResponse } from "@/server/security/api-handler";
import { requirePermission } from "@/server/services/admin-auth";
import { getAuditLog } from "@/server/services/audit-queries";

export const runtime = "nodejs";
type Context = { params: Promise<{ id: string }> };
export function GET(request: NextRequest, context: Context) {
  return apiResponse(request, async () => {
    await requirePermission(request, "audit_logs.view");
    const { id } = await context.params;
    return { data: await getAuditLog(routeIdSchema.parse(id)) };
  });
}
