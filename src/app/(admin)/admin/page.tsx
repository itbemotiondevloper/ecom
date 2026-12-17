import { requireAdminPage } from "@/app/(admin)/admin/_lib/page-access";
import { getDashboardMetrics } from "@/server/services/dashboard";
import { DashboardView } from "@/features/admin/dashboard";
import { formatDate } from "@/lib/format";

export const dynamic = "force-dynamic";

export default async function AdminDashboardPage({ searchParams }: { searchParams: Promise<{ from?: string; to?: string }> }) {
  const admin = await requireAdminPage("dashboard.view");
  const params = await searchParams;
  const metrics = await getDashboardMetrics({ from: params.from, to: params.to }, admin.permissions.has("audit_logs.view"));
  return (
    <DashboardView
      metrics={{
        ...metrics,
        formattedFromDate: formatDate(metrics.range.from),
        formattedToDate: formatDate(metrics.range.to),
      }}
      adminName={admin.displayName}
      canViewOrders={admin.permissions.has("orders.view")}
      canViewProducts={admin.permissions.has("products.view")}
      canViewMedia={admin.permissions.has("media.view")}
      canViewAudit={admin.permissions.has("audit_logs.view")}
    />
  );
}
