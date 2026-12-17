"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import {
  AlertTriangle, ArrowDownRight, ArrowUpRight, Boxes, CalendarDays, CircleDollarSign, Clock, Image as ImageIcon,
  Package, Plus, ShoppingBag, TrendingUp, Users,
} from "lucide-react";
import { Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/feedback";
import { StatusBadge } from "@/components/ui/badge";
import { Table, TBody, TD, TH, THead, TR, TableWrapper } from "@/components/ui/table";
import { cn } from "@/lib/utils";
import type { DashboardMetrics } from "@/server/services/dashboard";

const statusColors: Record<string, string> = {
  pending: "#f59e0b", confirmed: "#0ea5e9", processing: "#6366f1", shipped: "#8b5cf6",
  delivered: "#10b981", completed: "#047857", cancelled: "#f43f5e",
};

function money(currency: string, minor: number) {
  try {
    return new Intl.NumberFormat("en-IN", { style: "currency", currency, maximumFractionDigits: 0 }).format(minor / 100);
  } catch {
    return `${currency} ${(minor / 100).toFixed(0)}`;
  }
}

function compactDate(iso: string) {
  return new Date(iso).toLocaleDateString("en-IN", { day: "2-digit", month: "short", timeZone: "UTC" });
}

function StatCard({ label, value, icon: Icon, hint, trend, href }: { label: string; value: string | number; icon: typeof Boxes; hint?: string; trend?: { value: number; label: string }; href?: string }) {
  const body = (
    <div className="group flex h-full flex-col justify-between gap-3 rounded-xl border border-line bg-surface p-4 shadow-card transition-colors hover:border-line-strong">
      <div className="flex items-start justify-between">
        <p className="text-xs font-medium text-muted">{label}</p>
        <span className="grid size-8 place-items-center rounded-lg bg-surface-2 text-muted transition-colors group-hover:bg-brand-soft group-hover:text-brand"><Icon className="size-4" /></span>
      </div>
      <div>
        <p className="text-2xl font-semibold tracking-tight text-ink">{value}</p>
        <div className="mt-1 flex items-center gap-1.5 text-[11px] text-muted">
          {trend && <span className={cn("inline-flex items-center gap-0.5 font-medium", trend.value >= 0 ? "text-success" : "text-danger")}>{trend.value >= 0 ? <ArrowUpRight className="size-3" /> : <ArrowDownRight className="size-3" />}{Math.abs(trend.value)}%</span>}
          <span>{hint}</span>
        </div>
      </div>
    </div>
  );
  return href ? <Link href={href}>{body}</Link> : body;
}

function DateRangeForm({ from, to }: { from: string; to: string }) {
  const router = useRouter();
  const [start, setStart] = useState(from.slice(0, 10));
  const [end, setEnd] = useState(to.slice(0, 10));
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        const params = new URLSearchParams();
        if (start) params.set("from", new Date(`${start}T00:00:00`).toISOString());
        if (end) params.set("to", new Date(`${end}T23:59:59`).toISOString());
        router.push(`/admin${params.size ? `?${params.toString()}` : ""}`);
      }}
      className="flex flex-wrap items-center gap-2"
    >
      <div className="flex items-center gap-2 rounded-lg border border-line bg-surface px-2.5 py-1.5 text-xs text-muted">
        <CalendarDays className="size-3.5" />
        <input aria-label="Start date" type="date" value={start} onChange={(event) => setStart(event.target.value)} className="bg-transparent text-xs text-ink outline-none" />
        <span>→</span>
        <input aria-label="End date" type="date" value={end} onChange={(event) => setEnd(event.target.value)} className="bg-transparent text-xs text-ink outline-none" />
      </div>
      <Button type="submit" size="sm" variant="secondary">Apply range</Button>
    </form>
  );
}

