import { requireAdminPage } from "@/app/(admin)/admin/_lib/page-access";
import { PageHeader } from "@/components/ui/page-header";
import { CatalogCollectionsClient } from "@/features/admin/catalog-collections-client";

export const dynamic = "force-dynamic";

export default async function CollectionsPage() {
  const admin = await requireAdminPage("products.view");
  return (
    <div className="space-y-5">
      <PageHeader eyebrow="Catalog" title="Collections" description="Curated product groups used for merchandising and storefront collection pages." />
      <CatalogCollectionsClient canManage={admin.permissions.has("collections.manage")} />
    </div>
  );
}