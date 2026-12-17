"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { ChevronLeft, ChevronRight, CreditCard, RefreshCw, RotateCcw, Search } from "lucide-react";
import { apiFetch } from "@/lib/api/client";
import { formatCurrency, formatDate } from "@/lib/format";
import { StatusBadge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/form";
import { Card } from "@/components/ui/card";
import { Table, TableWrapper, TBody, TD, TH, THead, TR } from "@/components/ui/table";
import { EmptyState, ErrorState, TableSkeleton } from "@/components/ui/feedback";

type PaymentRow = {
  id: string; orderId: string | null; orderNumber: string; provider: string; method: string | null; status: string;
  amountMinor: number; currency: string; providerPaymentId: string; failureReason: string; createdAt: string | null;
};
type RefundRow = { id: string; paymentId: string | null; orderId: string | null; orderNumber: string; amountMinor: number; currency: string; status: string; reason: string; createdAt: string | null };
type Summary = { totalCount: number; totalAmountMinor: number; byStatus: { status: string; count: number; amountMinor: number }[] };

export function PaymentsClient({ gatewayEnabled, summary }: { gatewayEnabled: boolean; summary: Summary }) {
  const [tab, setTab] = useState<"payments" | "refunds">("payments");
  return (
    <div className="space-y-4">
      {!gatewayEnabled && (
        <div className="rounded-lg border border-warning/20 bg-warning-soft px-4 py-3 text-sm text-warning">
          <p className="font-medium">Payment gateway not configured</p>
          <p className="mt-0.5 text-xs">Recorded payments are shown below. Add RAZORPAY_KEY_ID, RAZORPAY_KEY_SECRET and RAZORPAY_WEBHOOK_SECRET to enable live checkout, refunds and webhook verification.</p>
        </div>
      )}
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <SummaryCard label="Payments recorded" value={String(summary.totalCount)} hint="All gateways" />
        <SummaryCard label="Total captured" value={formatCurrency(summary.byStatus.find((entry) => entry.status === "paid")?.amountMinor ?? 0, "INR", { maximumFractionDigits: 2 })} hint="Status: paid" />
        <SummaryCard label="Pending" value={String(summary.byStatus.find((entry) => entry.status === "pending")?.count ?? 0)} hint="Awaiting confirmation" />
        <SummaryCard label="Refunded" value={formatCurrency(summary.byStatus.find((entry) => entry.status === "refunded")?.amountMinor ?? 0, "INR", { maximumFractionDigits: 2 })} hint="Status: refunded" />
      </div>
      <div className="inline-flex rounded-lg border border-line bg-surface p-0.5">
        <button type="button" onClick={() => setTab("payments")} className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium ${tab === "payments" ? "bg-brand text-white" : "text-muted hover:text-ink"}`}><CreditCard className="size-3.5" /> Payments</button>
        <button type="button" onClick={() => setTab("refunds")} className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium ${tab === "refunds" ? "bg-brand text-white" : "text-muted hover:text-ink"}`}><RotateCcw className="size-3.5" /> Refunds</button>
      </div>
      {tab === "payments" ? <PaymentsTable /> : <RefundsTable />}
    </div>
  );
}

function SummaryCard({ label, value, hint }: { label: string; value: string; hint: string }) {
  return (
    <Card className="p-4">
      <p className="text-[11px] font-medium uppercase tracking-wide text-muted">{label}</p>
      <p className="mt-1 text-xl font-semibold text-ink tabular-nums">{value}</p>
      <p className="text-[11px] text-muted">{hint}</p>
    </Card>
  );
}

