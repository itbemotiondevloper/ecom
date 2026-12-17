"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { CheckCircle2, Minus, Plus, Trash2 } from "lucide-react";

function formatMoney(minor: number, currency = "INR") {
  return new Intl.NumberFormat("en-IN", { style: "currency", currency, maximumFractionDigits: 2 }).format(minor / 100);
}

export const CART_STORAGE_KEY = "bemotion.cart.v1";
export const CART_EVENT = "bemotion:cart-updated";

export interface CartItem {
  productId: string;
  variantId: string;
  slug: string;
  name: string;
  sku: string;
  variantLabel: string;
  unitPriceMinor: number;
  currency: string;
  imageUrl?: string;
  quantity: number;
}

export function readCart(): CartItem[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(CART_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? (parsed as CartItem[]) : [];
  } catch {
    return [];
  }
}

export function writeCart(items: CartItem[]): void {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(items));
  window.dispatchEvent(new Event(CART_EVENT));
  void fetch("/api/v1/storefront/account/cart", {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ items }),
  }).catch(() => {});
}

export function addToCart(item: Omit<CartItem, "quantity">, quantity = 1): void {
  const current = readCart();
  const index = current.findIndex((entry) => entry.variantId === item.variantId);
  if (index >= 0) {
    current[index] = { ...current[index], quantity: Math.min(100, current[index].quantity + quantity) };
  } else {
    current.push({ ...item, quantity: Math.max(1, Math.min(100, quantity)) });
  }
  writeCart(current);
}

interface OrderConfirmation {
  orderId: string;
  orderNumber: string;
  confirmationToken: string;
  status: string;
  paymentMethod: "cod";
  paymentStatus: "cod_due";
  currency: string;
  subtotalMinor: number;
  discountMinor: number;
  shippingMinor: number;
  taxMinor: number;
  totalMinor: number;
  items: {
    productId: string;
    variantId: string;
    sku: string;
    name: string;
    quantity: number;
    unitPriceMinor: number;
    lineTotalMinor: number;
    currency: string;
  }[];
  shippingAddress: {
    fullName: string;
    phone: string;
    line1: string;
    line2: string;
    city: string;
    state: string;
    postalCode: string;
    country: string;
  };
}

