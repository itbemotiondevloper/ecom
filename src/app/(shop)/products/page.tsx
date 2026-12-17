import Link from "next/link";
import { PageHeader } from "@/components/ui/page-header";
import { ProductGrid } from "@/features/storefront/components";
import { listActiveCategories, listPublishedProducts } from "@/server/storefront/data";
import { cn } from "@/lib/utils";

export const dynamic = "force-dynamic";

export default async function ProductsPage({ searchParams }: { searchParams: Promise<{ category?: string; q?: string }> }) {
  const params = await searchParams;
  const [products, categories] = await Promise.all([listPublishedProducts(100), listActiveCategories()]);
  const activeCategory = categories.find((category) => category.slug === params.category) ?? null;
  const term = (params.q ?? "").trim().toLowerCase();
  const filtered = products.filter((product) => (!activeCategory || product.categoryIds.includes(activeCategory.id)) && (!term || product.name.toLowerCase().includes(term) || product.shortDescription.toLowerCase().includes(term) || product.tags.some((tag) => tag.toLowerCase().includes(term))));
  return (
    <div className="space-y-8">
      <PageHeader eyebrow="Catalogue" title="All products" description={activeCategory ? `Filtered to ${activeCategory.name}.` : `${products.length} published products from the live catalogue.`} />
      <div className="flex flex-wrap items-center gap-2">
        <Link href="/products" className={cn("rounded-full border px-3.5 py-1.5 text-xs font-medium transition", !activeCategory ? "border-brand bg-brand-soft text-brand-ink" : "border-line bg-surface text-ink-soft hover:border-brand")}>All</Link>
        {categories.map((category) => (
          <Link key={category.slug} href={`/products?category=${category.slug}`} className={cn("rounded-full border px-3.5 py-1.5 text-xs font-medium transition", activeCategory?.id === category.id ? "border-brand bg-brand-soft text-brand-ink" : "border-line bg-surface text-ink-soft hover:border-brand")}>{category.name}</Link>
        ))}
      </div>
      <ProductGrid products={filtered} />
    </div>
  );
}
