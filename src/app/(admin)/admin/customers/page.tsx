import { requireAdminPage } from "@/app/(admin)/admin/_lib/page-access";
import { PageHeader } from "@/components/ui/page-header";
import { CustomersClient } from "@/features/customers/customers-client";

export const dynamic = "force-dynamic";

export default async function CustomersPage() {
  const admin = await requireAdminPage("customers.view");
  return (
    <div className="space-y-5">
      <PageHeader eyebrow="Sales" title="Customers" description="Customer profiles, contact details, consent and internal notes." />
      <CustomersClient canUpdate={admin.permissions.has("customers.update")} />
    </div>
  );
}
