import { requireAdminPage } from "@/app/(admin)/admin/_lib/page-access";
import { PageHeader } from "@/components/ui/page-header";
import { OrdersClient } from "@/features/admin/orders-client";

export const dynamic = "force-dynamic";

export default async function OrdersPage() {
  const admin = await requireAdminPage("orders.view");
  return (
    <div className="space-y-5">
      <PageHeader eyebrow="Sales" title="Orders" description="Track the order lifecycle, payment state and fulfilment progress." />
      <OrdersClient
        canCreate={admin.permissions.has("orders.create")}
        canUpdate={admin.permissions.has("orders.update")}
        canCancel={admin.permissions.has("orders.cancel")}
      />
    </div>
  );
}
