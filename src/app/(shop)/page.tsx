import Link from "next/link";
import { ArrowRight, Sparkles, Truck, ShieldCheck, Headphones } from "lucide-react";
import { SectionHeader, ProductGrid, RatingStars } from "@/features/storefront/components";
import { getStorefrontHome } from "@/server/storefront/data";
import { Badge } from "@/components/ui/badge";

export const dynamic = "force-dynamic";

const fallbackHighlights = [
  { icon: Truck, title: "Free delivery over ₹999", description: "Dispatched within 48 hours across India." },
  { icon: ShieldCheck, title: "2-year warranty", description: "Repair or replace, no questions asked." },
  { icon: Sparkles, title: "Small-batch quality", description: "Materials chosen to age gracefully." },
  { icon: Headphones, title: "Human support", description: "Talk to the team, not a bot." },
];

export default async function StorefrontHomePage() {
  const home = await getStorefrontHome();
  const hero = home.hero;
  return (
    <div className="space-y-16">
      <section className="relative overflow-hidden rounded-3xl border border-line bg-slate-950 text-white">
        {hero?.imageUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={hero.imageUrl} alt={hero.heading} className="absolute inset-0 h-full w-full object-cover opacity-45" />
        ) : <div className="absolute inset-0 bg-[radial-gradient(60%_60%_at_70%_20%,rgba(99,102,241,0.35),transparent),radial-gradient(50%_50%_at_15%_85%,rgba(56,189,248,0.25),transparent)]" />}
        <div className="relative grid gap-10 px-6 py-16 sm:px-10 lg:grid-cols-[1.1fr_0.9fr] lg:py-24">
          <div className="max-w-xl">
            <Badge variant="brand">{hero?.subheading || "New season"}</Badge>
            <h1 className="mt-4 text-4xl font-semibold leading-[1.1] tracking-tight sm:text-5xl">{hero?.heading || `${home.shell.storeName} essentials, built to last.`}</h1>
            <p className="mt-5 max-w-md text-base leading-7 text-slate-300">{hero?.description || "A compact catalogue of thoughtfully made products. Browse the shop, build a cart, and our team confirms your order with a personal quotation."}</p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link href={hero?.ctaUrl || "/products"} className="inline-flex items-center gap-2 rounded-xl bg-white px-5 py-3 text-sm font-semibold text-slate-950 transition hover:bg-slate-200">{hero?.ctaText || "Shop the catalogue"} <ArrowRight className="size-4" /></Link>
              <Link href="/collections" className="inline-flex items-center gap-2 rounded-xl border border-white/25 px-5 py-3 text-sm font-semibold text-white transition hover:bg-white/10">Explore collections</Link>
            </div>
          </div>
          <div className="grid content-center gap-3 sm:grid-cols-2">
            {(home.features.length > 0 ? home.features.map((feature) => ({ icon: Sparkles, title: feature.title, description: feature.description })) : fallbackHighlights).map(({ icon: Icon, title, description }) => (
              <div key={title} className="rounded-2xl border border-white/15 bg-white/5 p-4 backdrop-blur">
                <Icon className="size-5 text-indigo-300" />
                <p className="mt-3 text-sm font-semibold">{title}</p>
                <p className="mt-1 text-xs leading-5 text-slate-300">{description}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {home.categories.length > 0 && (
        <section>
          <SectionHeader eyebrow="Browse" title="Shop by category" href="/products" cta="All products" />
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {home.categories.map((category) => (
              <Link key={category.slug} href={`/products?category=${category.slug}`} className="group flex items-center justify-between rounded-2xl border border-line bg-surface p-5 transition hover:border-brand hover:shadow-pop">
                <div><p className="font-medium text-ink">{category.name}</p><p className="mt-1 line-clamp-1 text-xs text-muted">{category.description || "Curated for the season."}</p></div>
                <ArrowRight className="size-4 text-muted transition group-hover:translate-x-0.5 group-hover:text-brand" />
              </Link>
            ))}
          </div>
        </section>
      )}

      <section>
        <SectionHeader eyebrow="Fresh in" title="New arrivals" description="The latest additions to the catalogue." href="/products" cta="View all" />
        <ProductGrid products={home.newArrivals} />
      </section>

      {home.collections.length > 0 && (
        <section>
          <SectionHeader eyebrow="Merchandising" title="Featured collections" href="/collections" cta="All collections" />
          <div className="grid gap-5 md:grid-cols-3">
            {home.collections.map((collection) => (
              <Link key={collection.slug} href={`/collections/${collection.slug}`} className="group relative flex min-h-44 flex-col justify-end overflow-hidden rounded-2xl border border-line bg-surface-3 p-6 transition hover:shadow-pop">
                <div className="absolute inset-0 bg-gradient-to-t from-slate-950/70 via-slate-950/10 to-transparent" />
                <div className="relative">
                  {collection.featured && <Badge variant="brand">Featured</Badge>}
                  <h3 className="mt-2 text-lg font-semibold text-white">{collection.name}</h3>
                  <p className="mt-1 line-clamp-2 text-xs text-slate-200">{collection.description || "Hand-picked favourites."}</p>
                  <span className="mt-3 inline-flex items-center gap-1 text-xs font-medium text-white">Browse <ArrowRight className="size-3.5" /></span>
                </div>
              </Link>
            ))}
          </div>
        </section>
      )}

      {home.featured.length > 0 && (
        <section>
          <SectionHeader eyebrow="Editor's picks" title="Featured products" />
          <ProductGrid products={home.featured} />
        </section>
      )}

      {home.testimonials.length > 0 && (
        <section>
          <SectionHeader eyebrow="Social proof" title="What customers say" />
          <div className="grid gap-5 md:grid-cols-3">
            {home.testimonials.slice(0, 3).map((testimonial) => (
              <figure key={testimonial.personName} className="rounded-2xl border border-line bg-surface p-6">
                <RatingStars rating={testimonial.rating} />
                <blockquote className="mt-4 text-sm leading-6 text-ink-soft">“{testimonial.quote}”</blockquote>
                <figcaption className="mt-4 text-xs text-muted"><span className="font-semibold text-ink">{testimonial.personName}</span> · {testimonial.roleOrCompany}</figcaption>
              </figure>
            ))}
          </div>
        </section>
      )}

      {home.posts.length > 0 && (
        <section>
          <SectionHeader eyebrow="Journal" title="From the blog" href="/blogs" cta="All articles" />
          <div className="grid gap-5 md:grid-cols-3">
            {home.posts.map((post) => (
              <Link key={post.slug} href={`/blogs/${post.slug}`} className="rounded-2xl border border-line bg-surface p-6 transition hover:border-brand hover:shadow-pop">
                <p className="text-[11px] uppercase tracking-wide text-muted">{post.category || "Journal"} · {new Date(post.publishedAt).toLocaleDateString(undefined, { day: "2-digit", month: "short", year: "numeric" })}</p>
                <h3 className="mt-2 font-medium leading-snug text-ink">{post.title}</h3>
                <p className="mt-2 line-clamp-2 text-xs leading-5 text-muted">{post.excerpt}</p>
              </Link>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
