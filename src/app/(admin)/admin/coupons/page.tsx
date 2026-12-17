import { requireAdminPage } from "@/app/(admin)/admin/_lib/page-access";
import { PageHeader } from "@/components/ui/page-header";
import { CouponsClient } from "@/features/admin/coupons-client";

export const dynamic = "force-dynamic";

export default async function CouponsPage() {
  const admin = await requireAdminPage("coupons.manage");
  return (
    <div className="space-y-5">
      <PageHeader eyebrow="Marketing" title="Coupons" description="Create and manage discount coupons for your customers." />
      <CouponsClient canManage={admin.permissions.has("coupons.manage")} />
    </div>
  );
}
