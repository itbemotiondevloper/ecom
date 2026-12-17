"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { CheckCircle, Minus, Package, Plus, ShoppingBag, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input, Label, Textarea } from "@/components/ui/form";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/feedback";
import type { CartLine, StorefrontOption, StorefrontProduct } from "@/features/storefront/types";
import { formatMoney } from "@/features/storefront/components";

const STORAGE_KEY = "bemotion-cart";
const CART_EVENT = "bemotion-cart";
const FLAT_SHIPPING = 9900; // ₹99 flat shipping

export function readCart(): CartLine[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    const parsed = raw ? (JSON.parse(raw) as CartLine[]) : [];
    return Array.isArray(parsed) ? parsed.filter((line) => line && typeof line.slug === "string" && typeof line.quantity === "number") : [];
  } catch {
    return [];
  }
}

function writeCart(lines: CartLine[]): void {
  window.localStorage.setItem(STORAGE_KEY, JSON.stringify(lines));
  window.dispatchEvent(new CustomEvent(CART_EVENT));
}

export function addToCart(line: Omit<CartLine, "quantity">, quantity = 1): void {
  const lines = readCart();
  const existing = lines.find((e) => e.productId === line.productId && e.variantId === line.variantId);
  if (existing) existing.quantity = Math.min(99, existing.quantity + quantity);
  else lines.push({ ...line, quantity });
  writeCart(lines);
}

export function CartBadge() {
  const [count, setCount] = useState(0);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setCount(readCart().reduce((t, l) => t + l.quantity, 0));
    const onUpdate = () => setCount(readCart().reduce((t, l) => t + l.quantity, 0));
    window.addEventListener(CART_EVENT, onUpdate);
    window.addEventListener("storage", onUpdate);
    return () => { window.removeEventListener(CART_EVENT, onUpdate); window.removeEventListener("storage", onUpdate); };
  }, []);
  return (
    <span className="relative inline-flex items-center gap-1.5 rounded-lg border border-line bg-surface px-3 py-1.5 text-sm font-medium text-ink transition hover:border-brand hover:text-brand">
      <ShoppingBag className="size-4" /> Cart
      <span className="grid min-w-5 place-items-center rounded-full bg-brand px-1 text-[10px] font-semibold text-white">{count}</span>
    </span>
  );
}

export type BuyableVariant = Pick<StorefrontProduct["variants"][number], "id" | "sku" | "sellingPriceMinor" | "mrpMinor" | "attributes">;

export function ProductBuyPanel({ product }: { product: { id: string; name: string; slug: string; currency: string; image: string | null; variants: BuyableVariant[]; options: StorefrontOption[] } }) {
  const [selection, setSelection] = useState<Record<string, string>>(() => Object.fromEntries(product.options.map((o) => [o.attributeId, o.values[0]?.valueKey ?? ""])));
  const [busy, setBusy] = useState(false);
  const variant = useMemo(() => {
    const exact = product.variants.find((v) => v.attributes.every((a) => selection[a.attributeId] === a.valueKey));
    return exact ?? product.variants[0];
  }, [product.variants, selection]);
  const outOfStock = !variant;
  const discount = variant && variant.mrpMinor > variant.sellingPriceMinor ? Math.round(((variant.mrpMinor - variant.sellingPriceMinor) / variant.mrpMinor) * 100) : 0;
  const add = useCallback(() => {
    if (!variant) return;
    addToCart({ productId: product.id, variantId: variant.id, slug: product.slug, name: product.name, variantLabel: variant.attributes.map((a) => a.label).join(" · ") || "Standard", sku: variant.sku, imageUrl: product.image, unitPriceMinor: variant.sellingPriceMinor, currency: product.currency });
    toast.success(`${product.name} added to cart`);
    setBusy(false);
  }, [product, variant]);
  return (
    <div className="space-y-5">
      <div className="flex items-baseline gap-3">
        <span className="text-3xl font-semibold tabular-nums text-ink">{formatMoney(product.currency, variant?.sellingPriceMinor ?? 0)}</span>
        {variant && variant.mrpMinor > variant.sellingPriceMinor && (
          <><span className="text-sm tabular-nums text-muted line-through">{formatMoney(product.currency, variant.mrpMinor)}</span><span className="rounded-full bg-danger-soft px-2 py-0.5 text-[11px] font-semibold text-danger">{discount}% off</span></>
        )}
      </div>
      {product.options.map((option) => (
        <div key={option.attributeId}>
          <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted">{option.label}</p>
          <div className="flex flex-wrap gap-2">
            {option.values.map((v) => (
              <button key={v.valueKey} type="button" onClick={() => setSelection((s) => ({ ...s, [option.attributeId]: v.valueKey }))} className={selection[option.attributeId] === v.valueKey ? "rounded-lg border border-brand bg-brand-soft px-3.5 py-1.5 text-sm font-medium text-brand-ink" : "rounded-lg border border-line bg-surface px-3.5 py-1.5 text-sm text-ink-soft transition hover:border-brand"}>
                {v.label}
              </button>
            ))}
          </div>
        </div>
      ))}
      <div className="flex flex-wrap gap-3">
        <Button size="lg" onClick={add} disabled={busy || outOfStock}><ShoppingBag className="size-4" />{outOfStock ? "Unavailable" : "Add to cart"}</Button>
        <Button variant="secondary" size="lg" onClick={() => { add(); window.location.href = "/cart"; }} disabled={outOfStock}>Buy now</Button>
      </div>
    </div>
  );
}

