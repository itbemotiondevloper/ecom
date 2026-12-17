import type { Metadata } from "next";
import type { ReactNode } from "react";
import Link from "next/link";
import { SiteHeader } from "@/features/storefront/site-header";
import { getStorefrontShell, listActiveCategories } from "@/server/storefront/data";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: { default: "BeMotion Store", template: "%s — BeMotion Store" },
  description: "Considered essentials for everyday life.",
};

export default async function ShopLayout({ children }: Readonly<{ children: ReactNode }>) {
  const [shell, categories] = await Promise.all([getStorefrontShell(), listActiveCategories()]);
  const storeName = shell.storeName || "BeMotion";

  return (
    <div className="storefront-theme flex min-h-screen flex-col bg-[var(--sf-bg)] text-[var(--sf-ink)]">
      <SiteHeader storeName={storeName} categories={categories.map((c) => ({ name: c.name, slug: c.slug }))} />
      <main className="mx-auto w-full max-w-[1440px] flex-1 px-4 py-8 sm:px-8 lg:px-12">{children}</main>
      <footer className="border-t border-[var(--sf-border)] bg-[var(--sf-surface-alt)]">
        <div className="mx-auto grid max-w-[1440px] gap-10 px-4 py-14 sm:grid-cols-2 sm:px-8 lg:grid-cols-4 lg:px-12">
          <div>
            <p className="text-sm font-medium uppercase tracking-[0.18em] text-[var(--sf-ink)]">{storeName}</p>
            <p className="mt-3 max-w-xs text-xs leading-6 text-[var(--sf-muted)]">
              Considered essentials for everyday life. Priced in {shell.currency}.
            </p>
          </div>
          <div className="text-xs text-[var(--sf-muted)]">
            <p className="mb-3 text-[11px] font-medium uppercase tracking-[0.14em] text-[var(--sf-ink)]">Shop</p>
            <ul className="space-y-2">
              <li><Link className="transition-colors hover:text-[var(--sf-ink)]" href="/products">All Products</Link></li>
              {categories.slice(0, 5).map((category) => (
                <li key={category.slug}>
                  <Link className="transition-colors hover:text-[var(--sf-ink)]" href={`/products?category=${category.slug}`}>{category.name}</Link>
                </li>
              ))}
            </ul>
          </div>
          <div className="text-xs text-[var(--sf-muted)]">
            <p className="mb-3 text-[11px] font-medium uppercase tracking-[0.14em] text-[var(--sf-ink)]">Editorial</p>
            <ul className="space-y-2">
              <li><Link className="transition-colors hover:text-[var(--sf-ink)]" href="/collections">Collections</Link></li>
              <li><Link className="transition-colors hover:text-[var(--sf-ink)]" href="/blogs">Journal</Link></li>
              <li><Link className="transition-colors hover:text-[var(--sf-ink)]" href="/p/about">About</Link></li>
            </ul>
          </div>
          <div className="text-xs text-[var(--sf-muted)]">
            <p className="mb-3 text-[11px] font-medium uppercase tracking-[0.14em] text-[var(--sf-ink)]">Customer Care</p>
            <ul className="space-y-2">
              <li><Link className="transition-colors hover:text-[var(--sf-ink)]" href="/cart">Shopping Bag</Link></li>
              <li>Email: hello@bemotion.store</li>
              <li>Mon–Sat · 9:00–18:00 {shell.timeZone.split("/").pop()?.replaceAll("_", " ")}</li>
            </ul>
          </div>
        </div>
        <div className="border-t border-[var(--sf-border)] py-5 text-center text-[11px] tracking-[0.06em] text-[var(--sf-muted)]">
          © {new Date().getFullYear()} {storeName}. All rights reserved.
        </div>
      </footer>
    </div>
  );
}
