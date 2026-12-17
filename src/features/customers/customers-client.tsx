"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { ChevronLeft, ChevronRight, Pencil, Plus, RefreshCw, Search, Users } from "lucide-react";
import { toast } from "sonner";
import { apiFetch } from "@/lib/api/client";
import { formatCurrency, formatDate } from "@/lib/format";
import { Badge, StatusBadge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { FormField, Input, Label, Select, Switch, Textarea } from "@/components/ui/form";
import { Card } from "@/components/ui/card";
import { Table, TableWrapper, TBody, TD, TH, THead, TR } from "@/components/ui/table";
import { Sheet } from "@/components/ui/overlay";
import { EmptyState, ErrorState, TableSkeleton } from "@/components/ui/feedback";

type CustomerRow = {
  id: string; email: string; displayName: string; phone: string; status: string; tags: string[];
  notes: string; marketingOptIn: boolean; createdAt: string;
};

type CustomerAddress = {
  id?: string;
  label: string; fullName: string; phone: string; line1: string; line2: string;
  city: string; state: string; postalCode: string; country: string;
  isDefaultBilling: boolean; isDefaultShipping: boolean;
  createdAt?: string | null;
};

type CustomerDetail = CustomerRow & { addresses: CustomerAddress[] };
type OrderHistoryRow = {
  id: string; orderNumber: string; status: string; paymentStatus: string;
  totalMinor: number; currency: string; createdAt: string | null;
};

type CustomerForm = {
  email: string; displayName: string; phone: string; status: string;
  tags: string; notes: string; marketingOptIn: boolean; addresses: CustomerAddress[];
};

const emptyAddress = (): CustomerAddress => ({
  label: "Primary", fullName: "", phone: "", line1: "", line2: "",
  city: "", state: "", postalCode: "", country: "India",
  isDefaultBilling: true, isDefaultShipping: true,
});

const emptyForm: CustomerForm = {
  email: "", displayName: "", phone: "", status: "active", tags: "",
  notes: "", marketingOptIn: false, addresses: [emptyAddress()],
};

type ApiFieldErrors = Record<string, string[]>;

function fieldErrorsFrom(cause: unknown): ApiFieldErrors {
  if (!(cause instanceof Error)) return {};
  const details = (cause as Error & { details?: unknown }).details;
  if (!details || typeof details !== "object") return {};
  const flattened = details as { fieldErrors?: Record<string, string[] | string | undefined> };
  const result: ApiFieldErrors = {};
  for (const [key, value] of Object.entries(flattened.fieldErrors ?? {})) {
    if (!value) continue;
    result[key] = Array.isArray(value) ? value : [value];
  }
  return result;
}

function writableAddress(address: CustomerAddress) {
  return {
    label: address.label, fullName: address.fullName, phone: address.phone,
    line1: address.line1, line2: address.line2, city: address.city,
    state: address.state, postalCode: address.postalCode, country: address.country,
    isDefaultBilling: address.isDefaultBilling, isDefaultShipping: address.isDefaultShipping,
  };
}

function errorFor(errors: ApiFieldErrors, field: string): string | undefined {
  const path = field.split(".");
  const direct = errors[field] ?? errors[path[path.length - 1] ?? ""];
  return direct?.join(" ");
}

export function CustomersClient({ canUpdate }: { canUpdate: boolean }) {
  const [rows, setRows] = useState<CustomerRow[]>([]);
  const [nextCursor, setNextCursor] = useState<string | undefined>();
  const [history, setHistory] = useState<(string | undefined)[]>([undefined]);
  const [pageIndex, setPageIndex] = useState(0);
  const [status, setStatus] = useState("");
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [reloadKey, setReloadKey] = useState(0);
  const [editing, setEditing] = useState<CustomerDetail | null>(null);
  const [creating, setCreating] = useState(false);
  const [form, setForm] = useState<CustomerForm>(emptyForm);
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState("");
  const [fieldErrors, setFieldErrors] = useState<ApiFieldErrors>({});
  const [orderHistory, setOrderHistory] = useState<OrderHistoryRow[]>([]);
  const [historyLoading, setHistoryLoading] = useState(false);

  const load = useCallback(async (cursor?: string) => {
    if (!cursor) { setHistory([undefined]); setPageIndex(0); }
    setLoading(true); setError("");
    try {
      const params = new URLSearchParams({ limit: "25" });
      if (cursor) params.set("cursor", cursor);
      if (status) params.set("status", status);
      const result = await apiFetch<{ items: CustomerRow[]; nextCursor: string | null }>(`/api/v1/admin/customers?${params.toString()}`);
      setRows(result.items); setNextCursor(result.nextCursor ?? undefined);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not load customers.");
    } finally { setLoading(false); }
  }, [status]);

  // Fetching a page is an external-system subscription, so state updates happen in the async callback.
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { void load(undefined); }, [load, reloadKey]);

  const filtered = rows.filter((row) => !search.trim() || `${row.displayName} ${row.email} ${row.phone}`.toLowerCase().includes(search.trim().toLowerCase()));

  const loadDetail = useCallback(async (id: string) => {
    setHistoryLoading(true); setOrderHistory([]);
    try {
      const detail = await apiFetch<CustomerDetail>(`/api/v1/admin/customers/${id}?history=1`);
      setEditing(detail);
      setForm({
        email: detail.email, displayName: detail.displayName, phone: detail.phone,
        status: detail.status, tags: detail.tags.join(", "), notes: detail.notes,
        marketingOptIn: detail.marketingOptIn,
        addresses: detail.addresses.length ? detail.addresses.map(writableAddress) : [emptyAddress()],
      });
      setOrderHistory((detail as CustomerDetail & { orderHistory?: OrderHistoryRow[] }).orderHistory ?? []);
    } catch (cause) {
      setFormError(cause instanceof Error ? cause.message : "Could not load customer details.");
    } finally { setHistoryLoading(false); }
  }, []);

  const openCreate = () => {
    setCreating(true); setEditing(null); setForm(emptyForm); setFormError("");
    setFieldErrors({}); setOrderHistory([]);
  };

  const openEdit = (row: CustomerRow) => {
    setCreating(false); setFormError(""); setFieldErrors({});
    void loadDetail(row.id);
  };

  const save = async (event: FormEvent) => {
    event.preventDefault();
    if (!form.email.trim() || !form.displayName.trim()) { setFormError("Email and display name are required."); return; }
    setBusy(true); setFormError(""); setFieldErrors({});
    try {
      const common = {
        email: form.email.trim().toLowerCase(),
        displayName: form.displayName.trim(),
        phone: form.phone.trim(),
        status: form.status,
        tags: form.tags.split(",").map((value) => value.trim()).filter(Boolean),
        notes: form.notes,
        marketingOptIn: form.marketingOptIn,
      };
      if (creating) {
        await apiFetch("/api/v1/admin/customers", {
          method: "POST", headers: { "content-type": "application/json" },
          body: JSON.stringify({ ...common, addresses: form.addresses.map(writableAddress) }),
        });
        toast.success("Customer created");
      } else if (editing) {
        await apiFetch(`/api/v1/admin/customers/${editing.id}`, {
          method: "PATCH", headers: { "content-type": "application/json" },
          body: JSON.stringify(common),
        });
        await apiFetch(`/api/v1/admin/customers/${editing.id}/addresses`, {
          method: "PATCH", headers: { "content-type": "application/json" },
          body: JSON.stringify(form.addresses.map(writableAddress)),
        });
        toast.success("Customer updated");
      }
      setCreating(false); setEditing(null); setReloadKey((value) => value + 1);
    } catch (cause) {
      const errors = fieldErrorsFrom(cause);
      setFieldErrors(errors);
      setFormError(Object.values(errors).flat().join(" ") || (cause instanceof Error ? cause.message : "The customer could not be saved."));
    } finally { setBusy(false); }
  };

  const setAddress = (index: number, patch: Partial<CustomerAddress>) => {
    setForm((current) => ({
      ...current,
      addresses: current.addresses.map((address, position) => position === index ? { ...address, ...patch } : address),
    }));
  };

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
              <option value="active">Active</option><option value="inactive">Inactive</option><option value="blocked">Blocked</option>
            </Select>
            <Button variant="ghost" size="icon-sm" aria-label="Refresh" onClick={() => setReloadKey((value) => value + 1)} disabled={loading}><RefreshCw className={loading ? "animate-spin" : undefined} /></Button>
          </div>
          <div className="flex items-center gap-2">
            <span className="text-[11px] text-muted">{filtered.length} on this page</span>
            {canUpdate && <Button size="sm" onClick={openCreate}><Plus /> New customer</Button>}
          </div>
        </div>

        {loading ? <TableSkeleton rows={7} columns={7} /> : error ? <ErrorState description={error} onRetry={() => setReloadKey((value) => value + 1)} /> : rows.length === 0 ? (
          <EmptyState icon={<Users className="size-5" />} title="No customers yet" description="Create a customer or profiles are created when shoppers register or place an order." action={canUpdate ? <Button size="sm" onClick={openCreate}><Plus /> New customer</Button> : undefined} />
        ) : (
          <>
            <TableWrapper>
              <Table className="min-w-[800px]">
                <THead><TR><TH>Customer</TH><TH>Phone</TH><TH>Status</TH><TH>Tags</TH><TH>Marketing</TH><TH>Joined</TH><TH className="w-12 text-right">Actions</TH></TR></THead>
                <TBody>
                  {filtered.map((row) => (
                    <TR key={row.id}>
                      <TD><span className="block max-w-56 truncate font-medium text-ink">{row.displayName}</span><span className="block max-w-56 truncate text-[11px] text-muted">{row.email}</span></TD>
                      <TD className="whitespace-nowrap">{row.phone || "—"}</TD>
                      <TD><StatusBadge status={row.status} /></TD>
                      <TD>{row.tags.length ? <div className="flex flex-wrap gap-1">{row.tags.slice(0, 3).map((tag) => <Badge key={tag} variant="outline">{tag}</Badge>)}{row.tags.length > 3 && <Badge variant="neutral">+{row.tags.length - 3}</Badge>}</div> : <span className="text-muted">—</span>}</TD>
                      <TD>{row.marketingOptIn ? <Badge variant="success">Opted in</Badge> : <Badge variant="neutral">No</Badge>}</TD>
                      <TD className="whitespace-nowrap text-xs text-muted">{formatDate(row.createdAt)}</TD>
                      <TD className="text-right">{canUpdate && <Button variant="ghost" size="icon-sm" aria-label={`Edit ${row.displayName}`} onClick={() => openEdit(row)}><Pencil /></Button>}</TD>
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

      <Sheet open={creating || Boolean(editing)} onClose={() => { setCreating(false); setEditing(null); }} title={creating ? "New customer" : "Edit customer"} description={editing?.email ?? (creating ? "Create a customer profile manually." : undefined)} width="md"
        footer={<><Button variant="secondary" size="sm" onClick={() => { setCreating(false); setEditing(null); }} disabled={busy}>Cancel</Button><Button size="sm" onClick={(event) => void save(event)} disabled={busy || historyLoading}>{busy ? "Saving…" : creating ? "Create customer" : "Save changes"}</Button></>}>
        <form onSubmit={save} className="space-y-4">
          {formError && <div role="alert" className="rounded-lg border border-danger/20 bg-danger-soft px-3 py-2 text-xs text-danger">{formError}</div>}
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField label="Email" required error={errorFor(fieldErrors, "email")}><Input type="email" value={form.email} disabled={!creating} onChange={(event) => setForm((current) => ({ ...current, email: event.target.value }))} /></FormField>
            <FormField label="Display name" required error={errorFor(fieldErrors, "displayName")}><Input value={form.displayName} onChange={(event) => setForm((current) => ({ ...current, displayName: event.target.value }))} /></FormField>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField label="Phone" error={errorFor(fieldErrors, "phone")}><Input value={form.phone} onChange={(event) => setForm((current) => ({ ...current, phone: event.target.value }))} /></FormField>
            <FormField label="Status" error={errorFor(fieldErrors, "status")}><Select value={form.status} onChange={(event) => setForm((current) => ({ ...current, status: event.target.value }))}><option value="active">Active</option><option value="inactive">Inactive</option><option value="blocked">Blocked</option></Select></FormField>
          </div>
          <FormField label="Tags" hint="Comma separated labels." error={errorFor(fieldErrors, "tags")}><Input value={form.tags} onChange={(event) => setForm((current) => ({ ...current, tags: event.target.value }))} /></FormField>
          <FormField label="Internal notes" error={errorFor(fieldErrors, "notes")}><Textarea rows={3} value={form.notes} onChange={(event) => setForm((current) => ({ ...current, notes: event.target.value }))} /></FormField>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <p className="text-sm font-medium text-ink-soft">Addresses</p>
              <Button type="button" variant="secondary" size="sm" onClick={() => setForm((current) => ({ ...current, addresses: [...current.addresses, emptyAddress()] }))}><Plus /> Add</Button>
            </div>
            {form.addresses.map((address, index) => (
              <div key={index} className="space-y-3 rounded-lg border border-line bg-surface-2 p-3">
                <div className="flex items-center justify-between gap-2">
                  <Input value={address.label} onChange={(event) => setAddress(index, { label: event.target.value })} placeholder="Label (Home, Office)" className="h-8 max-w-48 text-xs" />
                  <Button type="button" variant="danger-ghost" size="sm" onClick={() => setForm((current) => ({ ...current, addresses: current.addresses.filter((_, position) => position !== index) }))}>Remove</Button>
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  <FormField label="Full name"><Input value={address.fullName} onChange={(event) => setAddress(index, { fullName: event.target.value })} /></FormField>
                  <FormField label="Phone"><Input value={address.phone} onChange={(event) => setAddress(index, { phone: event.target.value })} /></FormField>
                </div>
                <FormField label="Address line 1" error={errorFor(fieldErrors, `addresses.${index}.line1`)}><Input value={address.line1} onChange={(event) => setAddress(index, { line1: event.target.value })} /></FormField>
                <FormField label="Address line 2"><Input value={address.line2} onChange={(event) => setAddress(index, { line2: event.target.value })} /></FormField>
                <div className="grid gap-3 sm:grid-cols-2">
                  <FormField label="City" error={errorFor(fieldErrors, `addresses.${index}.city`)}><Input value={address.city} onChange={(event) => setAddress(index, { city: event.target.value })} /></FormField>
                  <FormField label="State"><Input value={address.state} onChange={(event) => setAddress(index, { state: event.target.value })} /></FormField>
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  <FormField label="Postal code" error={errorFor(fieldErrors, `addresses.${index}.postalCode`)}><Input value={address.postalCode} onChange={(event) => setAddress(index, { postalCode: event.target.value })} /></FormField>
                  <FormField label="Country" error={errorFor(fieldErrors, `addresses.${index}.country`)}><Input value={address.country} onChange={(event) => setAddress(index, { country: event.target.value })} /></FormField>
                </div>
                <div className="flex flex-wrap gap-4">
                  <label className="flex items-center gap-2 text-xs text-ink-soft"><Switch checked={address.isDefaultBilling} onChange={(value) => setAddress(index, { isDefaultBilling: value })} label="Default billing" />Default billing</label>
                  <label className="flex items-center gap-2 text-xs text-ink-soft"><Switch checked={address.isDefaultShipping} onChange={(value) => setAddress(index, { isDefaultShipping: value })} label="Default shipping" />Default shipping</label>
                </div>
              </div>
            ))}
          </div>

          <div className="flex items-center justify-between rounded-lg border border-line bg-surface-2 px-3 py-2">
            <div><Label>Marketing consent</Label><p className="text-xs text-muted">Customer agreed to marketing communications.</p></div>
            <Switch checked={form.marketingOptIn} onChange={(value) => setForm((current) => ({ ...current, marketingOptIn: value }))} label="Marketing consent" />
          </div>

          {!creating && editing && (
            <div className="space-y-2">
              <p className="text-sm font-medium text-ink-soft">Order history</p>
              {historyLoading ? <p className="text-xs text-muted">Loading orders…</p> : orderHistory.length === 0 ? <p className="text-xs text-muted">No orders found for this customer.</p> : (
                <div className="divide-y divide-line rounded-lg border border-line">
                  {orderHistory.map((order) => (
                    <div key={order.id} className="flex items-center justify-between gap-2 px-3 py-2 text-xs">
                      <div><span className="font-mono font-semibold text-ink">{order.orderNumber}</span><span className="ml-2 text-muted">{formatDate(order.createdAt ?? "")}</span></div>
                      <div className="flex items-center gap-2"><StatusBadge status={order.status} /><span className="tabular-nums text-ink">{formatCurrency(order.totalMinor, order.currency)}</span></div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </form>
      </Sheet>
    </>
  );
}
