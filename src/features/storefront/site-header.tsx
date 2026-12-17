"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Menu, Search, ShoppingBag, X } from "lucide-react";
import { readCart } from "@/features/storefront/cart";

const CART_EVENT = "bemotion:cart-updated";

export function SiteHeader({
  storeName,
  categories,
}: {
  storeName: string;
  categories: { name: string; slug: string }[];
}) {
  const pathname = usePathname();
  const router = useRouter();
  const [count, setCount] = useState(0);
  const [searchOpen, setSearchOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [mobileOpen, setMobileOpen] = useState(false);

  useEffect(() => {
    const sync = () => setCount(readCart().reduce((sum, item) => sum + item.quantity, 0));
    sync();
    window.addEventListener(CART_EVENT, sync);
    window.addEventListener("storage", sync);
    return () => {
      window.removeEventListener(CART_EVENT, sync);
      window.removeEventListener("storage", sync);
    };
  }, []);

  const submitSearch = (event: React.FormEvent) => {
    event.preventDefault();
    const trimmed = query.trim();
    setSearchOpen(false);
    setMobileOpen(false);
    router.push(trimmed ? `/products?q=${encodeURIComponent(trimmed)}` : "/products");
  };

  const navLinkClass = (active: boolean) =>
    `text-xs uppercase tracking-[0.12em] transition-colors ${
      active ? "text-[var(--sf-ink)] underline underline-offset-8 decoration-1" : "text-[var(--sf-ink-soft)] hover:text-[var(--sf-ink)]"
    }`;

  return (
    <header className="sticky top-0 z-40 border-b border-[var(--sf-border)] bg-[var(--sf-bg)]/95 backdrop-blur-sm">
      <div className="mx-auto flex h-16 max-w-[1440px] items-center justify-between gap-6 px-4 sm:px-8 lg:px-12">
        <div className="flex items-center gap-8">
          <button
            type="button"
            onClick={() => setMobileOpen((v) => !v)}
            className="inline-flex h-10 w-10 items-center justify-center text-[var(--sf-ink)] lg:hidden"
            aria-label={mobileOpen ? "Close menu" : "Open menu"}
          >
            {mobileOpen ? <X size={18} /> : <Menu size={18} />}
          </button>
          <Link href="/" className="text-sm font-semibold uppercase tracking-[0.22em] text-[var(--sf-ink)]">
            {storeName}
          </Link>
          <nav className="hidden items-center gap-7 lg:flex" aria-label="Primary">
            <Link href="/products" className={navLinkClass(pathname === "/products")}>
              Shop
            </Link>
            <Link href="/collections" className={navLinkClass(pathname.startsWith("/collections"))}>
              Collections
            </Link>
            {categories.slice(0, 3).map((cat) => (
              <Link
                key={cat.slug}
                href={`/products?category=${cat.slug}`}
                className="text-xs uppercase tracking-[0.12em] text-[var(--sf-muted)] transition-colors hover:text-[var(--sf-ink)]"
              >
                {cat.name}
              </Link>
            ))}
            <Link href="/blogs" className={navLinkClass(pathname.startsWith("/blogs"))}>
              Journal
            </Link>
            <Link href="/p/about" className={navLinkClass(pathname === "/p/about")}>
              About
            </Link>
          </nav>
        </div>

        <div className="flex items-center gap-4">
          <button
            type="button"
            onClick={() => setSearchOpen((v) => !v)}
            className="inline-flex h-10 items-center gap-2 px-2 text-xs uppercase tracking-[0.12em] text-[var(--sf-ink-soft)] transition-colors hover:text-[var(--sf-ink)]"
            aria-label="Search products"
          >
            <Search size={15} />
            <span className="hidden sm:inline">Search</span>
          </button>
          <Link
            href="/account"
            className="inline-flex h-10 items-center px-2 text-xs uppercase tracking-[0.12em] text-[var(--sf-ink-soft)] transition-colors hover:text-[var(--sf-ink)]"
          >
            Account
          </Link>
          <Link
            href="/cart"
            className="inline-flex h-10 items-center gap-2 px-2 text-xs uppercase tracking-[0.12em] text-[var(--sf-ink)] transition-colors hover:text-[var(--sf-ink-soft)]"
            aria-label={`Shopping bag with ${count} items`}
          >
            <ShoppingBag size={15} />
            <span>Bag ({count})</span>
          </Link>
        </div>
      </div>

      {searchOpen && (
        <div className="border-t border-[var(--sf-border)] bg-[var(--sf-surface)]">
          <form onSubmit={submitSearch} className="mx-auto flex max-w-[1440px] items-center gap-3 px-4 py-3 sm:px-8 lg:px-12">
            <Search size={16} className="text-[var(--sf-muted)]" />
            <input
              type="search"
              autoFocus
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search products, SKUs, or categories..."
              className="w-full bg-transparent text-sm text-[var(--sf-ink)] placeholder:text-[var(--sf-muted)] focus:outline-none"
            />
            <button
              type="submit"
              className="bg-[var(--sf-accent)] px-5 py-2 text-xs uppercase tracking-[0.12em] text-white transition-colors hover:bg-[var(--sf-accent-hover)]"
            >
              Search
            </button>
            <button
              type="button"
              onClick={() => setSearchOpen(false)}
              className="p-2 text-[var(--sf-muted)] hover:text-[var(--sf-ink)]"
              aria-label="Close search"
            >
              <X size={16} />
            </button>
          </form>
        </div>
      )}

      {mobileOpen && (
        <div className="border-t border-[var(--sf-border)] bg-[var(--sf-bg)] px-4 py-6 lg:hidden">
          <form onSubmit={submitSearch} className="mb-6 flex items-center gap-2 border border-[var(--sf-border)] bg-[var(--sf-surface)] px-3 py-2">
            <Search size={15} className="text-[var(--sf-muted)]" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search products..."
              className="w-full bg-transparent text-sm text-[var(--sf-ink)] placeholder:text-[var(--sf-muted)] focus:outline-none"
            />
          </form>
          <nav className="flex flex-col space-y-4" aria-label="Mobile navigation">
            <Link href="/products" onClick={() => setMobileOpen(false)} className="text-xs uppercase tracking-[0.14em] text-[var(--sf-ink)]">
              Shop All
            </Link>
            <Link href="/collections" onClick={() => setMobileOpen(false)} className="text-xs uppercase tracking-[0.14em] text-[var(--sf-ink)]">
              Collections
            </Link>
            {categories.map((cat) => (
              <Link
                key={cat.slug}
                href={`/products?category=${cat.slug}`}
                onClick={() => setMobileOpen(false)}
                className="pl-3 text-xs uppercase tracking-[0.12em] text-[var(--sf-muted)]"
              >
                {cat.name}
              </Link>
            ))}
            <Link href="/blogs" onClick={() => setMobileOpen(false)} className="text-xs uppercase tracking-[0.14em] text-[var(--sf-ink)]">
              Journal
            </Link>
            <Link href="/p/about" onClick={() => setMobileOpen(false)} className="text-xs uppercase tracking-[0.14em] text-[var(--sf-ink)]">
              About
            </Link>
          </nav>
        </div>
      )}
    </header>
  );
}
