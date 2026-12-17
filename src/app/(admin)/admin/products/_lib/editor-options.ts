import "server-only";
import { listProducts } from "@/server/services/products";
import { listCategoryTree, listTaxonomy } from "@/server/services/catalog-taxonomy";
import type { CategoryOption } from "@/features/admin/category-tree-picker";
import type { EntityOption } from "@/features/admin/entity-multi-select";
import type { AttributeEditorOption } from "@/features/admin/product-editor";

type TaxonomyRow = {
  id: string; name: string; slug?: string; label?: string; key?: string; valueType?: string; status: string;
  options?: { valueKey: string; label: string }[]; variantAxis?: boolean;
};

export async function loadProductEditorOptions(): Promise<{
  categories: CategoryOption[];
  brands: EntityOption[];
  collections: EntityOption[];
  attributes: AttributeEditorOption[];
  relatedProducts: EntityOption[];
}> {
  const [categories, brands, collections, attributes, products] = await Promise.all([
    listCategoryTree(),
    listTaxonomy("brands", { limit: 100 }),
    listTaxonomy("collections", { limit: 100 }),
    listTaxonomy("attributes", { limit: 100 }),
    listProducts({ limit: 100 }),
  ]);
  const brandRows = brands.items as unknown as TaxonomyRow[];
  const collectionRows = collections.items as unknown as TaxonomyRow[];
  const attributeRows = attributes.items as unknown as TaxonomyRow[];
  return {
    categories: categories.map((category) => ({ id: category.id, name: category.name, depth: category.depth, parentName: category.parentName, status: category.status })),
    brands: brandRows.map((brand) => ({ id: brand.id, label: brand.name, sublabel: brand.slug })),
    collections: collectionRows.map((collection) => ({ id: collection.id, label: collection.name, sublabel: collection.slug })),
    attributes: attributeRows.map((attribute) => ({
      id: attribute.id,
      label: attribute.label || attribute.name,
      key: attribute.key ?? "",
      valueType: attribute.valueType ?? "option",
      options: Array.isArray(attribute.options) ? attribute.options.filter((option) => option && typeof option.valueKey === "string" && typeof option.label === "string") : [],
      variantAxis: attribute.variantAxis !== false,
      status: attribute.status,
    })),
    relatedProducts: products.items.map((product) => ({ id: product.id, label: product.name, sublabel: product.sku })),
  };
}
