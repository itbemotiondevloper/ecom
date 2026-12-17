"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { Boxes, ChevronLeft, ChevronRight, Pencil, RefreshCw, Search } from "lucide-react";
import { toast } from "sonner";
import { apiFetch } from "@/lib/api/client";
import { formatDate } from "@/lib/format";
import { StatusBadge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { FormField, Input, Select, Textarea } from "@/components/ui/form";
import { Card } from "@/components/ui/card";
import { Table, TableWrapper, TBody, TD, TH, THead, TR } from "@/components/ui/table";
import { Sheet } from "@/components/ui/overlay";
import { EmptyState, ErrorState, TableSkeleton } from "@/components/ui/feedback";

type BulkOrder = {
  id: string; companyName: string; contactName: string; email: string; phone: string;
  productInterests: string; estimatedQuantity: number; message: string; status: string; notes: string; createdAt: string;
};

export function BulkOrdersClient({ canManage }: { canManage: boolean }) {
  const [rows, setRows] = useState<BulkOrder[]>([]);
  const [nextCursor, setNextCursor] = useState<string | undefined>();
  const [history, setHistory] = useState<(string | undefined)[]>([undefined]);
  const [pageIndex, setPageIndex] = useState(0);
  const [status, setStatus] = useState("");
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [reloadKey, setReloadKey] = useState(0);
  const [editing, setEditing] = useState<BulkOrder | null>(null);
  const [form, setForm] = useState({ status: "new", notes: "" });
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState("");

  const load = useCallback(async (cursor?: string) => {
    if (!cursor) { setHistory([undefined]); setPageIndex(0); }
    setLoading(true); setError("");
    try {
      const params = new URLSearchParams({ limit: "25" });
      if (cursor) params.set("cursor", cursor);
      if (status) params.set("status", status);
      const result = await apiFetch<{ items: BulkOrder[]; nextCursor: string | null }>(`/api/v1/admin/bulk-orders?${params.toString()}`);
      setRows(result.items); setNextCursor(result.nextCursor ?? undefined);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not load bulk enquiries.");
    } finally { setLoading(false); }
  }, [status]);

  // Fetching a page is an external-system subscription, so state updates happen in the async callback.
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { void load(undefined); }, [load, reloadKey]);

  const filtered = rows.filter((row) => !search.trim() || `${row.companyName} ${row.contactName} ${row.email}`.toLowerCase().includes(search.trim().toLowerCase()));

  function openEdit(row: BulkOrder) { setForm({ status: row.status, notes: row.notes }); setFormError(""); setEditing(row); }

  async function save(event: FormEvent) {
    event.preventDefault();
    if (!editing) return;
    setBusy(true); setFormError("");
    try {
      await apiFetch(`/api/v1/admin/bulk-orders/${editing.id}`, { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify(form) });
      toast.success("Enquiry updated"); setEditing(null); setReloadKey((value) => value + 1);
    } catch (cause) {
      setFormError(cause instanceof Error ? cause.message : "The enquiry could not be updated.");
    } finally { setBusy(false); }
  }

  return (
    <>
      <Card>
        <div className="flex flex-col gap-2 border-b border-line p-3 sm:flex-row sm:items-center">
          <div className="flex flex-1 items-center gap-2">
            <div className="relative flex-1 sm:max-w-xs">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted" />
              <Input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search this page…" className="h-8 pl-8 text-xs" />
            </div>
            <Select value={status} onChange={(event) => setStatus(event.target.value)} className="h-8 w-auto text-xs">
              <option value="">All statuses</option>
              {["new", "reviewing", "quoted", "won", "lost"].map((value) => <option key={value} value={value}>{value}</option>)}
            </Select>
            <Button variant="ghost" size="icon-sm" aria-label="Refresh" onClick={() => setReloadKey((value) => value + 1)} disabled={loading}><RefreshCw className={loading ? "animate-spin" : undefined} /></Button>
          </div>
          <span className="text-[11px] text-muted">{filtered.length} on this page</span>
        </div>

        {loading ? <TableSkeleton rows={6} columns={6} /> : error ? <ErrorState description={error} onRetry={() => setReloadKey((value) => value + 1)} /> : rows.length === 0 ? (
          <EmptyState icon={<Boxes className="size-5" />} title="No bulk enquiries" description="Wholesale and bulk order enquiries submitted through the storefront will appear here." />
        ) : (
          <>
            <TableWrapper>
              <Table className="min-w-[780px]">
                <THead><TR><TH>Company</TH><TH>Contact</TH><TH>Interests</TH><TH className="text-right">Qty</TH><TH>Status</TH><TH>Received</TH><TH className="w-12 text-right">Actions</TH></TR></THead>
                <TBody>
                  {filtered.map((row) => (
                    <TR key={row.id}>
                      <TD><span className="block max-w-48 truncate font-medium text-ink">{row.companyName || "Unnamed company"}</span><span className="block max-w-48 truncate text-[11px] text-muted">{row.email}</span></TD>
                      <TD><span className="block max-w-40 truncate">{row.contactName || "—"}</span><span className="text-[11px] text-muted">{row.phone || "—"}</span></TD>
                      <TD className="max-w-56 truncate text-xs text-ink-soft">{row.productInterests || "—"}</TD>
                      <TD className="text-right tabular-nums">{row.estimatedQuantity || "—"}</TD>
                      <TD><StatusBadge status={row.status} /></TD>
                      <TD className="whitespace-nowrap text-xs text-muted">{formatDate(row.createdAt)}</TD>
                      <TD className="text-right">{canManage && <Button variant="ghost" size="icon-sm" aria-label="Update enquiry" onClick={() => openEdit(row)}><Pencil /></Button>}</TD>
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

      <Sheet open={Boolean(editing)} onClose={() => setEditing(null)} title="Bulk order enquiry" description={editing?.companyName} width="md"
        footer={<><Button variant="secondary" size="sm" onClick={() => setEditing(null)} disabled={busy}>Cancel</Button><Button size="sm" onClick={(event) => void save(event)} disabled={busy}>{busy ? "Saving…" : "Save changes"}</Button></>}>
        {editing && (
          <form onSubmit={save} className="space-y-4">
            {formError && <div role="alert" className="rounded-lg border border-danger/20 bg-danger-soft px-3 py-2 text-xs text-danger">{formError}</div>}
            <div className="rounded-lg border border-line bg-surface-2 p-3 text-xs text-ink-soft">
              <p className="font-medium text-ink">{editing.contactName} · {editing.email}</p>
              <p>{editing.phone || "No phone"}</p>
              <p className="mt-2"><span className="text-muted">Interests:</span> {editing.productInterests || "—"}</p>
              <p><span className="text-muted">Estimated quantity:</span> {editing.estimatedQuantity || "—"}</p>
              {editing.message && <p className="mt-2 whitespace-pre-wrap">{editing.message}</p>}
            </div>
            <FormField label="Status"><Select value={form.status} onChange={(event) => setForm((current) => ({ ...current, status: event.target.value }))}>{["new", "reviewing", "quoted", "won", "lost"].map((value) => <option key={value} value={value}>{value}</option>)}</Select></FormField>
            <FormField label="Internal notes"><Textarea rows={4} value={form.notes} onChange={(event) => setForm((current) => ({ ...current, notes: event.target.value }))} /></FormField>
          </form>
        )}
      </Sheet>
    </>
  );
}