function SalesChart({ data, currency }: { data: DashboardMetrics["salesSeries"]; currency: string }) {
  const hasRevenue = data.some((item) => item.revenueMinor > 0);
  const hasOrders = data.some((item) => item.orders > 0);
  if (!hasRevenue && !hasOrders) {
    return <EmptyState icon={<TrendingUp className="size-5" />} title="No sales in this range" description="Revenue and order trends appear here once orders are recorded. Try widening the date range." className="py-10" />;
  }
  return (
    <div className="h-64 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={data} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
          <defs>
            <linearGradient id="revenueFill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#6366f1" stopOpacity={0.28} />
              <stop offset="100%" stopColor="#6366f1" stopOpacity={0} />
            </linearGradient>
          </defs>
          <CartesianGrid strokeDasharray="3 3" stroke="var(--line)" vertical={false} />
          <XAxis dataKey="date" tickFormatter={compactDate} tick={{ fontSize: 11, fill: "var(--muted)" }} axisLine={false} tickLine={false} minTickGap={24} />
          <YAxis tick={{ fontSize: 11, fill: "var(--muted)" }} axisLine={false} tickLine={false} tickFormatter={(value: number) => `${currency} ${Math.round(value / 100)}`} />
          <Tooltip
            formatter={(value, name) => [name === "Revenue" ? money(currency, Number(value)) : Number(value), name]}
            labelFormatter={(label) => new Date(String(label)).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric", timeZone: "UTC" })}
            contentStyle={{ background: "var(--surface)", border: "1px solid var(--line)", borderRadius: 8, fontSize: 12, color: "var(--ink)" }}
          />
          <Area type="monotone" dataKey="revenueMinor" name="Revenue" stroke="#6366f1" strokeWidth={2} fill="url(#revenueFill)" />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}

function StatusChart({ data }: { data: DashboardMetrics["statusBreakdown"] }) {
  const filtered = data.filter((item) => item.count > 0);
  if (filtered.length === 0) {
    return <EmptyState icon={<ShoppingBag className="size-5" />} title="No order status data" description="Order status distribution appears once orders are created." className="py-10" />;
  }
  return (
    <div className="flex flex-col items-center gap-2 sm:flex-row">
      <div className="h-48 w-full sm:w-1/2">
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie data={filtered} dataKey="count" nameKey="status" innerRadius={44} outerRadius={72} paddingAngle={2} stroke="var(--surface)" strokeWidth={2}>
              {filtered.map((item) => <Cell key={item.status} fill={statusColors[item.status] ?? "#94a3b8"} />)}
            </Pie>
            <Tooltip formatter={(value, name) => [Number(value), String(name)]} contentStyle={{ background: "var(--surface)", border: "1px solid var(--line)", borderRadius: 8, fontSize: 12, color: "var(--ink)" }} />
          </PieChart>
        </ResponsiveContainer>
      </div>
      <ul className="w-full space-y-1.5 sm:w-1/2">
        {data.map((item) => (
          <li key={item.status} className="flex items-center gap-2 text-xs">
            <span className="size-2 rounded-full" style={{ background: statusColors[item.status] ?? "#94a3b8" }} />
            <span className="flex-1 capitalize text-ink-soft">{item.status}</span>
            <span className="font-medium text-ink">{item.count}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function OrdersChart({ data }: { data: DashboardMetrics["salesSeries"] }) {
  const hasOrders = data.some((item) => item.orders > 0);
  if (!hasOrders) return <EmptyState icon={<ShoppingBag className="size-5" />} title="No order volume yet" description="Daily order volume will be charted here." className="py-6" />;
  return (
    <div className="h-40 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 4, right: 8, left: -20, bottom: 0 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="var(--line)" vertical={false} />
          <XAxis dataKey="date" tickFormatter={compactDate} tick={{ fontSize: 10, fill: "var(--muted)" }} axisLine={false} tickLine={false} minTickGap={28} />
          <YAxis allowDecimals={false} tick={{ fontSize: 10, fill: "var(--muted)" }} axisLine={false} tickLine={false} />
          <Tooltip labelFormatter={(label) => compactDate(String(label))} contentStyle={{ background: "var(--surface)", border: "1px solid var(--line)", borderRadius: 8, fontSize: 12, color: "var(--ink)" }} />
          <Bar dataKey="orders" name="Orders" fill="#818cf8" radius={[3, 3, 0, 0]} maxBarSize={18} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

export function DashboardView({ metrics, adminName, canViewOrders, canViewProducts, canViewMedia, canViewAudit }: {
  metrics: DashboardMetrics & { formattedFromDate: string; formattedToDate: string };
  adminName: string;
  canViewOrders: boolean;
  canViewProducts: boolean;
  canViewMedia: boolean;
  canViewAudit: boolean;
}) {
  const greeting = useMemo(() => {
    const hour = new Date().getHours();
    return hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening";
  }, []);
  const activeOrders = metrics.pendingOrders + metrics.processingOrders + metrics.shippedOrders;

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 xl:flex-row xl:items-end">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-brand">Store overview</p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-ink sm:text-[28px]">{greeting}, {adminName.split(" ")[0]}</h1>
          <p className="mt-1.5 text-sm text-muted">Live totals from your store records. Range: {metrics.formattedFromDate} – {metrics.formattedToDate}.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <DateRangeForm from={metrics.range.from} to={metrics.range.to} />
          <Link href="/admin/products/new" className={buttonVariants({ size: "sm" })}><Plus /> Add product</Link>
        </div>
      </div>

      <section aria-label="Key metrics" className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Revenue (paid)" value={money(metrics.currency, metrics.revenueMinor)} icon={CircleDollarSign} hint={`${metrics.paidOrderCount} paid orders in range`} />
        <StatCard label="Total orders" value={metrics.orders} icon={ShoppingBag} hint={`${activeOrders} active`} href={canViewOrders ? "/admin/orders" : undefined} />
        <StatCard label="Customers" value={metrics.customers} icon={Users} hint="All customer profiles" href="/admin/customers" />
        <StatCard label="Products" value={metrics.products} icon={Boxes} hint="Catalog records" href={canViewProducts ? "/admin/products" : undefined} />
      </section>

      <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Pending orders" value={metrics.pendingOrders} icon={Clock} hint="Awaiting confirmation" href={canViewOrders ? "/admin/orders?status=pending" : undefined} />
        <StatCard label="Completed orders" value={metrics.completedOrders} icon={ShoppingBag} hint="Successfully fulfilled" href={canViewOrders ? "/admin/orders?status=completed" : undefined} />
        <StatCard label="Cancelled orders" value={metrics.cancelledOrders} icon={AlertTriangle} hint="Cancelled or voided" href={canViewOrders ? "/admin/orders?status=cancelled" : undefined} />
        <StatCard label="Low stock" value={metrics.lowStockCount} icon={AlertTriangle} hint={`${metrics.outOfStockCount} out of stock`} href="/admin/inventory" />
      </section>

      <section className="grid gap-4 xl:grid-cols-3">
        <Card className="xl:col-span-2">
          <CardHeader>
            <div>
              <CardTitle>Revenue overview</CardTitle>
              <CardDescription>Paid revenue across the selected date range.</CardDescription>
            </div>
            <span className="inline-flex items-center gap-1 rounded-full bg-brand-soft px-2 py-0.5 text-[11px] font-medium text-brand-ink"><TrendingUp className="size-3" /> {metrics.range.days} days</span>
          </CardHeader>
          <CardContent><SalesChart data={metrics.salesSeries} currency={metrics.currency} /></CardContent>
        </Card>

        <Card>
          <CardHeader><div><CardTitle>Order status</CardTitle><CardDescription>Current distribution.</CardDescription></div></CardHeader>
          <CardContent><StatusChart data={metrics.statusBreakdown} /></CardContent>
        </Card>
      </section>

      <section className="grid gap-4 xl:grid-cols-3">
        <Card className="xl:col-span-2">
          <CardHeader>
            <div><CardTitle>Recent orders</CardTitle><CardDescription>Latest orders placed in your store.</CardDescription></div>
            {canViewOrders && <Link href="/admin/orders" className="text-xs font-medium text-brand hover:underline">View all</Link>}
          </CardHeader>
          {metrics.recentOrders.length === 0 ? (
            <EmptyState icon={<ShoppingBag className="size-5" />} title="No orders yet" description="Orders will appear here as customers check out. You can also create manual orders once order management is configured." />
          ) : (
            <TableWrapper>
              <Table className="min-w-[560px]">
                <THead><TR><TH>Order</TH><TH>Customer</TH><TH>Status</TH><TH>Payment</TH><TH className="text-right">Total</TH><TH>Placed</TH></TR></THead>
                <TBody>
                  {metrics.recentOrders.map((order) => (
                    <TR key={order.id}>
                      <TD className="font-medium text-ink">{order.number}</TD>
                      <TD>{order.customerName ?? "Guest"}</TD>
                      <TD><StatusBadge status={order.status} /></TD>
                      <TD><StatusBadge status={order.paymentStatus} /></TD>
                      <TD className="text-right font-medium text-ink">{money(order.currency, order.totalMinor)}</TD>
                      <TD className="whitespace-nowrap text-xs text-muted">{order.createdAt ? compactDate(order.createdAt) : "—"}</TD>
                    </TR>
                  ))}
                </TBody>
              </Table>
            </TableWrapper>
          )}
        </Card>

        <Card>
          <CardHeader><div><CardTitle>Order volume</CardTitle><CardDescription>Daily orders in range.</CardDescription></div></CardHeader>
          <CardContent><OrdersChart data={metrics.salesSeries} /></CardContent>
        </Card>
      </section>

      <section className="grid gap-4 lg:grid-cols-3">
        <Card>
          <CardHeader><div><CardTitle>Top products</CardTitle><CardDescription>By revenue in range.</CardDescription></div></CardHeader>
          {metrics.topProducts.length === 0 ? <EmptyState icon={<Package className="size-5" />} title="No product sales yet" description="Top sellers are calculated from order line items." className="py-8" /> : (
            <CardContent className="space-y-3">
              {metrics.topProducts.map((product, index) => (
                <div key={product.id} className="flex items-center gap-3">
                  <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-surface-2 text-xs font-semibold text-muted">{index + 1}</span>
                  <div className="min-w-0 flex-1"><p className="truncate text-sm font-medium text-ink">{product.name}</p><p className="text-[11px] text-muted">{product.quantity} sold</p></div>
                  <span className="text-sm font-medium text-ink">{money(product.currency, product.revenueMinor)}</span>
                </div>
              ))}
            </CardContent>
          )}
        </Card>

        <Card>
          <CardHeader><div><CardTitle>Quick actions</CardTitle><CardDescription>Common admin tasks.</CardDescription></div></CardHeader>
          <CardContent className="grid grid-cols-2 gap-2">
            <Link href="/admin/products/new" className="flex flex-col items-start gap-2 rounded-lg border border-line bg-surface-2 p-3 text-xs font-medium text-ink-soft transition-colors hover:border-brand/30 hover:bg-brand-soft hover:text-brand-ink"><Plus className="size-4" /> Add product</Link>
            <Link href="/admin/collections" className="flex flex-col items-start gap-2 rounded-lg border border-line bg-surface-2 p-3 text-xs font-medium text-ink-soft transition-colors hover:border-brand/30 hover:bg-brand-soft hover:text-brand-ink"><Boxes className="size-4" /> Collection</Link>
            {canViewMedia && <Link href="/admin/media" className="flex flex-col items-start gap-2 rounded-lg border border-line bg-surface-2 p-3 text-xs font-medium text-ink-soft transition-colors hover:border-brand/30 hover:bg-brand-soft hover:text-brand-ink"><ImageIcon className="size-4" /> Media library</Link>}
            <Link href="/admin/settings" className="flex flex-col items-start gap-2 rounded-lg border border-line bg-surface-2 p-3 text-xs font-medium text-ink-soft transition-colors hover:border-brand/30 hover:bg-brand-soft hover:text-brand-ink"><Clock className="size-4" /> Store settings</Link>
          </CardContent>
        </Card>

        <Card>
          <CardHeader><div><CardTitle>Recent activity</CardTitle><CardDescription>Administrative events.</CardDescription></div>{canViewAudit && <Link href="/admin/audit-logs" className="text-xs font-medium text-brand hover:underline">Audit log</Link>}</CardHeader>
          {metrics.activity.length === 0 ? <EmptyState icon={<Clock className="size-5" />} title="No recent activity" description="Actions such as product or role changes will be logged here." className="py-8" /> : (
            <CardContent className="space-y-3">
              {metrics.activity.map((event) => (
                <div key={event.id} className="flex gap-2.5">
                  <span className="mt-1.5 size-1.5 shrink-0 rounded-full bg-brand/70" />
                  <div className="min-w-0"><p className="truncate text-xs font-medium text-ink">{event.action.replaceAll(".", " · ").replaceAll("_", " ")}</p><p className="text-[11px] text-muted">{event.resourceType} · {new Date(event.timestamp).toLocaleString(undefined, { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" })}</p></div>
                </div>
              ))}
            </CardContent>
          )}
        </Card>
      </section>
    </div>
  );
}
