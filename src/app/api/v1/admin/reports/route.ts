import { NextRequest } from "next/server";
import { apiResponse } from "@/server/security/api-handler";
import { requirePermission } from "@/server/services/admin-auth";
import { getReports, reportRangeSchema } from "@/server/services/reports";

export const runtime = "nodejs";

export function GET(request: NextRequest) {
  return apiResponse(request, async () => {
    await requirePermission(request, "reports.view");
    const query = reportRangeSchema.parse(Object.fromEntries(request.nextUrl.searchParams.entries()));
    return { data: await getReports(query) };
  });
}
