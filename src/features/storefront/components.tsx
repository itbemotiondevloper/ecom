import Link from "next/link";
import { ArrowRight, Star } from "lucide-react";
import type { StorefrontBlogSummary, StorefrontProduct } from "@/features/storefront/types";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

export function formatMoney(currency: string, minor: number): string {
  try {
    return new Intl.NumberFormat("en-IN", { style: "currency", currency, maximumFractionDigits: 0 }).format(minor / 100);
  } catch {
    return `${currency} ${(minor / 100).toFixed(0)}`;
  }
}

export function SectionHeader({ eyebrow, title, description, href, cta }: { eyebrow: string; title: string; description?: string; href?: string; cta?: string }) {
  return (
    <div className="mb-7 flex flex-wrap items-end justify-between gap-4">
      <div>
        <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-brand">{eyebrow}</p>
        <h2 className="mt-1.5 text-2xl font-semibold tracking-tight text-ink sm:text-3xl">{title}</h2>
        {description && <p className="mt-2 max-w-xl text-sm leading-6 text-ink-soft">{description}</p>}
      </div>
      {href && cta && (
        <Link href={href} className="inline-flex items-center gap-1.5 rounded-lg border border-line bg-surface px-3.5 py-2 text-sm font-medium text-ink transition hover:border-brand hover:text-brand">
          {cta} <ArrowRight className="size-4" />
        </Link>
      )}
    </div>
  );
}

export function ProductCard({ product }: { product: Pick<StorefrontProduct, "name" | "slug" | "image" | "priceMinor" | "compareAtMinor" | "currency" | "shortDescription" | "featured"> }) {
  const discount = product.compareAtMinor && product.compareAtMinor > product.priceMinor ? Math.round(((product.compareAtMinor - product.priceMinor) / product.compareAtMinor) * 100) : 0;
  return (
    <Link href={`/products/${product.slug}`} className="group flex flex-col overflow-hidden rounded-2xl border border-line bg-surface transition hover:-translate-y-0.5 hover:border-brand/40 hover:shadow-pop">
      <div className="relative aspect-[4/3] overflow-hidden bg-surface-3">
        {product.image ? (
          // Remote storefront imagery comes from Cloudinary URLs outside the Next image loader.
          // eslint-disable-next-line @next/next/no-img-element
          <img src={product.image} alt={product.name} className="h-full w-full object-cover transition duration-500 group-hover:scale-[1.03]" />
        ) : (
          <div className="grid h-full w-full place-items-center bg-gradient-to-br from-brand-soft via-surface-3 to-surface-2 text-lg font-semibold text-brand-ink">{product.name.slice(0, 2).toUpperCase()}</div>
        )}
        <div className="absolute left-3 top-3 flex gap-1.5">
          {product.featured && <Badge variant="brand">Featured</Badge>}
          {discount > 0 && <Badge variant="danger">{discount}% off</Badge>}
        </div>
      </div>
      <div className="flex flex-1 flex-col gap-1.5 p-4">
        <h3 className="line-clamp-1 font-medium text-ink">{product.name}</h3>
        <p className="line-clamp-2 min-h-[2.4rem] text-xs leading-5 text-muted">{product.shortDescription || "Thoughtfully crafted for everyday use."}</p>
        <div className="mt-auto flex items-baseline gap-2 pt-2">
          <span className="text-base font-semibold tabular-nums text-ink">{formatMoney(product.currency, product.priceMinor)}</span>
          {product.compareAtMinor && product.compareAtMinor > product.priceMinor && <span className="text-xs tabular-nums text-muted line-through">{formatMoney(product.currency, product.compareAtMinor)}</span>}
        </div>
      </div>
    </Link>
  );
}

export function ProductGrid({ products, className }: { products: StorefrontProduct[]; className?: string }) {
  if (products.length === 0) {
    return <div className="rounded-2xl border border-dashed border-line bg-surface p-12 text-center text-sm text-muted">Nothing published here yet. Check back soon.</div>;
  }
  return <div className={cn("grid gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4", className)}>{products.map((product) => <ProductCard key={product.id} product={product} />)}</div>;
}

export function BlogCard({ post }: { post: StorefrontBlogSummary }) {
  return (
    <Link href={`/blogs/${post.slug}`} className="flex flex-col overflow-hidden rounded-2xl border border-line bg-surface transition hover:-translate-y-0.5 hover:shadow-pop">
      <div className="aspect-[16/9] overflow-hidden bg-surface-3">
        {post.coverImageUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={post.coverImageUrl} alt={post.title} className="h-full w-full object-cover" />
        ) : <div className="h-full w-full bg-gradient-to-br from-brand-soft to-surface-2" />}
      </div>
      <div className="flex flex-1 flex-col gap-2 p-5">
        <div className="flex items-center gap-2 text-[11px] uppercase tracking-wide text-muted"><span>{post.category || "Journal"}</span><span aria-hidden>·</span><span>{new Date(post.publishedAt).toLocaleDateString(undefined, { day: "2-digit", month: "short", year: "numeric" })}</span></div>
        <h3 className="font-medium leading-snug text-ink">{post.title}</h3>
        <p className="line-clamp-2 text-xs leading-5 text-muted">{post.excerpt}</p>
        <span className="mt-auto pt-3 text-xs font-medium text-brand">Read article →</span>
      </div>
    </Link>
  );
}

export function RatingStars({ rating }: { rating: number }) {
  return <span className="inline-flex items-center gap-0.5 text-warning">{Array.from({ length: 5 }).map((_, index) => <Star key={index} className={cn("size-3.5", index < rating ? "fill-current" : "opacity-30")} />)}</span>;
}
