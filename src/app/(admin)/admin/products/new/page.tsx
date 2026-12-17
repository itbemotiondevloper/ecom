import { requireAdminPage } from "@/app/(admin)/admin/_lib/page-access";
import { PageHeader } from "@/components/ui/page-header";
import { ProductCreateForm } from "@/features/admin/products-client";
import { loadProductEditorOptions } from "../_lib/editor-options";

export default async function NewProductPage() {
  const admin = await requireAdminPage("products.create");
  const options = await loadProductEditorOptions();
  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Catalog"
        title="Add product"
        description="Create the product record, then add variants, media and stock from its editor."
        breadcrumbs={[{ label: "Products", href: "/admin/products" }, { label: "New product" }]}
      />
      <ProductCreateForm {...options} canPublish={admin.permissions.has("products.publish")} />
    </div>
  );
}
