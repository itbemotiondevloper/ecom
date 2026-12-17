import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { PageHeader } from "@/components/ui/page-header";
import { ProductGrid, SectionHeader } from "@/features/storefront/components";
import { ProductBuyPanel } from "@/features/storefront/cart";
import { getProductBySlug, getRelatedProducts } from "@/server/storefront/data";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const found = await getProductBySlug(slug);
  return found ? { title: found.product.name, description: found.product.shortDescription || found.product.name } : { title: "Product" };
}

export default async function ProductDetailPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const found = await getProductBySlug(slug);
  if (!found) notFound();
  const { product, categoryNames } = found;
  const related = await getRelatedProducts(product);
  const gallery = product.images.length > 0 ? product.images : [{ url: "", alt: product.name }];
  return (
    <div className="space-y-14">
      <PageHeader eyebrow={categoryNames.map((category) => category.name).join(" · ") || "Catalogue"} title={product.name} description={product.shortDescription} />
      <div className="grid gap-10 lg:grid-cols-2">
        <div className="space-y-4">
          <div className="aspect-square overflow-hidden rounded-3xl border border-line bg-surface-3">
            {gallery[0].url ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={gallery[0].url} alt={gallery[0].alt || product.name} className="h-full w-full object-cover" />
            ) : <div className="grid h-full w-full place-items-center bg-gradient-to-br from-brand-soft via-surface-3 to-surface-2 text-2xl font-semibold text-brand-ink">{product.name.slice(0, 2).toUpperCase()}</div>}
          </div>
          {gallery.length > 1 && (
            <div className="grid grid-cols-4 gap-3">
              {gallery.slice(0, 8).map((image, index) => (
                <div key={index} className="aspect-square overflow-hidden rounded-xl border border-line bg-surface-3">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={image.url} alt={image.alt || product.name} className="h-full w-full object-cover" />
                </div>
              ))}
            </div>
          )}
        </div>
        <div className="space-y-7">
          <ProductBuyPanel product={{ id: product.id, name: product.name, slug: product.slug, currency: product.currency, image: product.image, variants: product.variants, options: product.options }} />
          {product.description && (
            <div className="rounded-2xl border border-line bg-surface p-5">
              <h2 className="text-sm font-semibold text-ink">Description</h2>
              <p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-ink-soft">{product.description}</p>
            </div>
          )}
          {Object.keys(product.specifications).length > 0 && (
            <div className="rounded-2xl border border-line bg-surface p-5">
              <h2 className="text-sm font-semibold text-ink">Specifications</h2>
              <dl className="mt-3 grid gap-2 sm:grid-cols-2">
                {Object.entries(product.specifications).map(([key, value]) => (
                  <div key={key} className="rounded-lg bg-surface-2 px-3 py-2"><dt className="text-[11px] uppercase tracking-wide text-muted">{key.replaceAll("_", " ")}</dt><dd className="mt-0.5 text-sm text-ink">{Array.isArray(value) ? value.join(", ") : String(value)}</dd></div>
                ))}
              </dl>
            </div>
          )}
          {product.tags.length > 0 && (
            <div className="flex flex-wrap gap-2">{product.tags.map((tag) => <span key={tag} className="rounded-full border border-line bg-surface-2 px-3 py-1 text-xs text-muted">{tag}</span>)}</div>
          )}
        </div>
      </div>
      {related.length > 0 && (
        <section>
          <SectionHeader eyebrow="You may also like" title="Related products" />
          <ProductGrid products={related} />
        </section>
      )}
    </div>
  );
}