function PaymentsTable() {
  const [rows, setRows] = useState<PaymentRow[]>([]);
  const [nextCursor, setNextCursor] = useState<string | undefined>();
  const [history, setHistory] = useState<(string | undefined)[]>([undefined]);
  const [pageIndex, setPageIndex] = useState(0);
  const [status, setStatus] = useState("");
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
      const result = await apiFetch<{ items: PaymentRow[]; nextCursor: string | null }>(`/api/v1/admin/payments?${params.toString()}`);
      setRows(result.items); setNextCursor(result.nextCursor ?? undefined);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not load payments.");
    } finally { setLoading(false); }
  }, [status]);

  // Fetching a page is an external-system subscription, so state updates happen in the async callback.
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { void load(undefined); }, [load, reloadKey]);

  const filtered = rows.filter((row) => !search.trim() || `${row.orderNumber} ${row.providerPaymentId} ${row.method ?? ""}`.toLowerCase().includes(search.trim().toLowerCase()));

  return (
    <Card>
      <div className="flex flex-col gap-2 border-b border-line p-3 sm:flex-row sm:items-center">
        <div className="flex flex-1 items-center gap-2">
          <div className="relative flex-1 sm:max-w-xs">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted" />
            <Input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search this page…" className="h-8 pl-8 text-xs" />
          </div>
          <Select value={status} onChange={(event) => setStatus(event.target.value)} className="h-8 w-auto text-xs">
            <option value="">All statuses</option>
            {["pending", "authorized", "partially_paid", "paid", "failed", "partially_refunded", "refunded", "cod_due", "cod_collected"].map((value) => <option key={value} value={value}>{value.replaceAll("_", " ")}</option>)}
          </Select>
          <Button variant="ghost" size="icon-sm" aria-label="Refresh" onClick={() => setReloadKey((value) => value + 1)} disabled={loading}><RefreshCw className={loading ? "animate-spin" : undefined} /></Button>
        </div>
        <span className="text-[11px] text-muted">{filtered.length} on this page</span>
      </div>
      {loading ? <TableSkeleton rows={6} columns={6} /> : error ? <ErrorState description={error} onRetry={() => setReloadKey((value) => value + 1)} /> : rows.length === 0 ? (
        <EmptyState icon={<CreditCard className="size-5" />} title="No payments recorded" description="Payments appear here once the storefront checkout records a transaction." />
      ) : (
        <>
          <TableWrapper>
            <Table className="min-w-[760px]">
              <THead><TR><TH>Order</TH><TH>Provider</TH><TH>Status</TH><TH className="text-right">Amount</TH><TH>Reference</TH><TH>Date</TH></TR></THead>
              <TBody>
                {filtered.map((row) => (
                  <TR key={row.id}>
                    <TD>{row.orderId ? <Link href={`/admin/orders/${row.orderId}`} className="font-medium text-brand hover:underline">{row.orderNumber || row.orderId.slice(0, 8)}</Link> : <span className="text-muted">—</span>}</TD>
                    <TD className="capitalize">{row.provider} <span className="text-[11px] text-muted">{row.method?.replaceAll("_", " ")}</span></TD>
                    <TD><StatusBadge status={row.status} /></TD>
                    <TD className="text-right font-medium text-ink tabular-nums">{formatCurrency(row.amountMinor, row.currency, { maximumFractionDigits: 2 })}</TD>
                    <TD className="max-w-40 truncate text-xs text-muted">{row.providerPaymentId || "—"}</TD>
                    <TD className="whitespace-nowrap text-xs text-muted">{formatDate(row.createdAt, true)}</TD>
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

function RefundsTable() {
  const [rows, setRows] = useState<RefundRow[]>([]);
  const [nextCursor, setNextCursor] = useState<string | undefined>();
  const [history, setHistory] = useState<(string | undefined)[]>([undefined]);
  const [pageIndex, setPageIndex] = useState(0);
  const [status, setStatus] = useState("");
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
      const result = await apiFetch<{ items: RefundRow[]; nextCursor: string | null }>(`/api/v1/admin/refunds?${params.toString()}`);
      setRows(result.items); setNextCursor(result.nextCursor ?? undefined);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not load refunds.");
    } finally { setLoading(false); }
  }, [status]);

  // Fetching a page is an external-system subscription, so state updates happen in the async callback.
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { void load(undefined); }, [load, reloadKey]);

  return (
    <Card>
      <div className="flex items-center justify-between gap-2 border-b border-line p-3">
        <Select value={status} onChange={(event) => setStatus(event.target.value)} className="h-8 w-auto text-xs">
          <option value="">All statuses</option>
          {["requested", "approved", "rejected", "processed", "failed"].map((value) => <option key={value} value={value}>{value}</option>)}
        </Select>
        <Button variant="ghost" size="icon-sm" aria-label="Refresh" onClick={() => setReloadKey((value) => value + 1)} disabled={loading}><RefreshCw className={loading ? "animate-spin" : undefined} /></Button>
      </div>
      {loading ? <TableSkeleton rows={5} columns={5} /> : error ? <ErrorState description={error} onRetry={() => setReloadKey((value) => value + 1)} /> : rows.length === 0 ? (
        <EmptyState icon={<RotateCcw className="size-5" />} title="No refunds" description="Refund requests and their approval state will be tracked here." />
      ) : (
        <>
          <TableWrapper>
            <Table className="min-w-[700px]">
              <THead><TR><TH>Order</TH><TH>Status</TH><TH className="text-right">Amount</TH><TH>Reason</TH><TH>Requested</TH></TR></THead>
              <TBody>
                {rows.map((row) => (
                  <TR key={row.id}>
                    <TD>{row.orderId ? <Link href={`/admin/orders/${row.orderId}`} className="font-medium text-brand hover:underline">{row.orderNumber || row.orderId.slice(0, 8)}</Link> : <span className="text-muted">—</span>}</TD>
                    <TD><StatusBadge status={row.status} /></TD>
                    <TD className="text-right font-medium text-ink tabular-nums">{formatCurrency(row.amountMinor, row.currency, { maximumFractionDigits: 2 })}</TD>
                    <TD className="max-w-64 truncate text-xs text-muted">{row.reason || "—"}</TD>
                    <TD className="whitespace-nowrap text-xs text-muted">{formatDate(row.createdAt, true)}</TD>
                  </TR>
                ))}
              </TBody>
            </Table>
          </TableWrapper>
          <div className="flex items-center justify-between border-t border-line px-4 py-3">
            <p className="text-xs text-muted">Page {pageIndex + 1}</p>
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
