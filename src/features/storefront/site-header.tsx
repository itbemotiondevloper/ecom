"use client";

import Link from "next/link";
import { useState } from "react";
import { Menu, Search, X } from "lucide-react";
import { CartBadge } from "@/features/storefront/cart";

export function SiteHeader({ storeName, categories }: { storeName: string; categories: { name: string; slug: string }[] }) {
  const [open, setOpen] = useState(false);
  const links = [
    { href: "/products", label: "Shop" },
    { href: "/collections", label: "Collections" },
    { href: "/blogs", label: "Journal" },
    { href: "/p/about", label: "About" },
  ];
  return (
    <header className="sticky top-0 z-40 border-b border-line bg-surface/90 backdrop-blur">
      <div className="mx-auto flex h-16 max-w-7xl items-center gap-4 px-4 sm:px-6 lg:px-8">
        <Link href="/" className="flex items-center gap-2.5">
          <span className="grid size-9 place-items-center rounded-xl bg-brand text-sm font-bold text-white">B</span>
          <span className="hidden text-base font-semibold tracking-tight text-ink sm:block">{storeName}</span>
        </Link>
        <nav className="hidden items-center gap-1 md:flex">
          {links.map((link) => <Link key={link.href} href={link.href} className="rounded-lg px-3 py-2 text-sm text-ink-soft transition hover:bg-surface-2 hover:text-ink">{link.label}</Link>)}
        </nav>
        <form action="/products" className="ml-auto hidden w-56 items-center gap-2 rounded-lg border border-line bg-surface-2 px-3 py-1.5 lg:flex">
          <Search className="size-4 text-muted" />
          <input name="q" placeholder="Search products…" className="w-full bg-transparent text-sm text-ink outline-none placeholder:text-muted" aria-label="Search products" />
        </form>
        <Link href="/cart" aria-label="View cart" className="ml-auto lg:ml-0"><CartBadge /></Link>
        <button type="button" className="grid size-9 place-items-center rounded-lg border border-line text-ink md:hidden" aria-label="Toggle menu" onClick={() => setOpen((value) => !value)}>{open ? <X className="size-4" /> : <Menu className="size-4" />}</button>
      </div>
      {open && (
        <div className="border-t border-line bg-surface px-4 py-3 md:hidden">
          <nav className="grid gap-1">
            {links.map((link) => <Link key={link.href} href={link.href} onClick={() => setOpen(false)} className="rounded-lg px-3 py-2 text-sm text-ink-soft hover:bg-surface-2">{link.label}</Link>)}
            {categories.slice(0, 5).map((category) => <Link key={category.slug} href={`/products?category=${category.slug}`} onClick={() => setOpen(false)} className="rounded-lg px-3 py-2 text-xs text-muted hover:bg-surface-2">{category.name}</Link>)}
          </nav>
          <form action="/products" className="mt-3 flex items-center gap-2 rounded-lg border border-line bg-surface-2 px-3 py-2">
            <Search className="size-4 text-muted" />
            <input name="q" placeholder="Search products…" className="w-full bg-transparent text-sm text-ink outline-none placeholder:text-muted" aria-label="Search products" />
          </form>
        </div>
      )}
    </header>
  );
}
