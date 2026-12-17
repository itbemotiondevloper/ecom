import { requireAdminPage } from "@/app/(admin)/admin/_lib/page-access";
import { PageHeader } from "@/components/ui/page-header";
import { ShippingClient } from "@/features/admin/shipping-client";
import { shippingProviderStatus } from "@/server/services/shipping";

export const dynamic = "force-dynamic";

export default async function ShippingPage() {
  const admin = await requireAdminPage("shipping.manage");
  const provider = shippingProviderStatus();
  return (
    <div className="space-y-5">
      <PageHeader eyebrow="Finance & shipping" title="Shipping" description="Shipping zones, delivery rates and shipment tracking." />
      <ShippingClient canManage={admin.permissions.has("shipping.manage")} providerConfigured={provider.configured} provider={provider.provider} />
    </div>
  );
}