type OrderResult = { orderId: string; orderNumber: string; totalMinor: number; currency: string };

function OrderConfirmation({ result, onClose }: { result: OrderResult; onClose: () => void }) {
  return (
    <div className="flex flex-col items-center gap-6 py-12 text-center">
      <div className="flex size-16 items-center justify-center rounded-full bg-success-soft">
        <CheckCircle className="size-8 text-success" />
      </div>
      <div>
        <h2 className="text-xl font-semibold text-ink">Order placed!</h2>
        <p className="mt-1 text-sm text-muted">Your order <span className="font-mono font-medium text-ink">{result.orderNumber}</span> has been received.</p>
      </div>
      <div className="w-full max-w-xs rounded-xl border border-line bg-surface-2 p-4 text-left space-y-2">
        <div className="flex justify-between text-sm"><span className="text-muted">Order number</span><span className="font-mono font-medium text-ink">{result.orderNumber}</span></div>
        <div className="flex justify-between text-sm"><span className="text-muted">Total paid</span><span className="font-semibold tabular-nums text-ink">{formatMoney(result.currency, result.totalMinor)}</span></div>
        <div className="flex justify-between text-sm"><span className="text-muted">Payment</span><span className="text-ink">Cash on delivery</span></div>
      </div>
      <div className="flex gap-3">
        <Button variant="secondary" onClick={onClose}><ShoppingBag className="size-4" />Continue shopping</Button>
        <Button onClick={() => window.location.href = "/"}><Package className="size-4" />Go home</Button>
      </div>
    </div>
  );
}

type CheckoutStep = "cart" | "address" | "confirm";

const emptyAddress = { fullName: "", line1: "", line2: "", city: "", state: "", postalCode: "", country: "IN", phone: "" };

