import type { ReactNode } from "react";
import Link from "next/link";
import { SiteHeader } from "@/features/storefront/site-header";
import { getStorefrontShell, listActiveCategories } from "@/server/storefront/data";

export const dynamic = "force-dynamic";

export default async function ShopLayout({ children }: Readonly<{ children: ReactNode }>) {
  const [shell, categories] = await Promise.all([getStorefrontShell(), listActiveCategories()]);
  return (
    <div className="flex min-h-screen flex-col bg-app">
      <SiteHeader storeName={shell.storeName} categories={categories.map((category) => ({ name: category.name, slug: category.slug }))} />
      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-10 sm:px-6 lg:px-8">{children}</main>
      <footer className="border-t border-line bg-surface">
        <div className="mx-auto grid max-w-7xl gap-8 px-4 py-12 sm:grid-cols-2 sm:px-6 lg:grid-cols-4 lg:px-8">
          <div>
            <p className="text-sm font-semibold text-ink">{shell.storeName}</p>
            <p className="mt-2 max-w-xs text-xs leading-5 text-muted">Considered essentials for everyday life. Priced in {shell.currency}. Orders are confirmed by our team with a personal quotation.</p>
          </div>
          <div className="text-xs text-muted"><p className="mb-2 font-semibold uppercase tracking-wide text-ink-soft">Shop</p><ul className="space-y-1.5">{categories.slice(0, 5).map((category) => <li key={category.slug}><Link className="hover:text-ink" href={`/products?category=${category.slug}`}>{category.name}</Link></li>)}</ul></div>
          <div className="text-xs text-muted"><p className="mb-2 font-semibold uppercase tracking-wide text-ink-soft">Company</p><ul className="space-y-1.5"><li><Link className="hover:text-ink" href="/p/about">About</Link></li><li><Link className="hover:text-ink" href="/blogs">Journal</Link></li><li><Link className="hover:text-ink" href="/collections">Collections</Link></li></ul></div>
          <div className="text-xs text-muted"><p className="mb-2 font-semibold uppercase tracking-wide text-ink-soft">Support</p><ul className="space-y-1.5"><li><Link className="hover:text-ink" href="/cart">Request a quotation</Link></li><li>Email: hello@bemotion.store</li><li>Mon–Sat · 9:00–18:00 {shell.timeZone.split("/").pop()?.replaceAll("_", " ")}</li></ul></div>
        </div>
        <div className="border-t border-line py-5 text-center text-[11px] text-muted">© {new Date().getFullYear()} {shell.storeName}. Internal demo storefront running on live Firebase data.</div>
      </footer>
    </div>
  );
}
