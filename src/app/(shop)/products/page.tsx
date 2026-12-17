import type { Metadata } from "next";
import Link from "next/link";
import { Breadcrumbs, EmptyState, ProductCard } from "@/features/storefront/components";
import { listActiveCategories, listPublishedProducts } from "@/server/storefront/data";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Shop All",
};

export default async function ProductsPage({
  searchParams,
}: {
  searchParams: Promise<{ category?: string; q?: string; sort?: string }>;
}) {
  const params = await searchParams;
  const [products, categories] = await Promise.all([listPublishedProducts(100), listActiveCategories()]);
  const activeCategory = categories.find((category) => category.slug === params.category) ?? null;
  const term = (params.q ?? "").trim().toLowerCase();
  const sort = params.sort ?? "newest";

  const filtered = products
    .filter(
      (product) =>
        (!activeCategory || product.categoryIds.includes(activeCategory.id)) &&
        (!term ||
          product.name.toLowerCase().includes(term) ||
          product.shortDescription.toLowerCase().includes(term) ||
          product.tags.some((tag) => tag.toLowerCase().includes(term)) ||
          product.variants.some((v) => v.sku.toLowerCase().includes(term)))
    )
    .sort((a, b) => {
      if (sort === "price-asc") return a.priceMinor - b.priceMinor;
      if (sort === "price-desc") return b.priceMinor - a.priceMinor;
      return 0;
    });

  const buildHref = (next: { category?: string | null; q?: string | null; sort?: string | null }) => {
    const sp = new URLSearchParams();
    const cat = next.category === undefined ? activeCategory?.slug : next.category;
    const qVal = next.q === undefined ? params.q : next.q;
    const sortVal = next.sort === undefined ? params.sort : next.sort;
    if (cat) sp.set("category", cat);
    if (qVal) sp.set("q", qVal);
    if (sortVal && sortVal !== "newest") sp.set("sort", sortVal);
    const qs = sp.toString();
    return qs ? `/products?${qs}` : "/products";
  };

  return (
    <div className="space-y-8 pb-12">
      <div>
        <Breadcrumbs
          items={[
            { label: "Home", href: "/" },
            ...(activeCategory ? [{ label: "Shop", href: "/products" }, { label: activeCategory.name }] : [{ label: "Shop" }]),
          ]}
        />
        <div className="flex flex-col justify-between gap-4 border-b border-[var(--sf-border)] pb-6 sm:flex-row sm:items-end">
          <div>
            <h1 className="text-3xl font-light tracking-tight text-[var(--sf-ink)]">
              {activeCategory ? activeCategory.name : term ? `Search: "${params.q}"` : "All Products"}
            </h1>
            <p className="mt-1.5 text-xs text-[var(--sf-muted)]">
              {filtered.length} {filtered.length === 1 ? "item" : "items"}
              {term || activeCategory ? " matching your selection" : ""}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-4 text-[11px] uppercase tracking-[0.12em]">
            <span className="text-[var(--sf-muted)]">Sort:</span>
            {[
              { key: "newest", label: "Newest" },
              { key: "price-asc", label: "Price: Low–High" },
              { key: "price-desc", label: "Price: High–Low" },
            ].map((option) => (
              <Link
                key={option.key}
                href={buildHref({ sort: option.key })}
                className={
                  sort === option.key
                    ? "text-[var(--sf-ink)] underline underline-offset-4"
                    : "text-[var(--sf-muted)] hover:text-[var(--sf-ink)]"
                }
              >
                {option.label}
              </Link>
            ))}
          </div>
        </div>
      </div>

      {/* Category Filter Strip */}
      <div className="flex flex-wrap items-center gap-2">
        <Link
          href={buildHref({ category: null })}
          className={`border px-4 py-2 text-[11px] uppercase tracking-[0.12em] transition-colors ${
            !activeCategory
              ? "border-[var(--sf-ink)] bg-[var(--sf-ink)] text-white"
              : "border-[var(--sf-border)] bg-[var(--sf-surface)] text-[var(--sf-ink-soft)] hover:border-[var(--sf-ink)]"
          }`}
        >
          All
        </Link>
        {categories.map((category) => (
          <Link
            key={category.slug}
            href={buildHref({ category: category.slug })}
            className={`border px-4 py-2 text-[11px] uppercase tracking-[0.12em] transition-colors ${
              activeCategory?.id === category.id
                ? "border-[var(--sf-ink)] bg-[var(--sf-ink)] text-white"
                : "border-[var(--sf-border)] bg-[var(--sf-surface)] text-[var(--sf-ink-soft)] hover:border-[var(--sf-ink)]"
            }`}
          >
            {category.name}
          </Link>
        ))}
        {(activeCategory || term) && (
          <Link
            href="/products"
            className="ml-auto text-[11px] uppercase tracking-[0.12em] text-[var(--sf-muted)] underline underline-offset-4 hover:text-[var(--sf-ink)]"
          >
            Reset filters
          </Link>
        )}
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          title="No products found"
          description="Try clearing your search or selecting a different category."
          action={
            <Link
              href="/products"
              className="inline-flex h-10 items-center bg-[var(--sf-accent)] px-6 text-xs uppercase tracking-[0.12em] text-white hover:bg-[var(--sf-accent-hover)]"
            >
              View all products
            </Link>
          }
        />
      ) : (
        <div className="grid gap-x-6 gap-y-10 sm:grid-cols-2 lg:grid-cols-4">
          {filtered.map((product) => (
            <ProductCard key={product.id} product={product} />
          ))}
        </div>
      )}
    </div>
  );
}
