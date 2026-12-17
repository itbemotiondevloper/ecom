"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useEffect, useState } from "react";

interface OrderDetail {
  id: string;
  orderNumber: string;
  status: string;
  paymentMethod: string;
  paymentStatus: string;
  fulfillmentStatus: string;
  subtotalMinor: number;
  discountMinor: number;
  shippingMinor: number;
  taxMinor: number;
  totalMinor: number;
  currency: string;
  createdAt: string;
  items: { productId: string; variantId: string; sku: string; name: string; quantity: number; unitPriceMinor: number; lineTotalMinor: number; currency: string }[];
  shippingAddress: { fullName: string; phone: string; line1: string; city: string; state: string; postalCode: string; country: string } | null;
}

function formatMoney(minor: number, currency = "INR") {
  return new Intl.NumberFormat("en-IN", { style: "currency", currency, maximumFractionDigits: 2 }).format(minor / 100);
}

export default function CustomerOrderDetailPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const [order, setOrder] = useState<OrderDetail | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    (async () => {
      try {
        const res = await fetch(`/api/v1/storefront/account/orders/${encodeURIComponent(params.id)}`, { cache: "no-store" });
        if (res.status === 401) {
          router.replace("/account/login");
          return;
        }
        const json = (await res.json()) as { success: boolean; data?: { order: OrderDetail }; error?: { message?: string } };
        if (!res.ok || !json.success || !json.data?.order) {
          setError(json.error?.message || "Order not found.");
          return;
        }
        setOrder(json.data.order);
      } catch {
        setError("Unable to load order.");
      } finally {
        setLoading(false);
      }
    })();
  }, [params.id, router]);

  if (loading) return <div className="py-12 text-xs uppercase tracking-[0.14em] text-[var(--sf-muted)]">Loading order…</div>;
  if (error || !order) {
    return (
      <div className="border border-[var(--sf-border)] bg-[var(--sf-surface)] p-8 text-center text-xs">
        <p className="text-rose-700">{error || "Order not found."}</p>
        <Link href="/account" className="mt-4 inline-block underline">Back to Account</Link>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-3xl space-y-8 pb-12">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[var(--sf-border)] pb-5">
        <div>
          <Link href="/account" className="text-[11px] uppercase tracking-[0.14em] text-[var(--sf-muted)] hover:text-[var(--sf-ink)]">← Back to Account</Link>
          <h1 className="mt-2 font-mono text-2xl font-normal text-[var(--sf-ink)]">{order.orderNumber}</h1>
          <p className="mt-1 text-xs text-[var(--sf-muted)]">
            {new Date(order.createdAt).toLocaleString()} · {order.status} · {order.paymentStatus}
          </p>
        </div>
        <p className="text-lg font-medium text-[var(--sf-ink)]">{formatMoney(order.totalMinor, order.currency)}</p>
      </div>

      <div className="divide-y divide-[var(--sf-border)] border-y border-[var(--sf-border)]">
        {order.items.map((item) => (
          <div key={item.variantId} className="flex items-center justify-between py-4 text-xs">
            <div>
              <p className="text-sm text-[var(--sf-ink)]">{item.name}</p>
              <p className="mt-1 text-[var(--sf-muted)]">SKU {item.sku} · Qty {item.quantity}</p>
            </div>
            <p className="text-[var(--sf-ink)]">{formatMoney(item.lineTotalMinor, item.currency)}</p>
          </div>
        ))}
      </div>

      <div className="grid gap-6 sm:grid-cols-2">
        {order.shippingAddress && (
          <div className="border border-[var(--sf-border)] bg-[var(--sf-surface)] p-5 text-xs">
            <p className="text-[11px] uppercase tracking-[0.14em] text-[var(--sf-muted)]">Shipping Address</p>
            <p className="mt-2 font-medium text-[var(--sf-ink)]">{order.shippingAddress.fullName}</p>
            <p className="mt-1 text-[var(--sf-ink-soft)]">{order.shippingAddress.line1}</p>
            <p className="text-[var(--sf-ink-soft)]">{order.shippingAddress.city}, {order.shippingAddress.state} {order.shippingAddress.postalCode}</p>
            <p className="mt-1 text-[var(--sf-muted)]">{order.shippingAddress.phone}</p>
          </div>
        )}
        <div className="border border-[var(--sf-border)] bg-[var(--sf-surface)] p-5 text-xs space-y-2">
          <p className="text-[11px] uppercase tracking-[0.14em] text-[var(--sf-muted)]">Summary</p>
          <div className="flex justify-between"><span>Subtotal</span><span>{formatMoney(order.subtotalMinor, order.currency)}</span></div>
          {order.discountMinor > 0 && <div className="flex justify-between text-emerald-700"><span>Discount</span><span>−{formatMoney(order.discountMinor, order.currency)}</span></div>}
          <div className="flex justify-between"><span>Shipping</span><span>{order.shippingMinor > 0 ? formatMoney(order.shippingMinor, order.currency) : "Free"}</span></div>
          <div className="flex justify-between border-t border-[var(--sf-border)] pt-2 font-medium text-[var(--sf-ink)]"><span>Total</span><span>{formatMoney(order.totalMinor, order.currency)}</span></div>
        </div>
      </div>
    </div>
  );
}
