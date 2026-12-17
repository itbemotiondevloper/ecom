"use client";

import { Heart } from "lucide-react";
import { useEffect, useState } from "react";

const GUEST_WISHLIST_KEY = "bemotion.wishlist.v1";

export function WishlistButton({ productId }: { productId: string }) {
  const [saved, setSaved] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const res = await fetch("/api/v1/storefront/account/wishlist", { cache: "no-store" });
        if (res.ok) {
          const json = (await res.json()) as { data?: { productIds: string[] } };
          if (active && Array.isArray(json.data?.productIds)) {
            setSaved(json.data.productIds.includes(productId));
            return;
          }
        }
      } catch { /* fall back to guest */ }
      try {
        const raw = window.localStorage.getItem(GUEST_WISHLIST_KEY);
        const ids = raw ? (JSON.parse(raw) as string[]) : [];
        if (active && Array.isArray(ids)) setSaved(ids.includes(productId));
      } catch { /* ignore */ }
    })();
    return () => { active = false; };
  }, [productId]);

  const toggle = async () => {
    setBusy(true);
    const next = !saved;
    setSaved(next);
    try {
      const res = await fetch("/api/v1/storefront/account/wishlist", {
        method: next ? "POST" : "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ productId }),
      });
      if (res.status === 401) {
        const raw = window.localStorage.getItem(GUEST_WISHLIST_KEY);
        const ids = raw ? (JSON.parse(raw) as string[]) : [];
        const updated = next ? [...new Set([...ids, productId])] : ids.filter((id) => id !== productId);
        window.localStorage.setItem(GUEST_WISHLIST_KEY, JSON.stringify(updated));
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <button
      type="button"
      disabled={busy}
      onClick={toggle}
      aria-label={saved ? "Remove from wishlist" : "Add to wishlist"}
      className="inline-flex h-11 items-center justify-center gap-2 border border-[var(--sf-border)] bg-[var(--sf-surface)] px-4 text-xs uppercase tracking-[0.12em] text-[var(--sf-ink)] transition-colors hover:border-[var(--sf-ink)]"
    >
      <Heart size={15} className={saved ? "fill-[var(--sf-ink)] text-[var(--sf-ink)]" : ""} />
      <span>{saved ? "Saved" : "Save"}</span>
    </button>
  );
}
