import { requireAdminPage } from "@/app/(admin)/admin/_lib/page-access";
import { PageHeader } from "@/components/ui/page-header";
import { ReportsClient } from "@/features/reports/reports-client";
import { getReports, reportRangeSchema } from "@/server/services/reports";

export const dynamic = "force-dynamic";

export default async function ReportsPage({ searchParams }: { searchParams: Promise<{ from?: string; to?: string }> }) {
  const admin = await requireAdminPage("reports.view");
  const params = await searchParams;
  const range = reportRangeSchema.parse({ from: params.from, to: params.to });
  const reports = await getReports(range);
  return (
    <div className="space-y-5">
      <PageHeader eyebrow="Finance & shipping" title="Reports" description="Sales, payment, customer and inventory reporting with CSV exports." />
      <ReportsClient reports={reports} canExport={admin.permissions.has("reports.export")} from={reports.range.from} to={reports.range.to} />
    </div>
  );
}
