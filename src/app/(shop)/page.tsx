import type { Metadata } from "next";
import Link from "next/link";
import { ProductCard, SectionHeader } from "@/features/storefront/components";
import { getStorefrontHome } from "@/server/storefront/data";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "BeMotion Store — Considered Everyday Essentials",
};

export default async function HomePage() {
  const data = await getStorefrontHome();
  const hero = data.hero;
  const heroTitle = hero?.heading || "Considered essentials for everyday life.";
  const heroSubtitle = hero?.subheading || "Thoughtful silhouettes, natural fabrics, and enduring construction.";
  const heroCtaLabel = hero?.ctaText || "Explore Collection";
  const heroCtaHref = hero?.ctaUrl || "/products";

  return (
    <div className="space-y-20 pb-12">
      {/* Editorial Split Hero */}
      <section className="grid overflow-hidden border border-[var(--sf-border)] bg-[var(--sf-surface)] lg:grid-cols-12">
        <div className="flex flex-col justify-between p-8 sm:p-12 lg:col-span-5 lg:p-14">
          <div className="flex items-center justify-between text-[11px] uppercase tracking-[0.16em] text-[var(--sf-muted)]">
            <span>{data.shell.storeName}</span>
            <span>{new Date().getFullYear()}</span>
          </div>
          <div className="my-12 space-y-5">
            <h1 className="text-3xl font-light leading-[1.15] tracking-tight text-[var(--sf-ink)] sm:text-4xl lg:text-[42px]">
              {heroTitle}
            </h1>
            <p className="max-w-sm text-sm leading-6 text-[var(--sf-ink-soft)]">{heroSubtitle}</p>
            <div className="pt-2">
              <Link
                href={heroCtaHref}
                className="inline-flex h-11 items-center justify-center bg-[var(--sf-accent)] px-7 text-xs uppercase tracking-[0.14em] text-white transition-colors hover:bg-[var(--sf-accent-hover)]"
              >
                {heroCtaLabel}
              </Link>
            </div>
          </div>
          <div className="flex items-center gap-6 border-t border-[var(--sf-border)] pt-5 text-[11px] uppercase tracking-[0.12em] text-[var(--sf-muted)]">
            <Link href="/products" className="hover:text-[var(--sf-ink)]">All Products</Link>
            <Link href="/collections" className="hover:text-[var(--sf-ink)]">Collections</Link>
            <Link href="/blogs" className="hover:text-[var(--sf-ink)]">Journal</Link>
          </div>
        </div>
        <div className="relative min-h-[340px] bg-[var(--sf-surface-alt)] lg:col-span-7 lg:min-h-[540px]">
          {hero?.imageUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={hero.imageUrl}
              alt={heroTitle}
              className="h-full w-full object-cover"
            />
          ) : data.featured[0]?.images[0] ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={data.featured[0].images[0].url}
              alt={data.featured[0].name}
              className="h-full w-full object-cover"
            />
          ) : (
            <div className="grid h-full place-items-center p-12 text-center">
              <p className="text-xs uppercase tracking-[0.2em] text-[var(--sf-muted)]">
                {data.shell.storeName} · Seasonal Edit
              </p>
            </div>
          )}
        </div>
      </section>

      {/* Shop by Category */}
      {data.categories.length > 0 && (
        <section>
          <SectionHeader eyebrow="Departments" title="Shop by category" href="/products" cta="All products" />
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {data.categories.slice(0, 4).map((category) => (
              <Link key={category.id} href={`/products?category=${category.slug}`} className="group block">
                <div className="aspect-[4/5] overflow-hidden bg-[var(--sf-surface-alt)]">
                  {category.image ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={category.image}
                      alt={category.name}
                      className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.03]"
                    />
                  ) : (
                    <div className="grid h-full place-items-center text-[11px] uppercase tracking-[0.16em] text-[var(--sf-muted)]">
                      {category.name}
                    </div>
                  )}
                </div>
                <p className="mt-3 text-xs uppercase tracking-[0.14em] text-[var(--sf-ink)] group-hover:text-[var(--sf-muted)]">
                  {category.name}
                </p>
              </Link>
            ))}
          </div>
        </section>
      )}

      {/* New Arrivals */}
      {data.newArrivals.length > 0 && (
        <section>
          <SectionHeader eyebrow="Latest" title="New arrivals" href="/products" cta="Shop all" />
          <div className="grid gap-x-6 gap-y-10 sm:grid-cols-2 lg:grid-cols-4">
            {data.newArrivals.slice(0, 8).map((product) => (
              <ProductCard key={product.id} product={product} />
            ))}
          </div>
        </section>
      )}

      {/* Featured Products */}
      {data.featured.length > 0 && (
        <section>
          <SectionHeader eyebrow="Curated" title="Featured pieces" href="/products" cta="Explore" />
          <div className="grid gap-x-6 gap-y-10 sm:grid-cols-2 lg:grid-cols-4">
            {data.featured.slice(0, 4).map((product) => (
              <ProductCard key={product.id} product={product} />
            ))}
          </div>
        </section>
      )}

      {/* Journal */}
      {data.posts.length > 0 && (
        <section>
          <SectionHeader eyebrow="Editorial" title="From the journal" href="/blogs" cta="Read all" />
          <div className="grid gap-8 md:grid-cols-3">
            {data.posts.slice(0, 3).map((post) => (
              <Link key={post.id} href={`/blogs/${post.slug}`} className="group block border-t border-[var(--sf-border)] pt-5">
                <p className="text-[11px] uppercase tracking-[0.14em] text-[var(--sf-muted)]">{post.category || "Journal"}</p>
                <h3 className="mt-2 text-base font-normal text-[var(--sf-ink)] group-hover:text-[var(--sf-muted)]">
                  {post.title}
                </h3>
                {post.excerpt && (
                  <p className="mt-2 line-clamp-2 text-xs leading-6 text-[var(--sf-ink-soft)]">{post.excerpt}</p>
                )}
              </Link>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
