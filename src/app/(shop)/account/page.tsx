"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

interface CustomerProfile {
  id: string;
  email: string;
  fullName: string;
  phone: string;
}

interface CustomerOrder {
  id: string;
  orderNumber: string;
  status: string;
  paymentStatus: string;
  totalMinor: number;
  currency: string;
  createdAt: string;
}

interface CustomerAddress {
  id: string;
  label: string;
  fullName: string;
  phone: string;
  line1: string;
  city: string;
  state: string;
  postalCode: string;
  country: string;
}

function formatMoney(minor: number, currency = "INR") {
  return new Intl.NumberFormat("en-IN", { style: "currency", currency, maximumFractionDigits: 2 }).format(minor / 100);
}

export default function CustomerAccountPage() {
  const router = useRouter();
  const [tab, setTab] = useState<"overview" | "orders" | "addresses" | "wishlist" | "profile">("overview");
  const [loading, setLoading] = useState(true);
  const [profile, setProfile] = useState<CustomerProfile | null>(null);
  const [orders, setOrders] = useState<CustomerOrder[]>([]);
  const [addresses, setAddresses] = useState<CustomerAddress[]>([]);
  const [wishlistIds, setWishlistIds] = useState<string[]>([]);
  const [addrForm, setAddrForm] = useState({ label: "Home", fullName: "", phone: "", line1: "", city: "", state: "", postalCode: "" });
  const [profileMsg, setProfileMsg] = useState("");

  useEffect(() => {
    (async () => {
      try {
        const meRes = await fetch("/api/v1/storefront/auth/me", { cache: "no-store" });
        const meJson = (await meRes.json()) as { data?: { customer: CustomerProfile | null } };
        if (!meJson.data?.customer) {
          router.replace("/account/login");
          return;
        }
        setProfile(meJson.data.customer);
        const [ordRes, addrRes, wishRes] = await Promise.all([
          fetch("/api/v1/storefront/account/orders", { cache: "no-store" }),
          fetch("/api/v1/storefront/account/addresses", { cache: "no-store" }),
          fetch("/api/v1/storefront/account/wishlist", { cache: "no-store" }),
        ]);
        const ordJson = (await ordRes.json()) as { data?: { orders: CustomerOrder[] } };
        const addrJson = (await addrRes.json()) as { data?: { addresses: CustomerAddress[] } };
        const wishJson = (await wishRes.json()) as { data?: { productIds: string[] } };
        setOrders(ordJson.data?.orders ?? []);
        setAddresses(addrJson.data?.addresses ?? []);
        setWishlistIds(wishJson.data?.productIds ?? []);
      } finally {
        setLoading(false);
      }
    })();
  }, [router]);

  const logout = async () => {
    await fetch("/api/v1/storefront/auth/logout", { method: "POST" });
    router.replace("/account/login");
    router.refresh();
  };

  const addAddress = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch("/api/v1/storefront/account/addresses", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(addrForm),
    });
    const json = (await res.json()) as { success: boolean; data?: CustomerAddress };
    if (res.ok && json.success && json.data) {
      setAddresses((prev) => [...prev, json.data!]);
      setAddrForm({ label: "Home", fullName: "", phone: "", line1: "", city: "", state: "", postalCode: "" });
    }
  };

  const deleteAddress = async (id: string) => {
    await fetch(`/api/v1/storefront/account/addresses?id=${encodeURIComponent(id)}`, { method: "DELETE" });
    setAddresses((prev) => prev.filter((a) => a.id !== id));
  };

  const saveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile) return;
    setProfileMsg("");
    const res = await fetch("/api/v1/storefront/account/profile", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ fullName: profile.fullName, phone: profile.phone }),
    });
    if (res.ok) setProfileMsg("Profile updated.");
  };

  if (loading) {
    return <div className="py-12 text-xs uppercase tracking-[0.14em] text-[var(--sf-muted)]">Loading account…</div>;
  }

  if (!profile) return null;

  return (
    <div className="space-y-8 pb-12">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[var(--sf-border)] pb-6">
        <div>
          <p className="text-[11px] uppercase tracking-[0.16em] text-[var(--sf-muted)]">Account</p>
          <h1 className="mt-1 text-3xl font-light tracking-tight text-[var(--sf-ink)]">{profile.fullName}</h1>
          <p className="mt-1 text-xs text-[var(--sf-muted)]">{profile.email}</p>
        </div>
        <button
          type="button"
          onClick={logout}
          className="border border-[var(--sf-border)] px-5 py-2 text-[11px] uppercase tracking-[0.12em] text-[var(--sf-ink)] hover:border-[var(--sf-ink)]"
        >
          Sign Out
        </button>
      </div>

      <div className="flex flex-wrap gap-3 border-b border-[var(--sf-border)] pb-4 text-[11px] uppercase tracking-[0.12em]">
        {(["overview", "orders", "addresses", "wishlist", "profile"] as const).map((t) => (
          <button
            key={t}
            type="button"
            onClick={() => setTab(t)}
            className={`px-4 py-2 ${tab === t ? "bg-[var(--sf-ink)] text-white" : "text-[var(--sf-muted)] hover:text-[var(--sf-ink)]"}`}
          >
            {t}
          </button>
        ))}
      </div>

      {tab === "overview" && (
        <div className="grid gap-6 md:grid-cols-2">
          <div className="border border-[var(--sf-border)] bg-[var(--sf-surface)] p-6">
            <h2 className="text-xs uppercase tracking-[0.14em] text-[var(--sf-muted)]">Recent Orders</h2>
            <p className="mt-3 text-2xl font-light text-[var(--sf-ink)]">{orders.length}</p>
            <button type="button" onClick={() => setTab("orders")} className="mt-4 text-xs underline underline-offset-4">
              View order history
            </button>
          </div>
          <div className="border border-[var(--sf-border)] bg-[var(--sf-surface)] p-6">
            <h2 className="text-xs uppercase tracking-[0.14em] text-[var(--sf-muted)]">Saved Addresses</h2>
            <p className="mt-3 text-2xl font-light text-[var(--sf-ink)]">{addresses.length}</p>
            <button type="button" onClick={() => setTab("addresses")} className="mt-4 text-xs underline underline-offset-4">
              Manage addresses
            </button>
          </div>
        </div>
      )}

      {tab === "orders" && (
        <div className="space-y-4">
          {orders.length === 0 ? (
            <div className="border border-[var(--sf-border)] bg-[var(--sf-surface)] p-8 text-center text-xs text-[var(--sf-muted)]">
              You have not placed any orders yet.{" "}
              <Link href="/products" className="text-[var(--sf-ink)] underline">Start shopping</Link>
            </div>
          ) : (
            orders.map((order) => (
              <Link key={order.id} href={`/account/orders/${order.id}`} className="flex flex-wrap items-center justify-between gap-4 border border-[var(--sf-border)] bg-[var(--sf-surface)] p-5 text-xs transition-colors hover:border-[var(--sf-ink)]">
                <div>
                  <p className="font-mono font-medium text-[var(--sf-ink)]">{order.orderNumber}</p>
                  <p className="mt-1 text-[var(--sf-muted)]">{new Date(order.createdAt).toLocaleDateString()} · {order.status}</p>
                </div>
                <p className="text-sm text-[var(--sf-ink)]">{formatMoney(order.totalMinor, order.currency)}</p>
              </Link>
            ))
          )}
        </div>
      )}

      {tab === "addresses" && (
        <div className="grid gap-8 lg:grid-cols-2">
          <div className="space-y-4">
            {addresses.map((addr) => (
              <div key={addr.id} className="flex items-start justify-between border border-[var(--sf-border)] bg-[var(--sf-surface)] p-5 text-xs">
                <div>
                  <p className="font-medium text-[var(--sf-ink)]">{addr.label} · {addr.fullName}</p>
                  <p className="mt-1 text-[var(--sf-muted)]">{addr.line1}, {addr.city}, {addr.state} {addr.postalCode}</p>
                  <p className="mt-1 text-[var(--sf-muted)]">{addr.phone}</p>
                </div>
                <button type="button" onClick={() => deleteAddress(addr.id)} className="text-rose-700 underline">Remove</button>
              </div>
            ))}
          </div>
          <form onSubmit={addAddress} className="space-y-3 border border-[var(--sf-border)] bg-[var(--sf-surface)] p-6">
            <h3 className="text-xs uppercase tracking-[0.14em] text-[var(--sf-ink)]">Add Address</h3>
            <input required placeholder="Label (e.g. Home)" value={addrForm.label} onChange={(e) => setAddrForm({ ...addrForm, label: e.target.value })} className="h-10 w-full border border-[var(--sf-border)] bg-[var(--sf-bg)] px-3 text-xs" />
            <input required placeholder="Full name" value={addrForm.fullName} onChange={(e) => setAddrForm({ ...addrForm, fullName: e.target.value })} className="h-10 w-full border border-[var(--sf-border)] bg-[var(--sf-bg)] px-3 text-xs" />
            <input required placeholder="Phone" value={addrForm.phone} onChange={(e) => setAddrForm({ ...addrForm, phone: e.target.value })} className="h-10 w-full border border-[var(--sf-border)] bg-[var(--sf-bg)] px-3 text-xs" />
            <input required placeholder="Address line 1" value={addrForm.line1} onChange={(e) => setAddrForm({ ...addrForm, line1: e.target.value })} className="h-10 w-full border border-[var(--sf-border)] bg-[var(--sf-bg)] px-3 text-xs" />
            <div className="grid grid-cols-3 gap-2">
              <input required placeholder="City" value={addrForm.city} onChange={(e) => setAddrForm({ ...addrForm, city: e.target.value })} className="h-10 border border-[var(--sf-border)] bg-[var(--sf-bg)] px-3 text-xs" />
              <input required placeholder="State" value={addrForm.state} onChange={(e) => setAddrForm({ ...addrForm, state: e.target.value })} className="h-10 border border-[var(--sf-border)] bg-[var(--sf-bg)] px-3 text-xs" />
              <input required placeholder="Postal code" value={addrForm.postalCode} onChange={(e) => setAddrForm({ ...addrForm, postalCode: e.target.value })} className="h-10 border border-[var(--sf-border)] bg-[var(--sf-bg)] px-3 text-xs" />
            </div>
            <button type="submit" className="h-10 w-full bg-[var(--sf-accent)] text-xs uppercase tracking-[0.12em] text-white">Save Address</button>
          </form>
        </div>
      )}

      {tab === "wishlist" && (
        <div className="space-y-3">
          {wishlistIds.length === 0 ? (
            <div className="border border-[var(--sf-border)] bg-[var(--sf-surface)] p-8 text-center text-xs text-[var(--sf-muted)]">
              Your wishlist is empty. <Link href="/products" className="text-[var(--sf-ink)] underline">Browse products</Link>
            </div>
          ) : (
            wishlistIds.map((pid) => (
              <div key={pid} className="flex items-center justify-between border border-[var(--sf-border)] bg-[var(--sf-surface)] p-4 text-xs">
                <span className="font-mono text-[var(--sf-ink)]">Product ID: {pid}</span>
                <button
                  type="button"
                  onClick={async () => {
                    await fetch("/api/v1/storefront/account/wishlist", {
                      method: "DELETE",
                      headers: { "Content-Type": "application/json" },
                      body: JSON.stringify({ productId: pid }),
                    });
                    setWishlistIds((prev) => prev.filter((id) => id !== pid));
                  }}
                  className="text-rose-700 underline"
                >
                  Remove
                </button>
              </div>
            ))
          )}
        </div>
      )}

      {tab === "profile" && (
        <form onSubmit={saveProfile} className="max-w-md space-y-4 border border-[var(--sf-border)] bg-[var(--sf-surface)] p-6">
          <div>
            <label className="mb-1 block text-[11px] uppercase tracking-[0.12em] text-[var(--sf-muted)]">Full name</label>
            <input required value={profile.fullName} onChange={(e) => setProfile({ ...profile, fullName: e.target.value })} className="h-10 w-full border border-[var(--sf-border)] bg-[var(--sf-bg)] px-3 text-xs" />
          </div>
          <div>
            <label className="mb-1 block text-[11px] uppercase tracking-[0.12em] text-[var(--sf-muted)]">Phone</label>
            <input value={profile.phone} onChange={(e) => setProfile({ ...profile, phone: e.target.value })} className="h-10 w-full border border-[var(--sf-border)] bg-[var(--sf-bg)] px-3 text-xs" />
          </div>
          {profileMsg && <p className="text-xs text-emerald-700">{profileMsg}</p>}
          <button type="submit" className="h-10 bg-[var(--sf-accent)] px-6 text-xs uppercase tracking-[0.12em] text-white">Save Changes</button>
        </form>
      )}
    </div>
  );
}
