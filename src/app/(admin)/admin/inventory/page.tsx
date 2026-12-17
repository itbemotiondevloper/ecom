import { requireAdminPage } from "@/app/(admin)/admin/_lib/page-access";
import { PageHeader } from "@/components/ui/page-header";
import { InventoryClient } from "@/features/inventory/inventory-client";

export const dynamic = "force-dynamic";

export default async function InventoryPage() {
  const admin = await requireAdminPage("inventory.view");
  return (
    <div className="space-y-5">
      <PageHeader eyebrow="Catalog" title="Inventory" description="On-hand, reserved and available stock across warehouses, with an auditable movement ledger." />
      <InventoryClient
        canAdjust={admin.permissions.has("inventory.adjust")}
        canViewMovements={admin.permissions.has("inventory.movements.view")}
        canManageWarehouses={admin.permissions.has("warehouses.manage")}
      />
    </div>
  );
}
