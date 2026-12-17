"use client";

import { useCallback, useEffect, useState } from "react";
import { ChevronRight, MessageSquare, Plus, RefreshCw, Truck } from "lucide-react";
import { toast } from "sonner";
import { apiFetch } from "@/lib/api/client";
import { formatCurrency, formatDate } from "@/lib/format";
import { StatusBadge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Select, Textarea, Label } from "@/components/ui/form";
import { Card } from "@/components/ui/card";
import { Table, TableWrapper, TBody, TD, TH, THead, TR } from "@/components/ui/table";
import { EmptyState, ErrorState, TableSkeleton } from "@/components/ui/feedback";
import { CursorPagination } from "@/components/ui/tabs";
import { Dialog } from "@/components/ui/overlay";
import { ManualOrderDialog } from "@/features/admin/manual-order-dialog";

type OrderRow = { id: string; orderNumber: string; customerName: string; customerEmail: string; status: string; paymentStatus: string; fulfillmentStatus: string; totalMinor: number; currency: string; itemCount: number; createdAt: string | null };
type OrderItem = { sku: string; name: string; quantity: number; unitPriceMinor: number; lineTotalMinor: number; currency: string };
type OrderDetail = { order: OrderRow & { subtotalMinor: number; shippingMinor: number; discountMinor: number; taxMinor: number; couponCode: string | null; notes: string; internalNotes: string; cancelledReason: string | null; shippingAddress: Record<string, string> | null; items: OrderItem[] }; events: { id: string; type: string; fromStatus: string | null; toStatus: string | null; note: string; actorId: string; createdAt: string | null }[] };

const transitions: Record<string, string[]> = {
  pending: ["confirmed", "cancelled"],
  confirmed: ["processing", "cancelled"],
  processing: ["partially_fulfilled", "fulfilled", "cancelled"],
  partially_fulfilled: ["fulfilled", "cancelled"],
  fulfilled: ["completed"],
  completed: [], cancelled: [],
};

