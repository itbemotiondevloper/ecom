"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { ChevronLeft, ChevronRight, RefreshCw, Search, ShoppingBag } from "lucide-react";
import { apiFetch } from "@/lib/api/client";
import { formatCurrency, formatDate } from "@/lib/format";
import { StatusBadge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/form";
import { Input } from "@/components/ui/form";
import { Card } from "@/components/ui/card";
import { Table, TableWrapper, TBody, TD, TH, THead, TR } from "@/components/ui/table";
import { EmptyState, ErrorState, TableSkeleton } from "@/components/ui/feedback";

type OrderRow = {
  id: string; orderNumber: string; customerName: string; customerEmail: string; status: string;
  paymentStatus: string; fulfillmentStatus: string; totalMinor: number; currency: string; itemCount: number; createdAt: string | null;
};

export function OrdersClient() {
  const [rows, setRows] = useState<OrderRow[]>([]);
  const [nextCursor, setNextCursor] = useState<string | undefined>();
  const [history, setHistory] = useState<(string | undefined)[]>([undefined]);
  const [pageIndex, setPageIndex] = useState(0);
  const [status, setStatus] = useState("");
  const [paymentStatus, setPaymentStatus] = useState("");
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [reloadKey, setReloadKey] = useState(0);

  const load = useCallback(async (cursor?: string) => {
    if (!cursor) { setHistory([undefined]); setPageIndex(0); }
    setLoading(true); setError("");
    try {
      const params = new URLSearchParams({ limit: "25" });
      if (cursor) params.set("cursor", cursor);
      if (status) params.set("status", status);
      if (paymentStatus) params.set("paymentStatus", paymentStatus);
      const result = await apiFetch<{ items: OrderRow[]; nextCursor: string | null }>(`/api/v1/admin/orders?${params.toString()}`);
      setRows(result.items); setNextCursor(result.nextCursor ?? undefined);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not load orders.");
    } finally {
      setLoading(false);
    }
  }, [status, paymentStatus]);

  // Fetching a page is an external-system subscription, so state updates happen in the async callback.
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { void load(undefined); }, [load, reloadKey]);

  const filtered = rows.filter((row) => !search.trim() || `${row.orderNumber} ${row.customerName} ${row.customerEmail}`.toLowerCase().includes(search.trim().toLowerCase()));

  return (
    <Card>
      <div className="flex flex-col gap-2 border-b border-line p-3 sm:flex-row sm:items-center">
        <div className="flex flex-1 flex-wrap items-center gap-2">
          <div className="relative min-w-48 flex-1 sm:max-w-xs">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted" />
            <Input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search this page…" className="h-8 pl-8 text-xs" />
          </div>
          <Select value={status} onChange={(event) => setStatus(event.target.value)} className="h-8 w-auto text-xs">
            <option value="">All statuses</option>
            {["pending", "confirmed", "processing", "partially_fulfilled", "fulfilled", "completed", "cancelled"].map((value) => <option key={value} value={value}>{value.replaceAll("_", " ")}</option>)}
          </Select>
          <Select value={paymentStatus} onChange={(event) => setPaymentStatus(event.target.value)} className="h-8 w-auto text-xs">
            <option value="">All payments</option>
            {["pending", "authorized", "partially_paid", "paid", "failed", "partially_refunded", "refunded", "cod_due", "cod_collected"].map((value) => <option key={value} value={value}>{value.replaceAll("_", " ")}</option>)}
          </Select>
          <Button variant="ghost" size="icon-sm" aria-label="Refresh" onClick={() => setReloadKey((value) => value + 1)} disabled={loading}><RefreshCw className={loading ? "animate-spin" : undefined} /></Button>
        </div>
        <span className="text-[11px] text-muted">{filtered.length} on this page</span>
      </div>

      {loading ? <TableSkeleton rows={7} columns={7} /> : error ? <ErrorState description={error} onRetry={() => setReloadKey((value) => value + 1)} /> : rows.length === 0 ? (
        <EmptyState icon={<ShoppingBag className="size-5" />} title="No orders yet" description="Orders placed through the storefront will appear here for fulfilment, payment tracking and cancellation." />
      ) : (
        <>
          <TableWrapper>
            <Table className="min-w-[860px]">
              <THead><TR><TH>Order</TH><TH>Customer</TH><TH>Status</TH><TH>Payment</TH><TH>Fulfilment</TH><TH className="text-right">Items</TH><TH className="text-right">Total</TH><TH>Placed</TH></TR></THead>
              <TBody>
                {filtered.map((row) => (
                  <TR key={row.id}>
                    <TD><Link href={`/admin/orders/${row.id}`} className="font-medium text-brand hover:underline">{row.orderNumber}</Link></TD>
                    <TD><span className="block max-w-48 truncate text-ink">{row.customerName}</span><span className="block max-w-48 truncate text-[11px] text-muted">{row.customerEmail || "—"}</span></TD>
                    <TD><StatusBadge status={row.status} /></TD>
                    <TD><StatusBadge status={row.paymentStatus} /></TD>
                    <TD><StatusBadge status={row.fulfillmentStatus} /></TD>
                    <TD className="text-right tabular-nums">{row.itemCount}</TD>
                    <TD className="text-right font-medium text-ink tabular-nums">{formatCurrency(row.totalMinor, row.currency, { maximumFractionDigits: 2 })}</TD>
                    <TD className="whitespace-nowrap text-xs text-muted">{formatDate(row.createdAt)}</TD>
                  </TR>
                ))}
              </TBody>
            </Table>
          </TableWrapper>
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line px-4 py-3">
            <p className="text-xs text-muted">Page {pageIndex + 1} · {filtered.length} shown</p>
            <div className="flex items-center gap-2">
              <Button variant="secondary" size="sm" disabled={pageIndex === 0 || loading} onClick={() => { const next = pageIndex - 1; setPageIndex(next); void load(history[next]); }}><ChevronLeft /> Previous</Button>
              <Button variant="secondary" size="sm" disabled={!nextCursor || loading} onClick={() => { const cursor = nextCursor; setHistory((current) => [...current.slice(0, pageIndex + 1), cursor]); setPageIndex((value) => value + 1); void load(cursor); }}>Next <ChevronRight /></Button>
            </div>
          </div>
        </>
      )}
    </Card>
  );
}
