import { NextRequest, NextResponse } from "next/server";
import { apiResponse } from "@/server/security/api-handler";
import { requirePermission } from "@/server/services/admin-auth";
import { consumeRateLimit, requireRateLimit } from "@/server/security/rate-limit";
import { exportCustomersCsv, exportInventoryCsv, exportOrdersCsv, reportRangeSchema } from "@/server/services/reports";

export const runtime = "nodejs";
type Context = { params: Promise<{ type: string }> };

export function GET(request: NextRequest, context: Context) {
  return apiResponse(request, async () => {
    const actor = await requirePermission(request, "reports.export");
    requireRateLimit(await consumeRateLimit("admin.report.export", actor.uid, { limit: 30, windowSeconds: 3600 }));
    const type = (await context.params).type;
    const query = reportRangeSchema.parse(Object.fromEntries(request.nextUrl.searchParams.entries()));
    const result = type === "orders" ? await exportOrdersCsv(query) : type === "customers" ? await exportCustomersCsv(query) : type === "inventory" ? await exportInventoryCsv() : null;
    if (!result) return NextResponse.json({ error: "Unknown report type" }, { status: 404 });
    return new NextResponse(result.csv, {
      status: 200,
      headers: {
        "content-type": "text/csv; charset=utf-8",
        "content-disposition": `attachment; filename="bemotion-${type}-${new Date().toISOString().slice(0, 10)}.csv"`,
        "cache-control": "no-store",
      },
    });
  });
}
