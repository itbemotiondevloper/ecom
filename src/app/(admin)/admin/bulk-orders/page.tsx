import { requireAdminPage } from "@/app/(admin)/admin/_lib/page-access";
import { PageHeader } from "@/components/ui/page-header";
import { BulkOrdersClient } from "@/features/bulk-orders/bulk-orders-client";

export const dynamic = "force-dynamic";

export default async function BulkOrdersPage() {
  const admin = await requireAdminPage("bulk_orders.manage");
  return (
    <div className="space-y-5">
      <PageHeader eyebrow="Sales" title="Bulk orders" description="Wholesale enquiries, quotations and internal follow-up notes." />
      <BulkOrdersClient canManage={admin.permissions.has("bulk_orders.manage")} />
    </div>
  );
}
