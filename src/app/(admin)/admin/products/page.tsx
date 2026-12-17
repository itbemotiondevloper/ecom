import Link from "next/link";
import { requireAdminPage } from "@/app/(admin)/admin/_lib/page-access";
import { PageHeader } from "@/components/ui/page-header";
import { ProductsClient } from "@/features/admin/products-client";

export default async function ProductsPage() {
  const admin = await requireAdminPage("products.view");
  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Catalog"
        title="Products"
        description="Manage products, their default variant, pricing and publication state."
        actions={admin.permissions.has("products.create") ? <Link href="/admin/products/new" className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-brand px-3.5 text-sm font-medium text-white shadow-sm hover:bg-brand-strong">Add product</Link> : undefined}
      />
      <ProductsClient canCreate={admin.permissions.has("products.create")} />
    </div>
  );
}
