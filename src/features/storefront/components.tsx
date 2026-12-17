import Link from "next/link";
import type { ReactNode } from "react";
import type { StorefrontBlogSummary, StorefrontProduct } from "@/features/storefront/types";

function formatMoney(minor: number, currency = "INR") {
  return new Intl.NumberFormat("en-IN", { style: "currency", currency, maximumFractionDigits: 2 }).format(minor / 100);
}

export function SectionHeader({
  eyebrow,
  title,
  href,
  cta = "View all",
}: {
  eyebrow?: string;
  title: string;
  href?: string;
  cta?: string;
}) {
  return (
    <div className="mb-8 flex items-end justify-between gap-4 border-b border-[var(--sf-border)] pb-4">
      <div>
        {eyebrow && (
          <p className="text-[11px] uppercase tracking-[0.16em] text-[var(--sf-muted)]">{eyebrow}</p>
        )}
        <h2 className="mt-1 text-2xl font-light tracking-tight text-[var(--sf-ink)] sm:text-3xl">{title}</h2>
      </div>
      {href && (
        <Link
          href={href}
          className="text-xs uppercase tracking-[0.12em] text-[var(--sf-ink)] underline underline-offset-4 transition-colors hover:text-[var(--sf-muted)]"
        >
          {cta}
        </Link>
      )}
    </div>
  );
}

export function ProductCard({ product }: { product: StorefrontProduct }) {
  const image = product.images[0] ?? product.variants.find((v) => v.imageUrl)?.imageUrl;
  const secondaryImage = product.images[1];
  const price = product.priceMinor;
  const mrp = product.variants.find((v) => v.sellingPriceMinor === price)?.mrpMinor ?? 0;
  const hasDiscount = mrp > price;

  return (
    <Link href={`/products/${product.slug}`} className="group block">
      <div className="relative aspect-[3/4] overflow-hidden bg-[var(--sf-surface-alt)]">
        {image ? (
          <>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={typeof image === "string" ? image : image.url}
              alt={typeof image === "string" ? product.name : image.alt || product.name}
              className={`h-full w-full object-cover transition-all duration-500 ${
                secondaryImage ? "group-hover:opacity-0" : "group-hover:scale-[1.03]"
              }`}
            />
            {secondaryImage && (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={secondaryImage.url}
                alt={secondaryImage.alt || product.name}
                className="absolute inset-0 h-full w-full object-cover opacity-0 transition-opacity duration-500 group-hover:opacity-100"
              />
            )}
          </>
        ) : (
          <div className="grid h-full place-items-center text-[11px] uppercase tracking-[0.14em] text-[var(--sf-muted)]">
            No image
          </div>
        )}
      </div>
      <div className="mt-3 space-y-1">
        <div className="flex items-start justify-between gap-3">
          <h3 className="text-sm font-normal text-[var(--sf-ink)] transition-colors group-hover:text-[var(--sf-muted)]">
            {product.name}
          </h3>
          <div className="shrink-0 text-right text-sm text-[var(--sf-ink)]">
            <span>{formatMoney(price, product.currency)}</span>
            {hasDiscount && (
              <span className="ml-2 text-xs text-[var(--sf-muted)] line-through">
                {formatMoney(mrp, product.currency)}
              </span>
            )}
          </div>
        </div>
        {product.variants.length > 1 && (
          <p className="text-[11px] tracking-[0.04em] text-[var(--sf-muted)]">
            {product.variants.length} options
          </p>
        )}
      </div>
    </Link>
  );
}

export function Breadcrumbs({ items }: { items: { label: string; href?: string }[] }) {
  return (
    <nav aria-label="Breadcrumb" className="mb-6 flex flex-wrap items-center gap-2 text-[11px] uppercase tracking-[0.12em] text-[var(--sf-muted)]">
      {items.map((item, idx) => (
        <span key={item.label} className="flex items-center gap-2">
          {idx > 0 && <span>/</span>}
          {item.href ? (
            <Link href={item.href} className="transition-colors hover:text-[var(--sf-ink)]">
              {item.label}
            </Link>
          ) : (
            <span className="text-[var(--sf-ink)]">{item.label}</span>
          )}
        </span>
      ))}
    </nav>
  );
}

export function EmptyState({
  title,
  description,
  action,
}: {
  title: string;
  description: string;
  action?: ReactNode;
}) {
  return (
    <div className="border border-[var(--sf-border)] bg-[var(--sf-surface)] px-6 py-16 text-center">
      <p className="text-base font-normal text-[var(--sf-ink)]">{title}</p>
      <p className="mx-auto mt-2 max-w-md text-xs leading-6 text-[var(--sf-muted)]">{description}</p>
      {action && <div className="mt-6">{action}</div>}
    </div>
  );
}

export function ProductGrid({ products }: { products: StorefrontProduct[] }) {
  if (products.length === 0) {
    return (
      <EmptyState
        title="No products found"
        description="Nothing published here yet. Check back soon."
      />
    );
  }
  return (
    <div className="grid gap-x-6 gap-y-10 sm:grid-cols-2 lg:grid-cols-4">
      {products.map((product) => (
        <ProductCard key={product.id} product={product} />
      ))}
    </div>
  );
}

export function BlogCard({ post }: { post: StorefrontBlogSummary }) {
  return (
    <Link href={`/blogs/${post.slug}`} className="group block border-t border-[var(--sf-border)] pt-5">
      <p className="text-[11px] uppercase tracking-[0.14em] text-[var(--sf-muted)]">{post.category || "Journal"}</p>
      <h3 className="mt-2 text-base font-normal text-[var(--sf-ink)] group-hover:text-[var(--sf-muted)]">
        {post.title}
      </h3>
      {post.excerpt && (
        <p className="mt-2 line-clamp-2 text-xs leading-6 text-[var(--sf-ink-soft)]">{post.excerpt}</p>
      )}
    </Link>
  );
}
