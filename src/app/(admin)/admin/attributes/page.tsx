import { requireAdminPage } from "@/app/(admin)/admin/_lib/page-access";
import { PageHeader } from "@/components/ui/page-header";
import { CatalogAttributesClient } from "@/features/admin/catalog-attributes-client";

export const dynamic = "force-dynamic";

export default async function AttributesPage() {
  const admin = await requireAdminPage("products.view");
  return (
    <div className="space-y-5">
      <PageHeader eyebrow="Catalog" title="Attributes" description="Define reusable product attributes and option values used by variants and filters." />
      <CatalogAttributesClient canManage={admin.permissions.has("attributes.manage")} />
    </div>
  );
}