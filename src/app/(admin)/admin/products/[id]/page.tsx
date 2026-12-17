import { requireAdminPage } from "@/app/(admin)/admin/_lib/page-access";
import { PageHeader } from "@/components/ui/page-header";
import { ProductEditor } from "@/features/admin/product-editor";
import { getProduct } from "@/server/services/products";
import { loadProductEditorOptions } from "../_lib/editor-options";

export default async function ProductPage({ params }: { params: Promise<{ id: string }> }) {
  const admin = await requireAdminPage("products.view");
  const [product, options] = await Promise.all([
    getProduct((await params).id),
    loadProductEditorOptions(),
  ]);
  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Catalog"
        title={product.name}
        description={`${product.variants.length} variant${product.variants.length === 1 ? "" : "s"} · ${product.publicationStatus}`}
        breadcrumbs={[{ label: "Products", href: "/admin/products" }, { label: product.name }]}
      />
      <ProductEditor
        product={product}
        {...options}
        canEdit={admin.permissions.has("products.update")}
        canPublish={admin.permissions.has("products.publish")}
        canArchive={admin.permissions.has("products.archive")}
        canAdjustInventory={admin.permissions.has("inventory.adjust")}
        canViewMovements={admin.permissions.has("inventory.movements.view")}
      />
    </div>
  );
}
