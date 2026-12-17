import { NextRequest } from "next/server";
import { auditListQuerySchema } from "@/lib/validation/admin-api";
import { apiResponse } from "@/server/security/api-handler";
import { requirePermission } from "@/server/services/admin-auth";
import { listAuditLogs } from "@/server/services/audit-queries";

export const runtime = "nodejs";
export function GET(request: NextRequest) {
  return apiResponse(request, async () => {
    await requirePermission(request, "audit_logs.view");
    const query = auditListQuerySchema.parse(Object.fromEntries(request.nextUrl.searchParams.entries()));
    return { data: await listAuditLogs(query), meta: { limit: query.limit } };
  });
}
