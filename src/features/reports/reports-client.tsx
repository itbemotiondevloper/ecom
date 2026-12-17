"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { BarChart3, Download, Package, ShoppingCart, TrendingUp, Users } from "lucide-react";
import { formatCurrency, formatDate } from "@/lib/format";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/form";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableWrapper, TBody, TD, TH, THead, TR } from "@/components/ui/table";
import { EmptyState } from "@/components/ui/feedback";

type SeriesPoint = { date: string; revenueMinor: number; orders: number };
type ProductRow = { id: string; name: string; quantity: number; revenueMinor: number; currency: string };
type Reports = {
  currency: string;
  range: { from: string; to: string; days: number };
  sales: {
    orders: number; cancelled: number; paidRevenueMinor: number; cancelledValueMinor: number; grossRevenueMinor: number;
    averageOrderValueMinor: number; series: SeriesPoint[]; topProducts: ProductRow[];
    paymentBreakdown: { status: string; count: number }[]; windowOrders: number; truncated: boolean;
  };
  payments: { totalCount: number; totalAmountMinor: number; byStatus: { status: string; count: number; amountMinor: number }[] };
  customers: { total: number; newInRange: number };
  inventory: { records: number; lowStock: number; outOfStock: number; trackedUnits: number; window: boolean };
};