export function CartView() {
  const [lines, setLines] = useState<CartLine[]>([]);
  const [ready, setReady] = useState(false);
  const [step, setStep] = useState<CheckoutStep>("cart");
  const [busy, setBusy] = useState(false);
  const [orderResult, setOrderResult] = useState<OrderResult | null>(null);
  const [contact, setContact] = useState({ name: "", email: "", phone: "" });
  const [address, setAddress] = useState(emptyAddress);
  const [paymentMethod, setPaymentMethod] = useState<"cod" | "razorpay">("cod");
  const [couponCode, setCouponCode] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setLines(readCart());
    setReady(true);
  }, []);

  const subtotal = useMemo(() => lines.reduce((s, l) => s + l.unitPriceMinor * l.quantity, 0), [lines]);
  const currency = lines[0]?.currency ?? "INR";
  const shipping = subtotal >= 99900 ? 0 : FLAT_SHIPPING; // free above ₹999
  const total = subtotal + shipping;

  const update = (variantId: string, qty: number) => {
    const next = lines.map((l) => l.variantId === variantId ? { ...l, quantity: Math.max(0, Math.min(99, qty)) } : l).filter((l) => l.quantity > 0);
    setLines(next);
    writeCart(next);
  };

  const placeOrder = async () => {
    setError("");
    setBusy(true);
    try {
      const res = await fetch("/api/v1/storefront/order", {
        method: "POST",
        credentials: "same-origin",
        cache: "no-store",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: contact.name,
          email: contact.email,
          phone: contact.phone || address.phone,
          couponCode: couponCode.trim() || null,
          shippingAddress: { ...address, fullName: address.fullName || contact.name, phone: address.phone || contact.phone },
          items: lines.map((l) => ({ slug: l.slug, name: l.name, sku: l.sku, quantity: l.quantity, unitPriceMinor: l.unitPriceMinor })),
        }),
      });
      const body = await res.json() as { success: boolean; data?: { orderId: string; orderNumber: string; totalMinor: number }; error?: { code?: string; message?: string } };
      if (!res.ok || !body.success) {
        const message = body.error?.message ?? "Order could not be placed. Please try again.";
        throw new Error(message);
      }
      writeCart([]);
      setLines([]);
      setOrderResult({ ...body.data!, currency });
    } catch (e) {
      setError(e instanceof Error ? e.message : "Order could not be placed.");
    } finally {
      setBusy(false);
    }
  };

  if (!ready) return null;

  if (orderResult) return <OrderConfirmation result={orderResult} onClose={() => { setOrderResult(null); setStep("cart"); }} />;

  if (lines.length === 0) return <EmptyState title="Your cart is empty" description="Browse the shop and add something you love." />;

  return (
    <div className="grid gap-8 lg:grid-cols-[1.2fr_0.8fr]">
      {/* Left: items or address */}
      <div className="space-y-4">
        {step === "cart" && (
          <Card className="divide-y divide-line">
            {lines.map((line) => (
              <div key={line.variantId} className="flex items-center gap-4 p-4">
                <div className="size-16 shrink-0 overflow-hidden rounded-xl border border-line bg-surface-3">
                  {line.imageUrl
                    // eslint-disable-next-line @next/next/no-img-element
                    ? <img src={line.imageUrl} alt={line.name} className="h-full w-full object-cover" />
                    : <div className="grid h-full w-full place-items-center bg-gradient-to-br from-brand-soft to-surface-2 text-sm font-semibold text-brand-ink">{line.name.slice(0, 2).toUpperCase()}</div>}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium text-ink">{line.name}</p>
                  <p className="truncate text-xs text-muted">{line.variantLabel} · SKU {line.sku}</p>
                  <p className="mt-1 text-sm font-semibold tabular-nums text-ink">{formatMoney(line.currency, line.unitPriceMinor * line.quantity)}</p>
                </div>
                <div className="flex items-center gap-1.5">
                  <Button variant="secondary" size="icon-sm" aria-label="Decrease" onClick={() => update(line.variantId, line.quantity - 1)}><Minus className="size-3.5" /></Button>
                  <span className="w-8 text-center text-sm tabular-nums">{line.quantity}</span>
                  <Button variant="secondary" size="icon-sm" aria-label="Increase" onClick={() => update(line.variantId, line.quantity + 1)}><Plus className="size-3.5" /></Button>
                  <Button variant="danger-ghost" size="icon-sm" aria-label="Remove" onClick={() => update(line.variantId, 0)}><Trash2 className="size-3.5" /></Button>
                </div>
              </div>
            ))}
          </Card>
        )}

        {step === "address" && (
          <Card className="p-5 space-y-4">
            <h2 className="text-base font-semibold text-ink">Delivery details</h2>
            <div className="grid grid-cols-2 gap-3">
              <div className="col-span-2"><Label htmlFor="co-name">Full name *</Label><Input id="co-name" value={contact.name} onChange={(e) => setContact((c) => ({ ...c, name: e.target.value }))} required maxLength={120} /></div>
              <div><Label htmlFor="co-email">Email *</Label><Input id="co-email" type="email" value={contact.email} onChange={(e) => setContact((c) => ({ ...c, email: e.target.value }))} required maxLength={254} /></div>
              <div><Label htmlFor="co-phone">Phone *</Label><Input id="co-phone" value={contact.phone} onChange={(e) => setContact((c) => ({ ...c, phone: e.target.value }))} required maxLength={32} /></div>
            </div>
            <hr className="border-line" />
            <h3 className="text-sm font-semibold text-ink">Shipping address</h3>
            <div className="grid grid-cols-2 gap-3">
              <div className="col-span-2"><Label htmlFor="sh-line1">Address line 1 *</Label><Input id="sh-line1" value={address.line1} onChange={(e) => setAddress((a) => ({ ...a, line1: e.target.value }))} required maxLength={300} /></div>
              <div className="col-span-2"><Label htmlFor="sh-line2">Address line 2</Label><Input id="sh-line2" value={address.line2} onChange={(e) => setAddress((a) => ({ ...a, line2: e.target.value }))} maxLength={300} /></div>
              <div><Label htmlFor="sh-city">City *</Label><Input id="sh-city" value={address.city} onChange={(e) => setAddress((a) => ({ ...a, city: e.target.value }))} required maxLength={120} /></div>
              <div><Label htmlFor="sh-state">State *</Label><Input id="sh-state" value={address.state} onChange={(e) => setAddress((a) => ({ ...a, state: e.target.value }))} required maxLength={120} /></div>
              <div><Label htmlFor="sh-pin">PIN code *</Label><Input id="sh-pin" value={address.postalCode} onChange={(e) => setAddress((a) => ({ ...a, postalCode: e.target.value }))} required maxLength={10} /></div>
              <div><Label htmlFor="sh-phone">Phone</Label><Input id="sh-phone" value={address.phone} onChange={(e) => setAddress((a) => ({ ...a, phone: e.target.value }))} maxLength={32} /></div>
            </div>
            <div>
              <Label>Payment method</Label>
              <div className="mt-2 flex gap-3">
                {(["cod", "razorpay"] as const).map((m) => (
                  <button key={m} type="button" onClick={() => setPaymentMethod(m)} className={`flex-1 rounded-xl border px-4 py-3 text-sm font-medium transition ${paymentMethod === m ? "border-brand bg-brand-soft text-brand-ink" : "border-line bg-surface text-ink-soft hover:border-brand"}`}>
                    {m === "cod" ? "💵 Cash on delivery" : "💳 Online payment"}
                  </button>
                ))}
              </div>
              {paymentMethod === "razorpay" && <p className="mt-2 text-xs text-muted">Online payment is not enabled. Choose COD only after checkout integrity is enabled.</p>}
            </div>
            <div><Label htmlFor="co-coupon">Coupon code (optional)</Label><Input id="co-coupon" value={couponCode} onChange={(e) => setCouponCode(e.target.value.toUpperCase())} maxLength={40} placeholder="WELCOME10" /></div>
          </Card>
        )}
      </div>

      {/* Right: order summary + actions */}
      <Card className="h-fit p-5 space-y-4">
        <h2 className="text-sm font-semibold text-ink">Order summary</h2>
        <div className="space-y-2 text-sm text-muted">
          <div className="flex justify-between"><span>Subtotal ({lines.reduce((t, l) => t + l.quantity, 0)} items)</span><span className="tabular-nums text-ink">{formatMoney(currency, subtotal)}</span></div>
          <div className="flex justify-between"><span>Shipping</span><span className="tabular-nums text-ink">{shipping === 0 ? <span className="text-success font-medium">Free</span> : formatMoney(currency, shipping)}</span></div>
          {shipping > 0 && <p className="text-[11px]">Free shipping on orders above {formatMoney(currency, 99900)}</p>}
        </div>
        <div className="flex justify-between border-t border-line pt-3 text-base font-semibold text-ink">
          <span>Total</span><span className="tabular-nums">{formatMoney(currency, total)}</span>
        </div>

        {error && <p role="alert" className="rounded-lg border border-danger/20 bg-danger-soft px-3 py-2 text-xs text-danger">{error}</p>}

        {step === "cart" && (
          <Button size="lg" className="w-full" onClick={() => { setError(""); setStep("address"); }}>
            Proceed to checkout →
          </Button>
        )}

        {step === "address" && (
          <div className="space-y-2">
            <Button size="lg" className="w-full" disabled={busy || paymentMethod === "razorpay" || !contact.name || !contact.email || !contact.phone || !address.line1 || !address.city || !address.state || !address.postalCode} onClick={placeOrder}>
              {busy ? "Placing order…" : "Place order"}
            </Button>
            <Button variant="secondary" size="sm" className="w-full" onClick={() => { setStep("cart"); setError(""); }}>← Back to cart</Button>
          </div>
        )}
      </Card>
    </div>
  );
}
