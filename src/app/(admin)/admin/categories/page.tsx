import { requireAdminPage } from "@/app/(admin)/admin/_lib/page-access";
import { PageHeader } from "@/components/ui/page-header";
import { CatalogTaxonomyClient } from "@/features/admin/catalog-taxonomy-client";

export default async function CategoriesPage() {
  const admin = await requireAdminPage("categories.view");
  const canManage = admin.permissions.has("categories.create") || admin.permissions.has("categories.update") || admin.permissions.has("categories.archive");
  return (
    <div className="space-y-5">
      <PageHeader eyebrow="Catalog" title="Categories" description="Organise the catalog hierarchy used by product listings and navigation." />
      <CatalogTaxonomyClient kind="categories" canManage={canManage} />
    </div>
  );
}