export function ReportsClient({ reports, canExport, from, to }: { reports: Reports; canExport: boolean; from: string; to: string }) {
  const router = useRouter();
  const [range, setRange] = useState({ from: from.slice(0, 10), to: to.slice(0, 10) });
  const sales = reports.sales;

  function apply(event: FormEvent) {
    event.preventDefault();
    const params = new URLSearchParams({ from: range.from, to: range.to });
    router.push(`/admin/reports?${params.toString()}`);
  }

  const exportHref = (type: string) => `/api/v1/admin/reports/export/${type}?from=${encodeURIComponent(range.from)}&to=${encodeURIComponent(range.to)}`;

  return (
    <div className="space-y-4">
      <Card>
        <form onSubmit={apply} className="flex flex-wrap items-end gap-2 p-3">
          <div className="space-y-1">
            <label htmlFor="report-from" className="text-[11px] font-medium text-muted">From</label>
            <Input id="report-from" type="date" value={range.from} onChange={(event) => setRange((current) => ({ ...current, from: event.target.value }))} className="h-8 w-auto text-xs" />
          </div>
          <div className="space-y-1">
            <label htmlFor="report-to" className="text-[11px] font-medium text-muted">To</label>
            <Input id="report-to" type="date" value={range.to} onChange={(event) => setRange((current) => ({ ...current, to: event.target.value }))} className="h-8 w-auto text-xs" />
          </div>
          <Button size="sm" type="submit">Apply range</Button>
          <span className="text-[11px] text-muted">{reports.range.days} day{reports.range.days === 1 ? "" : "s"} · timezone of the server</span>
          {canExport && (
            <div className="ml-auto flex flex-wrap items-center gap-2">
              <a href={exportHref("orders")} className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-line bg-surface px-2.5 text-xs font-medium text-ink hover:bg-surface-2"><Download className="size-3.5" /> Orders CSV</a>
              <a href={exportHref("customers")} className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-line bg-surface px-2.5 text-xs font-medium text-ink hover:bg-surface-2"><Download className="size-3.5" /> Customers CSV</a>
              <a href={exportHref("inventory")} className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-line bg-surface px-2.5 text-xs font-medium text-ink hover:bg-surface-2"><Download className="size-3.5" /> Inventory CSV</a>
            </div>
          )}
        </form>
      </Card>

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Metric label="Gross order value" value={formatCurrency(sales.grossRevenueMinor, reports.currency, { maximumFractionDigits: 2 })} hint={`${sales.orders} orders, ${sales.cancelled} cancelled`} icon={<ShoppingCart className="size-4" />} />
        <Metric label="Paid revenue" value={formatCurrency(sales.paidRevenueMinor, reports.currency, { maximumFractionDigits: 2 })} hint="Payment status: paid" icon={<TrendingUp className="size-4" />} />
        <Metric label="Average order value" value={formatCurrency(sales.averageOrderValueMinor, reports.currency, { maximumFractionDigits: 2 })} hint="Gross value / orders" icon={<BarChart3 className="size-4" />} />
        <Metric label="New customers" value={String(reports.customers.newInRange)} hint={`${reports.customers.total} total profiles`} icon={<Users className="size-4" />} />
      </div>

      <div className="grid gap-4 xl:grid-cols-3">
        <Card className="xl:col-span-2">
          <CardHeader><div><CardTitle>Revenue over time</CardTitle><p className="text-xs text-muted">Paid order value per day{sales.truncated ? " · latest 2,000 orders" : ""}</p></div></CardHeader>
          <CardContent>
            {sales.series.every((point) => point.revenueMinor === 0) ? (
              <EmptyState title="No paid revenue in this range" description="Once paid orders exist for the selected dates, daily revenue will chart here." />
            ) : (
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={sales.series} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
                    <defs>
                      <linearGradient id="reportRevenue" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="var(--color-brand)" stopOpacity={0.25} />
                        <stop offset="100%" stopColor="var(--color-brand)" stopOpacity={0} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--color-line)" vertical={false} />
                    <XAxis dataKey="date" tick={{ fontSize: 10, fill: "var(--color-muted)" }} tickLine={false} axisLine={false} tickFormatter={(value: string) => value.slice(5)} minTickGap={24} />
                    <YAxis tick={{ fontSize: 10, fill: "var(--color-muted)" }} tickLine={false} axisLine={false} tickFormatter={(value: number) => `${Math.round(value / 100 / 1000)}k`} />
                    <Tooltip formatter={(value) => formatCurrency(typeof value === "number" ? value : Number(value ?? 0), reports.currency, { maximumFractionDigits: 2 })} labelFormatter={(label) => formatDate(String(label ?? ""))} contentStyle={{ fontSize: 12, borderRadius: 8, border: "1px solid var(--color-line)", background: "var(--color-surface)" }} />
                    <Area type="monotone" dataKey="revenueMinor" stroke="var(--color-brand)" strokeWidth={2} fill="url(#reportRevenue)" />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle>Order payment state</CardTitle></CardHeader>
          <CardContent className="space-y-2">
            {sales.paymentBreakdown.length === 0 ? <p className="text-sm text-muted">No orders in this range.</p> : sales.paymentBreakdown.map((entry) => {
              const percent = sales.orders > 0 ? Math.round((entry.count / sales.orders) * 100) : 0;
              return (
                <div key={entry.status}>
                  <div className="flex items-center justify-between text-xs"><span className="capitalize text-ink-soft">{entry.status.replaceAll("_", " ")}</span><span className="tabular-nums text-muted">{entry.count} · {percent}%</span></div>
                  <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-surface-2"><div className="h-full rounded-full bg-brand" style={{ width: `${percent}%` }} /></div>
                </div>
              );
            })}
            <div className="mt-3 border-t border-line pt-3 text-xs text-muted">
              <p>{reports.payments.totalCount} gateway payments recorded all-time.</p>
              <p>{formatCurrency(reports.payments.totalAmountMinor, reports.currency, { maximumFractionDigits: 2 })} captured across all statuses.</p>
            </div>
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-4 xl:grid-cols-3">
        <Card className="xl:col-span-2">
          <CardHeader><div><CardTitle>Best-selling products</CardTitle><p className="text-xs text-muted">By line revenue in the selected range, cancelled orders excluded.</p></div></CardHeader>
          {sales.topProducts.length === 0 ? <EmptyState title="No product sales yet" description="Product performance appears after orders include line items." /> : (
            <TableWrapper>
              <Table>
                <THead><TR><TH>Product</TH><TH className="text-right">Units</TH><TH className="text-right">Revenue</TH></TR></THead>
                <TBody>
                  {sales.topProducts.map((product) => (
                    <TR key={product.id}>
                      <TD className="max-w-72 truncate font-medium text-ink">{product.name}</TD>
                      <TD className="text-right tabular-nums">{product.quantity}</TD>
                      <TD className="text-right font-medium text-ink tabular-nums">{formatCurrency(product.revenueMinor, product.currency, { maximumFractionDigits: 2 })}</TD>
                    </TR>
                  ))}
                </TBody>
              </Table>
            </TableWrapper>
          )}
        </Card>

        <div className="space-y-4">
          <Card>
            <CardHeader><div className="flex items-center justify-between"><CardTitle>Inventory health</CardTitle><Link href="/admin/inventory" className="text-[11px] text-brand hover:underline">Open inventory</Link></div></CardHeader>
            <CardContent className="space-y-2 text-sm">
              <Row label="Stock records" value={String(reports.inventory.records)} />
              <Row label="Low stock" value={String(reports.inventory.lowStock)} tone="warning" />
              <Row label="Out of stock" value={String(reports.inventory.outOfStock)} tone="danger" />
              <Row label="Tracked units" value={String(reports.inventory.trackedUnits)} />
              {reports.inventory.window && <p className="pt-1 text-[11px] text-muted">Based on the latest 500 updated records.</p>}
            </CardContent>
          </Card>
          <Card>
            <CardHeader><CardTitle>Operational notes</CardTitle></CardHeader>
            <CardContent className="space-y-2 text-xs text-muted">
              <p className="flex items-center gap-1.5"><Package className="size-3.5" /> {sales.cancelled} orders cancelled in this range ({formatCurrency(sales.cancelledValueMinor, reports.currency)}).</p>
              <p className="flex items-center gap-1.5"><ShoppingCart className="size-3.5" /> {sales.orders} orders recorded; {sales.orders - sales.cancelled} net of cancellations.</p>
              <p className="flex items-center gap-1.5"><BarChart3 className="size-3.5" /> Charts use up to the latest 2,000 orders in range.</p>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}

function Metric({ label, value, hint, icon }: { label: string; value: string; hint: string; icon: React.ReactNode }) {
  return (
    <Card className="p-4">
      <div className="flex items-center justify-between"><p className="text-[11px] font-medium uppercase tracking-wide text-muted">{label}</p><span className="text-muted">{icon}</span></div>
      <p className="mt-1 text-xl font-semibold text-ink tabular-nums">{value}</p>
      <p className="text-[11px] text-muted">{hint}</p>
    </Card>
  );
}

function Row({ label, value, tone }: { label: string; value: string; tone?: "warning" | "danger" }) {
  return (
    <div className="flex items-center justify-between border-b border-line pb-1.5 last:border-0 last:pb-0">
      <span className="text-ink-soft">{label}</span>
      <Badge variant={tone === "danger" ? "danger" : tone === "warning" ? "warning" : "neutral"}>{value}</Badge>
    </div>
  );
}
