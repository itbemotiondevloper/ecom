import { requireAdminPage } from "@/app/(admin)/admin/_lib/page-access";
import { PageHeader } from "@/components/ui/page-header";
import { CatalogTaxonomyClient } from "@/features/admin/catalog-taxonomy-client";

export default async function BrandsPage() {
  const admin = await requireAdminPage("brands.manage");
  return (
    <div className="space-y-5">
      <PageHeader eyebrow="Catalog" title="Brands" description="Manage the brands shown across the catalog and featured placements." />
      <CatalogTaxonomyClient kind="brands" canManage={admin.permissions.has("brands.manage")} />
    </div>
  );
}