export function OrdersClient({ canUpdate, canCancel, canCreate }: { canUpdate?: boolean; canCancel?: boolean; canCreate?: boolean }) {
  const [items, setItems] = useState<OrderRow[]>([]);
  const [nextCursor, setNextCursor] = useState<string | undefined>();
  const [history, setHistory] = useState<(string | undefined)[]>([undefined]);
  const [pageIndex, setPageIndex] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [reloadKey, setReloadKey] = useState(0);
  const [statusFilter, setStatusFilter] = useState("");
  const [selected, setSelected] = useState<OrderDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [noteText, setNoteText] = useState("");
  const [noteLoading, setNoteLoading] = useState(false);
  const [cancelOpen, setCancelOpen] = useState(false);
  const [cancelReason, setCancelReason] = useState("");
  const [actionLoading, setActionLoading] = useState(false);
  const [manualOpen, setManualOpen] = useState(false);

  const load = useCallback(async (cursor?: string) => {
    setLoading(true); setError("");
    try {
      const params = new URLSearchParams({ limit: "25" });
      if (cursor) params.set("cursor", cursor);
      if (statusFilter) params.set("status", statusFilter);
      const result = await apiFetch<{ items: OrderRow[]; nextCursor: string | null }>(`/api/v1/admin/orders?${params}`);
      setItems(result.items); setNextCursor(result.nextCursor ?? undefined);
    } catch (e) { setError(e instanceof Error ? e.message : "Could not load orders"); }
    finally { setLoading(false); }
  }, [statusFilter]);

  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { void load(undefined); }, [load, reloadKey]);

  const openDetail = async (id: string) => {
    setDetailLoading(true);
    try {
      const result = await apiFetch<OrderDetail>(`/api/v1/admin/orders/${id}`);
      setSelected(result); setNoteText("");
    } catch { toast.error("Could not load order detail"); }
    finally { setDetailLoading(false); }
  };

  const changeStatus = async (orderId: string, status: string) => {
    setActionLoading(true);
    try {
      const result = await apiFetch<OrderDetail>(`/api/v1/admin/orders/${orderId}/status`, { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify({ status }) });
      setSelected(result); toast.success(`Order moved to ${status}`); setReloadKey((k) => k + 1);
    } catch (e) { toast.error(e instanceof Error ? e.message : "Status update failed"); }
    finally { setActionLoading(false); }
  };

  const addNote = async () => {
    if (!selected || !noteText.trim()) return;
    setNoteLoading(true);
    try {
      const result = await apiFetch<OrderDetail>(`/api/v1/admin/orders/${selected.order.id}/notes`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ note: noteText.trim() }) });
      setSelected(result); setNoteText(""); toast.success("Note added");
    } catch (e) { toast.error(e instanceof Error ? e.message : "Failed to add note"); }
    finally { setNoteLoading(false); }
  };

  const cancelOrder = async () => {
    if (!selected || !cancelReason.trim()) return;
    setActionLoading(true);
    try {
      const result = await apiFetch<OrderDetail>(`/api/v1/admin/orders/${selected.order.id}/cancel`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ reason: cancelReason }) });
      setSelected(result); setCancelOpen(false); setCancelReason(""); toast.success("Order cancelled"); setReloadKey((k) => k + 1);
    } catch (e) { toast.error(e instanceof Error ? e.message : "Cancel failed"); }
    finally { setActionLoading(false); }
  };

  return (
    <div className="grid gap-6 xl:grid-cols-[1fr_420px]">
      <div className="space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <Select value={statusFilter} onChange={(e) => { setStatusFilter(e.target.value); setHistory([undefined]); setPageIndex(0); }} className="h-8 w-auto text-xs">
            <option value="">All statuses</option>
            {["pending","confirmed","processing","partially_fulfilled","fulfilled","completed","cancelled"].map((s) => <option key={s} value={s}>{s.replace(/_/g, " ")}</option>)}
          </Select>
          <Button variant="ghost" size="icon-sm" onClick={() => setReloadKey((k) => k + 1)} disabled={loading}><RefreshCw className={loading ? "animate-spin" : undefined} /></Button>
          {canCreate && <Button size="sm" className="ml-auto" onClick={() => setManualOpen(true)}><Plus /> Create manual order</Button>}
        </div>
        <Card>
          {loading ? <TableSkeleton rows={6} columns={6} /> : error ? <ErrorState description={error} onRetry={() => setReloadKey((k) => k + 1)} /> : items.length === 0 ? (
            <EmptyState title="No orders yet" description="Orders placed on the storefront will appear here." />
          ) : (
            <>
              <TableWrapper>
                <Table className="min-w-[700px]">
                  <THead><TR><TH>Order</TH><TH>Customer</TH><TH>Status</TH><TH>Payment</TH><TH className="text-right">Total</TH><TH>Date</TH><TH className="w-8"></TH></TR></THead>
                  <TBody>
                    {items.map((order) => (
                      <TR key={order.id} className="cursor-pointer hover:bg-surface-2" onClick={() => void openDetail(order.id)}>
                        <TD className="font-medium text-ink">{order.orderNumber || order.id.slice(0, 8).toUpperCase()}</TD>
                        <TD><p className="text-sm text-ink">{order.customerName}</p><p className="text-xs text-muted">{order.customerEmail}</p></TD>
                        <TD><StatusBadge status={order.status} /></TD>
                        <TD><StatusBadge status={order.paymentStatus} /></TD>
                        <TD className="text-right tabular-nums font-medium">{formatCurrency(order.totalMinor, order.currency)}</TD>
                        <TD className="text-xs text-muted whitespace-nowrap">{formatDate(order.createdAt)}</TD>
                        <TD><ChevronRight className="size-4 text-muted" /></TD>
                      </TR>
                    ))}
                  </TBody>
                </Table>
              </TableWrapper>
              <CursorPagination
                hasNext={Boolean(nextCursor)} disabled={loading}
                summary={`Page ${pageIndex + 1} · ${items.length} orders`}
                onPrevious={() => { const next = pageIndex - 1; setPageIndex(next); void load(history[next]); }}
                onNext={() => { const cursor = nextCursor; setHistory((h) => [...h.slice(0, pageIndex + 1), cursor]); setPageIndex((p) => p + 1); void load(cursor); }}
              />
            </>
          )}
        </Card>
      </div>

      {/* Detail panel */}
      <div className="space-y-4">
        {detailLoading ? <Card className="p-6"><p className="text-sm text-muted">Loading order…</p></Card> : !selected ? (
          <Card className="p-6"><p className="text-sm text-muted">Click an order to view details.</p></Card>
        ) : (
          <>
            <Card className="p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <p className="font-semibold text-ink">{selected.order.orderNumber}</p>
                  <p className="text-xs text-muted">{selected.order.customerName} · {selected.order.customerEmail}</p>
                </div>
                <StatusBadge status={selected.order.status} />
              </div>
              <div className="grid grid-cols-2 gap-2 text-xs">
                <div className="rounded-lg bg-surface-2 p-2"><p className="text-muted">Subtotal</p><p className="font-medium text-ink">{formatCurrency(selected.order.subtotalMinor, selected.order.currency)}</p></div>
                <div className="rounded-lg bg-surface-2 p-2"><p className="text-muted">Shipping</p><p className="font-medium text-ink">{formatCurrency(selected.order.shippingMinor, selected.order.currency)}</p></div>
                {selected.order.discountMinor > 0 && <div className="rounded-lg bg-surface-2 p-2"><p className="text-muted">Discount {selected.order.couponCode ? `(${selected.order.couponCode})` : ""}</p><p className="font-medium text-danger">-{formatCurrency(selected.order.discountMinor, selected.order.currency)}</p></div>}
                <div className="rounded-lg bg-brand-soft p-2 col-span-2"><p className="text-muted">Total</p><p className="font-semibold text-ink">{formatCurrency(selected.order.totalMinor, selected.order.currency)}</p></div>
              </div>
              {/* Items */}
              <div className="space-y-1">
                {selected.order.items.map((item, i) => (
                  <div key={i} className="flex justify-between text-xs"><span className="text-ink">{item.name} ×{item.quantity}</span><span className="tabular-nums text-muted">{formatCurrency(item.lineTotalMinor, item.currency)}</span></div>
                ))}
              </div>
              {/* Address */}
              {selected.order.shippingAddress && (
                <div className="rounded-lg bg-surface-2 p-2 text-xs text-muted">
                  <p className="font-medium text-ink mb-0.5 flex items-center gap-1"><Truck className="size-3" /> Shipping to</p>
                  <p>{selected.order.shippingAddress.line1}{selected.order.shippingAddress.line2 ? `, ${selected.order.shippingAddress.line2}` : ""}</p>
                  <p>{selected.order.shippingAddress.city}, {selected.order.shippingAddress.state} {selected.order.shippingAddress.postalCode}</p>
                </div>
              )}
              {/* Status actions */}
              {canUpdate && transitions[selected.order.status]?.length > 0 && (
                <div>
                  <p className="text-xs font-semibold text-muted mb-1.5">Move to status</p>
                  <div className="flex flex-wrap gap-1.5">
                    {transitions[selected.order.status].map((s) => (
                      <button key={s} type="button" disabled={actionLoading} onClick={() => void changeStatus(selected.order.id, s)}
                        className={`rounded-lg border px-3 py-1 text-xs font-medium transition ${s === "cancelled" ? "border-danger/30 text-danger hover:bg-danger-soft" : "border-line bg-surface hover:border-brand hover:text-brand"}`}>
                        {s.replace(/_/g, " ")}
                      </button>
                    ))}
                    {canCancel && selected.order.status !== "cancelled" && transitions[selected.order.status].includes("cancelled") && (
                      <button type="button" onClick={() => setCancelOpen(true)} className="rounded-lg border border-danger/30 px-3 py-1 text-xs font-medium text-danger hover:bg-danger-soft">Cancel with reason</button>
                    )}
                  </div>
                </div>
              )}
            </Card>

            {/* Notes */}
            <Card className="p-4 space-y-3">
              <p className="text-xs font-semibold text-ink flex items-center gap-1.5"><MessageSquare className="size-3.5" /> Internal notes</p>
              {selected.events.filter((e) => e.type === "note_added").map((e) => (
                <div key={e.id} className="rounded-lg bg-surface-2 p-2 text-xs"><p className="text-ink">{e.note}</p><p className="text-muted mt-0.5">{formatDate(e.createdAt, true)}</p></div>
              ))}
              <div className="space-y-2">
                <Textarea rows={2} value={noteText} onChange={(e) => setNoteText(e.target.value)} placeholder="Add an internal note…" />
                <Button size="sm" disabled={noteLoading || !noteText.trim()} onClick={() => void addNote()}>{noteLoading ? "Saving…" : "Add note"}</Button>
              </div>
            </Card>

            {/* Timeline */}
            {selected.events.length > 0 && (
              <Card className="p-4">
                <p className="text-xs font-semibold text-muted mb-3">Order timeline</p>
                <div className="space-y-2">
                  {selected.events.map((e) => (
                    <div key={e.id} className="flex gap-2 text-xs">
                      <span className="size-1.5 mt-1.5 rounded-full bg-brand shrink-0" />
                      <div><p className="text-ink">{e.type.replace(/_/g, " ")} {e.toStatus ? `→ ${e.toStatus}` : ""}</p>{e.note && <p className="text-muted">{e.note}</p>}<p className="text-muted">{formatDate(e.createdAt, true)}</p></div>
                    </div>
                  ))}
                </div>
              </Card>
            )}
          </>
        )}
      </div>

      <Dialog open={cancelOpen} onClose={() => setCancelOpen(false)} title="Cancel order" description="Provide a reason for cancellation. This is recorded in the order timeline." size="sm"
        footer={<><Button variant="secondary" size="sm" onClick={() => setCancelOpen(false)}>Back</Button><Button variant="danger" size="sm" disabled={actionLoading || !cancelReason.trim()} onClick={() => void cancelOrder()}>{actionLoading ? "Cancelling…" : "Cancel order"}</Button></>}>
        <div><Label htmlFor="cancel-reason">Reason</Label><Textarea id="cancel-reason" rows={3} value={cancelReason} onChange={(e) => setCancelReason(e.target.value)} placeholder="Out of stock, customer request, duplicate order…" /></div>
      </Dialog>
      {canCreate && manualOpen && <ManualOrderDialog open onClose={() => setManualOpen(false)} onCreated={(id) => { setReloadKey((key) => key + 1); void openDetail(id); }} />}
    </div>
  );
}