export function CartView() {
  const [items, setItems] = useState<CartItem[]>([]);
  const [mounted, setMounted] = useState(false);

  // Coupon state
  const [couponInput, setCouponInput] = useState("");
  const [appliedCoupon, setAppliedCoupon] = useState<{ code: string; discountMinor: number } | null>(null);
  const [couponMessage, setCouponMessage] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  // Checkout state
  const [checkoutOpen, setCheckoutOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [checkoutError, setCheckoutError] = useState("");
  const [idempotencyKey, setIdempotencyKey] = useState(() =>
    typeof crypto !== "undefined" && typeof crypto.randomUUID === "function" ? crypto.randomUUID() : "",
  );
  const [confirmation, setConfirmation] = useState<OrderConfirmation | null>(null);

  const [form, setForm] = useState({
    fullName: "",
    email: "",
    phone: "",
    line1: "",
    line2: "",
    city: "",
    state: "",
    postalCode: "",
    country: "India",
    notes: "",
  });

  useEffect(() => {
    const raf = requestAnimationFrame(() => {
      setMounted(true);
      setItems(readCart());
    });
    const sync = () => setItems(readCart());
    window.addEventListener(CART_EVENT, sync);
    window.addEventListener("storage", sync);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener(CART_EVENT, sync);
      window.removeEventListener("storage", sync);
    };
  }, []);

  const currency = items[0]?.currency ?? "INR";
  const subtotalMinor = useMemo(
    () => items.reduce((sum, item) => sum + item.unitPriceMinor * item.quantity, 0),
    [items],
  );
  const discountMinor = appliedCoupon?.discountMinor ?? 0;
  const totalMinor = Math.max(0, subtotalMinor - discountMinor);

  const updateQty = (variantId: string, delta: number) => {
    const next = items
      .map((item) =>
        item.variantId === variantId ? { ...item, quantity: Math.max(0, Math.min(100, item.quantity + delta)) } : item,
      )
      .filter((item) => item.quantity > 0);
    setItems(next);
    writeCart(next);
    setAppliedCoupon(null);
  };

  const removeItem = (variantId: string) => {
    const next = items.filter((item) => item.variantId !== variantId);
    setItems(next);
    writeCart(next);
    setAppliedCoupon(null);
  };

  const applyCoupon = async () => {
    const code = couponInput.trim();
    if (!code) return;
    setCouponMessage(null);
    try {
      const csrfRes = await fetch("/api/v1/auth/csrf", { credentials: "same-origin", cache: "no-store" });
      const csrfJson = (await csrfRes.json()) as { success: boolean; data?: { csrfToken: string } };
      const csrfToken = csrfJson.data?.csrfToken ?? "";
      const res = await fetch("/api/v1/storefront/coupon/validate", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json", ...(csrfToken ? { "X-CSRF-Token": csrfToken } : {}) },
        body: JSON.stringify({ code, subtotalMinor, totalMinor: subtotalMinor }),
      });
      const json = (await res.json()) as {
        success: boolean;
        data?: { valid: boolean; code: string; discountMinor: number; reason?: string };
        error?: { message?: string };
      };
      if (!res.ok || !json.success || !json.data?.valid) {
        setAppliedCoupon(null);
        setCouponMessage({ type: "err", text: json.data?.reason || json.error?.message || "Coupon is not valid." });
        return;
      }
      setAppliedCoupon({ code: json.data.code, discountMinor: json.data.discountMinor });
      setCouponMessage({ type: "ok", text: `Applied ${json.data.code} (−${formatMoney(json.data.discountMinor, currency)})` });
    } catch {
      setCouponMessage({ type: "err", text: "Unable to validate coupon right now." });
    }
  };

  const placeOrder = async (event: React.FormEvent) => {
    event.preventDefault();
    setCheckoutError("");
    setSubmitting(true);
    try {
      const res = await fetch("/api/v1/storefront/order", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          idempotencyKey,
          customerName: form.fullName,
          customerEmail: form.email,
          phone: form.phone,
          shippingAddress: {
            fullName: form.fullName,
            phone: form.phone,
            line1: form.line1,
            line2: form.line2,
            city: form.city,
            state: form.state,
            postalCode: form.postalCode,
            country: form.country || "India",
          },
          items: items.map((i) => ({ productId: i.productId, variantId: i.variantId, quantity: i.quantity })),
          couponCode: appliedCoupon?.code ?? "",
          notes: form.notes,
        }),
      });
      const json = (await res.json()) as {
        success: boolean;
        data?: OrderConfirmation;
        error?: { message?: string };
      };
      if (!res.ok || !json.success || !json.data) {
        setCheckoutError(json.error?.message || "Unable to place order. Please check your details.");
        return;
      }
      setConfirmation(json.data);
      writeCart([]);
      setItems([]);
    } catch {
      setCheckoutError("Network error while placing order. Please try again.");
    } finally {
      setSubmitting(false);
    }
  };

  if (!mounted) {
    return <div className="py-12 text-xs uppercase tracking-[0.14em] text-[var(--sf-muted)]">Loading shopping bag…</div>;
  }

  if (confirmation) {
    return (
      <div className="mx-auto max-w-2xl border border-[var(--sf-border)] bg-[var(--sf-surface)] p-8 sm:p-12">
        <div className="flex items-center gap-3 text-[var(--sf-ink)]">
          <CheckCircle2 size={22} />
          <p className="text-[11px] uppercase tracking-[0.16em] text-[var(--sf-muted)]">Order Confirmed</p>
        </div>
        <h2 className="mt-3 text-2xl font-light tracking-tight text-[var(--sf-ink)]">
          Thank you, {confirmation.shippingAddress.fullName}
        </h2>
        <p className="mt-2 text-xs leading-6 text-[var(--sf-ink-soft)]">
          Order <span className="font-mono font-medium text-[var(--sf-ink)]">{confirmation.orderNumber}</span> has been
          placed with <strong>Cash on Delivery</strong>.
        </p>

        <div className="mt-8 divide-y divide-[var(--sf-border)] border-y border-[var(--sf-border)]">
          {confirmation.items.map((item) => (
            <div key={item.variantId} className="flex items-center justify-between py-3 text-xs">
              <div>
                <p className="text-[var(--sf-ink)]">{item.name}</p>
                <p className="text-[var(--sf-muted)]">
                  SKU {item.sku} · Qty {item.quantity}
                </p>
              </div>
              <p className="text-[var(--sf-ink)]">{formatMoney(item.lineTotalMinor, item.currency)}</p>
            </div>
          ))}
        </div>

        <div className="mt-6 space-y-2 text-xs">
          <div className="flex justify-between text-[var(--sf-muted)]">
            <span>Subtotal</span>
            <span>{formatMoney(confirmation.subtotalMinor, confirmation.currency)}</span>
          </div>
          {confirmation.discountMinor > 0 && (
            <div className="flex justify-between text-[var(--sf-ink)]">
              <span>Discount</span>
              <span>−{formatMoney(confirmation.discountMinor, confirmation.currency)}</span>
            </div>
          )}
          <div className="flex justify-between border-t border-[var(--sf-border)] pt-3 text-sm font-medium text-[var(--sf-ink)]">
            <span>Total (COD Due)</span>
            <span>{formatMoney(confirmation.totalMinor, confirmation.currency)}</span>
          </div>
        </div>

        <div className="mt-8">
          <Link
            href="/products"
            className="inline-flex h-11 items-center justify-center bg-[var(--sf-accent)] px-7 text-xs uppercase tracking-[0.14em] text-white transition-colors hover:bg-[var(--sf-accent-hover)]"
          >
            Continue Shopping
          </Link>
        </div>
      </div>
    );
  }

  if (items.length === 0) {
    return (
      <div className="border border-[var(--sf-border)] bg-[var(--sf-surface)] px-6 py-16 text-center">
        <p className="text-base font-normal text-[var(--sf-ink)]">Your shopping bag is empty</p>
        <p className="mx-auto mt-2 max-w-md text-xs leading-6 text-[var(--sf-muted)]">
          Explore our latest arrivals and considered essentials to add items to your bag.
        </p>
        <div className="mt-6">
          <Link
            href="/products"
            className="inline-flex h-11 items-center justify-center bg-[var(--sf-accent)] px-7 text-xs uppercase tracking-[0.14em] text-white transition-colors hover:bg-[var(--sf-accent-hover)]"
          >
            Continue Shopping
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="grid gap-12 lg:grid-cols-12">
      <div className="divide-y divide-[var(--sf-border)] border-t border-[var(--sf-border)] lg:col-span-7">
        {items.map((item) => (
          <div key={item.variantId} className="flex gap-5 py-6">
            <Link href={`/products/${item.slug}`} className="h-28 w-22 shrink-0 overflow-hidden bg-[var(--sf-surface-alt)]">
              {item.imageUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={item.imageUrl} alt={item.name} className="h-full w-full object-cover" />
              ) : (
                <div className="grid h-full place-items-center text-[10px] uppercase tracking-[0.12em] text-[var(--sf-muted)]">
                  No image
                </div>
              )}
            </Link>
            <div className="flex flex-1 flex-col justify-between">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <Link href={`/products/${item.slug}`} className="text-sm font-normal text-[var(--sf-ink)] hover:underline">
                    {item.name}
                  </Link>
                  <p className="mt-1 text-xs text-[var(--sf-muted)]">
                    {item.variantLabel ? `${item.variantLabel} · ` : ""}SKU {item.sku}
                  </p>
                </div>
                <p className="text-sm text-[var(--sf-ink)]">
                  {formatMoney(item.unitPriceMinor * item.quantity, item.currency)}
                </p>
              </div>
              <div className="mt-4 flex items-center justify-between">
                <div className="inline-flex items-center border border-[var(--sf-border)] bg-[var(--sf-surface)]">
                  <button
                    type="button"
                    onClick={() => updateQty(item.variantId, -1)}
                    aria-label="Decrease quantity"
                    className="grid h-8 w-8 place-items-center text-[var(--sf-ink)] hover:bg-[var(--sf-surface-alt)]"
                  >
                    <Minus size={13} />
                  </button>
                  <span className="w-9 text-center text-xs text-[var(--sf-ink)]">{item.quantity}</span>
                  <button
                    type="button"
                    onClick={() => updateQty(item.variantId, 1)}
                    aria-label="Increase quantity"
                    className="grid h-8 w-8 place-items-center text-[var(--sf-ink)] hover:bg-[var(--sf-surface-alt)]"
                  >
                    <Plus size={13} />
                  </button>
                </div>
                <button
                  type="button"
                  onClick={() => removeItem(item.variantId)}
                  aria-label="Remove item"
                  className="inline-flex items-center gap-1.5 text-[11px] uppercase tracking-[0.12em] text-[var(--sf-muted)] hover:text-[var(--sf-ink)]"
                >
                  <Trash2 size={13} /> Remove
                </button>
              </div>
            </div>
          </div>
        ))}
      </div>

      <div className="lg:col-span-5">
        <div className="border border-[var(--sf-border)] bg-[var(--sf-surface)] p-6 sm:p-8">
          <h2 className="text-xs uppercase tracking-[0.16em] text-[var(--sf-ink)]">Order Summary</h2>

          <div className="mt-5 flex gap-2">
            <input
              type="text"
              value={couponInput}
              onChange={(e) => setCouponInput(e.target.value)}
              placeholder="Coupon code"
              className="h-10 flex-1 border border-[var(--sf-border)] bg-[var(--sf-bg)] px-3 text-xs text-[var(--sf-ink)] placeholder:text-[var(--sf-muted)] focus:border-[var(--sf-ink)] focus:outline-none"
            />
            <button
              type="button"
              onClick={applyCoupon}
              className="h-10 border border-[var(--sf-ink)] px-4 text-[11px] uppercase tracking-[0.12em] text-[var(--sf-ink)] hover:bg-[var(--sf-ink)] hover:text-white"
            >
              Apply
            </button>
          </div>
          {couponMessage && (
            <p className={`mt-2 text-xs ${couponMessage.type === "ok" ? "text-emerald-700" : "text-rose-700"}`}>
              {couponMessage.text}
            </p>
          )}

          <div className="mt-6 space-y-2.5 border-t border-[var(--sf-border)] pt-5 text-xs">
            <div className="flex justify-between text-[var(--sf-ink-soft)]">
              <span>Subtotal</span>
              <span>{formatMoney(subtotalMinor, currency)}</span>
            </div>
            {discountMinor > 0 && (
              <div className="flex justify-between text-emerald-700">
                <span>Discount ({appliedCoupon?.code})</span>
                <span>−{formatMoney(discountMinor, currency)}</span>
              </div>
            )}
            <div className="flex justify-between text-[var(--sf-muted)]">
              <span>Shipping</span>
              <span>Free</span>
            </div>
            <div className="flex justify-between border-t border-[var(--sf-border)] pt-3 text-sm font-medium text-[var(--sf-ink)]">
              <span>Total</span>
              <span>{formatMoney(totalMinor, currency)}</span>
            </div>
          </div>

          {!checkoutOpen ? (
            <button
              type="button"
              onClick={() => setCheckoutOpen(true)}
              className="mt-6 flex h-11 w-full items-center justify-center bg-[var(--sf-accent)] text-xs uppercase tracking-[0.14em] text-white transition-colors hover:bg-[var(--sf-accent-hover)]"
            >
              Proceed to Checkout (COD)
            </button>
          ) : (
            <form onSubmit={placeOrder} className="mt-6 space-y-3 border-t border-[var(--sf-border)] pt-6">
              <p className="text-[11px] uppercase tracking-[0.14em] text-[var(--sf-ink)]">Shipping &amp; Contact (Cash on Delivery)</p>
              <input required placeholder="Full name" value={form.fullName} onChange={(e) => setForm({ ...form, fullName: e.target.value })} className="h-10 w-full border border-[var(--sf-border)] bg-[var(--sf-bg)] px-3 text-xs focus:border-[var(--sf-ink)] focus:outline-none" />
              <div className="grid grid-cols-2 gap-3">
                <input required type="email" placeholder="Email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} className="h-10 w-full border border-[var(--sf-border)] bg-[var(--sf-bg)] px-3 text-xs focus:border-[var(--sf-ink)] focus:outline-none" />
                <input required placeholder="Phone" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} className="h-10 w-full border border-[var(--sf-border)] bg-[var(--sf-bg)] px-3 text-xs focus:border-[var(--sf-ink)] focus:outline-none" />
              </div>
              <input required placeholder="Address line 1" value={form.line1} onChange={(e) => setForm({ ...form, line1: e.target.value })} className="h-10 w-full border border-[var(--sf-border)] bg-[var(--sf-bg)] px-3 text-xs focus:border-[var(--sf-ink)] focus:outline-none" />
              <input placeholder="Address line 2 (optional)" value={form.line2} onChange={(e) => setForm({ ...form, line2: e.target.value })} className="h-10 w-full border border-[var(--sf-border)] bg-[var(--sf-bg)] px-3 text-xs focus:border-[var(--sf-ink)] focus:outline-none" />
              <div className="grid grid-cols-3 gap-3">
                <input required placeholder="City" value={form.city} onChange={(e) => setForm({ ...form, city: e.target.value })} className="h-10 w-full border border-[var(--sf-border)] bg-[var(--sf-bg)] px-3 text-xs focus:border-[var(--sf-ink)] focus:outline-none" />
                <input required placeholder="State" value={form.state} onChange={(e) => setForm({ ...form, state: e.target.value })} className="h-10 w-full border border-[var(--sf-border)] bg-[var(--sf-bg)] px-3 text-xs focus:border-[var(--sf-ink)] focus:outline-none" />
                <input required placeholder="Postal code" value={form.postalCode} onChange={(e) => setForm({ ...form, postalCode: e.target.value })} className="h-10 w-full border border-[var(--sf-border)] bg-[var(--sf-bg)] px-3 text-xs focus:border-[var(--sf-ink)] focus:outline-none" />
              </div>
              {checkoutError && <p className="text-xs text-rose-700">{checkoutError}</p>}
              <button
                type="submit"
                disabled={submitting}
                className="flex h-11 w-full items-center justify-center bg-[var(--sf-accent)] text-xs uppercase tracking-[0.14em] text-white transition-colors hover:bg-[var(--sf-accent-hover)] disabled:opacity-60"
              >
                {submitting ? "Placing Order…" : `Place COD Order · ${formatMoney(totalMinor, currency)}`}
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}

import { useRouter } from "next/navigation";
import { WishlistButton } from "@/features/storefront/wishlist-button";
import type { StorefrontProduct } from "@/features/storefront/types";

export function ProductBuyPanel({
  product,
}: {
  product: Pick<StorefrontProduct, "id" | "name" | "slug" | "currency" | "variants"> & {
    image?: string | null;
    images?: { url: string }[];
    options?: unknown[];
  };
}) {
  const router = useRouter();
  const variants = product.variants;
  const [selectedVariantId, setSelectedVariantId] = useState(variants[0]?.id ?? "");
  const [quantity, setQuantity] = useState(1);
  const [added, setAdded] = useState(false);

  const selected = variants.find((v) => v.id === selectedVariantId) ?? variants[0];

  // Group attributes by attributeId for axis selection
  const axes = useMemo(() => {
    const map = new Map<string, { attributeId: string; options: { valueKey: string; label: string }[] }>();
    for (const v of variants) {
      for (const a of v.attributes) {
        if (!map.has(a.attributeId)) map.set(a.attributeId, { attributeId: a.attributeId, options: [] });
        const entry = map.get(a.attributeId)!;
        if (!entry.options.some((o) => o.valueKey === a.valueKey)) {
          entry.options.push({ valueKey: a.valueKey, label: a.label });
        }
      }
    }
    return [...map.values()];
  }, [variants]);

  const selectOption = (attributeId: string, valueKey: string) => {
    const currentAttrs = new Map((selected?.attributes ?? []).map((a) => [a.attributeId, a.valueKey]));
    currentAttrs.set(attributeId, valueKey);
    const exact = variants.find((v) =>
      v.attributes.every((a) => currentAttrs.get(a.attributeId) === a.valueKey),
    );
    const partial = variants.find((v) =>
      v.attributes.some((a) => a.attributeId === attributeId && a.valueKey === valueKey),
    );
    if (exact) setSelectedVariantId(exact.id);
    else if (partial) setSelectedVariantId(partial.id);
  };

  if (!selected) {
    return <p className="text-xs text-[var(--sf-muted)]">This product is currently unavailable.</p>;
  }

  const price = selected.sellingPriceMinor;
  const mrp = selected.mrpMinor;
  const hasDiscount = mrp > price;
  const variantLabel = selected.attributes.map((a) => a.label).join(" · ");

  const handleAdd = (goToCart = false) => {
    addToCart(
      {
        productId: product.id,
        variantId: selected.id,
        slug: product.slug,
        name: product.name,
        sku: selected.sku,
        variantLabel,
        unitPriceMinor: price,
        currency: selected.currency,
        imageUrl: selected.imageUrl || product.images?.[0]?.url || product.image || undefined,
      },
      quantity,
    );
    setAdded(true);
    setTimeout(() => setAdded(false), 2000);
    if (goToCart) router.push("/cart");
  };

  return (
    <div className="space-y-6">
      <div className="flex items-baseline gap-3">
        <span className="text-xl font-normal text-[var(--sf-ink)]">{formatMoney(price, selected.currency)}</span>
        {hasDiscount && (
          <span className="text-sm text-[var(--sf-muted)] line-through">{formatMoney(mrp, selected.currency)}</span>
        )}
      </div>

      {axes.map((axis) => {
        const currentVal = selected.attributes.find((a) => a.attributeId === axis.attributeId)?.valueKey;
        return (
          <div key={axis.attributeId} className="space-y-2">
            <p className="text-[11px] uppercase tracking-[0.14em] text-[var(--sf-muted)]">{axis.attributeId}</p>
            <div className="flex flex-wrap gap-2">
              {axis.options.map((opt) => {
                const active = currentVal === opt.valueKey;
                return (
                  <button
                    key={opt.valueKey}
                    type="button"
                    onClick={() => selectOption(axis.attributeId, opt.valueKey)}
                    className={`border px-4 py-2 text-xs transition-colors ${
                      active
                        ? "border-[var(--sf-ink)] bg-[var(--sf-ink)] text-white"
                        : "border-[var(--sf-border)] bg-[var(--sf-surface)] text-[var(--sf-ink)] hover:border-[var(--sf-ink)]"
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>
        );
      })}

      <div className="flex items-center gap-3">
        <div className="inline-flex h-11 items-center border border-[var(--sf-border)] bg-[var(--sf-surface)]">
          <button
            type="button"
            onClick={() => setQuantity((q) => Math.max(1, q - 1))}
            aria-label="Decrease quantity"
            className="grid h-full w-10 place-items-center text-[var(--sf-ink)] hover:bg-[var(--sf-surface-alt)]"
          >
            <Minus size={14} />
          </button>
          <span className="w-10 text-center text-xs text-[var(--sf-ink)]">{quantity}</span>
          <button
            type="button"
            onClick={() => setQuantity((q) => Math.min(100, q + 1))}
            aria-label="Increase quantity"
            className="grid h-full w-10 place-items-center text-[var(--sf-ink)] hover:bg-[var(--sf-surface-alt)]"
          >
            <Plus size={14} />
          </button>
        </div>

        <button
          type="button"
          onClick={() => handleAdd(false)}
          className="h-11 flex-1 bg-[var(--sf-accent)] px-6 text-xs uppercase tracking-[0.14em] text-white transition-colors hover:bg-[var(--sf-accent-hover)]"
        >
          {added ? "Added to Bag" : "Add to Bag"}
        </button>
      </div>

      <div className="flex gap-3">
        <button
          type="button"
          onClick={() => handleAdd(true)}
          className="h-11 flex-1 border border-[var(--sf-ink)] bg-transparent text-xs uppercase tracking-[0.14em] text-[var(--sf-ink)] transition-colors hover:bg-[var(--sf-ink)] hover:text-white"
        >
          Buy Now (COD)
        </button>
        <WishlistButton productId={product.id} />
      </div>

      <p className="text-[11px] uppercase tracking-[0.12em] text-[var(--sf-muted)]">SKU: {selected.sku}</p>
    </div>
  );
}
