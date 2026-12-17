"use client";

import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import { Boxes, ChevronLeft, ChevronRight, History, Pencil, Plus, RefreshCw, Search, Trash2, Warehouse as WarehouseIcon } from "lucide-react";
import { toast } from "sonner";
import { apiFetch } from "@/lib/api/client";
import { formatDate } from "@/lib/format";
import { Badge, StatusBadge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { FormField, Input, Select, Textarea } from "@/components/ui/form";
import { Card } from "@/components/ui/card";
import { Table, TableWrapper, TBody, TD, TH, THead, TR } from "@/components/ui/table";
import { Dialog, Sheet } from "@/components/ui/overlay";
import { EmptyState, ErrorState, TableSkeleton } from "@/components/ui/feedback";

type StockRow = {
  id: string; warehouseId: string; warehouseName: string; variantId: string; sku: string; productName: string;
  onHandQuantity: number; reservedQuantity: number; availableQuantity: number; lowStockThreshold: number; state: string; updatedAt: string | null;
};
type WarehouseRow = { id: string; name: string; code: string; city: string; state: string; country: string; status: string; createdAt: string | null };
type Movement = { id: string; movementType: string; quantityDelta: number; reason: string; actorId: string; movedAt: string | null };
type StockOptions = { warehouses: { id: string; name: string; code: string }[]; variants: { variantId: string; sku: string; productId: string; productName: string; status: string }[] };

const stateLabel: Record<string, string> = { in_stock: "In stock", low_stock: "Low stock", out_of_stock: "Out of stock" };

export function InventoryClient({ canAdjust, canViewMovements, canManageWarehouses }: { canAdjust: boolean; canViewMovements: boolean; canManageWarehouses: boolean }) {
  const [tab, setTab] = useState<"stock" | "warehouses">("stock");
  const [rows, setRows] = useState<StockRow[]>([]);
  const [nextCursor, setNextCursor] = useState<string | undefined>();
  const [history, setHistory] = useState<(string | undefined)[]>([undefined]);
  const [pageIndex, setPageIndex] = useState(0);
  const [warehouseFilter, setWarehouseFilter] = useState("");
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [reloadKey, setReloadKey] = useState(0);
  const [options, setOptions] = useState<StockOptions>({ warehouses: [], variants: [] });
  const [creating, setCreating] = useState(false);
  const [adjusting, setAdjusting] = useState<StockRow | null>(null);
  const [archiving, setArchiving] = useState<StockRow | null>(null);
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState("");
  const [createForm, setCreateForm] = useState({ warehouseId: "", variantId: "", onHandQuantity: "0", lowStockThreshold: "5", reason: "Initial stock" });
  const [adjustForm, setAdjustForm] = useState({ quantityDelta: "", lowStockThreshold: "", reason: "" });
  const [movements, setMovements] = useState<Movement[]>([]);
  const [movementsLoading, setMovementsLoading] = useState(false);

  const warehouses = useMemo(() => {
    const map = new Map<string, string>();
    for (const row of rows) map.set(row.warehouseId, row.warehouseName);
    for (const warehouse of options.warehouses) map.set(warehouse.id, warehouse.name);
    return [...map.entries()].map(([id, name]) => ({ id, name }));
  }, [rows, options.warehouses]);

  const load = useCallback(async (cursor?: string) => {
    if (!cursor) { setHistory([undefined]); setPageIndex(0); }
    setLoading(true); setError("");
    try {
      const params = new URLSearchParams({ limit: "25" });
      if (cursor) params.set("cursor", cursor);
      if (warehouseFilter) params.set("warehouseId", warehouseFilter);
      const result = await apiFetch<{ items: StockRow[]; nextCursor: string | null }>(`/api/v1/admin/inventory?${params.toString()}`);
      setRows(result.items); setNextCursor(result.nextCursor ?? undefined);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not load inventory.");
    } finally { setLoading(false); }
  }, [warehouseFilter]);

  // Fetching a page is an external-system subscription, so state updates happen in the async callback.
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { void load(undefined); }, [load, reloadKey]);

  useEffect(() => {
    apiFetch<StockOptions>("/api/v1/admin/inventory/options").then(setOptions).catch(() => setOptions({ warehouses: [], variants: [] }));
  }, []);

  const filtered = rows.filter((row) => !search.trim() || `${row.productName} ${row.sku} ${row.warehouseName}`.toLowerCase().includes(search.trim().toLowerCase()));

  const openCreate = () => {
    setCreateForm({ warehouseId: options.warehouses[0]?.id ?? "", variantId: "", onHandQuantity: "0", lowStockThreshold: "5", reason: "Initial stock" });
    setFormError(""); setCreating(true);
  };

  async function createStock(event: FormEvent) {
    event.preventDefault();
    setBusy(true); setFormError("");
    try {
      await apiFetch("/api/v1/admin/inventory", {
        method: "POST", headers: { "content-type": "application/json" },
        body: JSON.stringify({
          warehouseId: createForm.warehouseId, variantId: createForm.variantId,
          onHandQuantity: Number(createForm.onHandQuantity || 0), lowStockThreshold: Number(createForm.lowStockThreshold || 0),
          reason: createForm.reason,
        }),
      });
      toast.success("Stock record created");
      setCreating(false); setReloadKey((value) => value + 1);
    } catch (cause) {
      setFormError(cause instanceof Error ? cause.message : "The stock record could not be created.");
    } finally { setBusy(false); }
  }

  const openAdjust = (row: StockRow) => {
    setAdjustForm({ quantityDelta: "", lowStockThreshold: String(row.lowStockThreshold), reason: "" });
    setMovements([]); setFormError(""); setAdjusting(row);
    if (canViewMovements) {
      setMovementsLoading(true);
      apiFetch<{ items: Movement[] }>(`/api/v1/admin/inventory/${row.id}/movements?limit=10`)
        .then((result) => setMovements(result.items))
        .catch(() => setMovements([]))
        .finally(() => setMovementsLoading(false));
    }
  };

  async function adjustStock(event: FormEvent) {
    event.preventDefault();
    if (!adjusting) return;
    setBusy(true); setFormError("");
    try {
      await apiFetch(`/api/v1/admin/inventory/${adjusting.id}/adjust`, {
        method: "POST", headers: { "content-type": "application/json" },
        body: JSON.stringify({
          quantityDelta: Number(adjustForm.quantityDelta), lowStockThreshold: Number(adjustForm.lowStockThreshold || 0),
          reason: adjustForm.reason,
        }),
      });
      toast.success("Stock adjusted");
      setAdjusting(null); setReloadKey((value) => value + 1);
    } catch (cause) {
      setFormError(cause instanceof Error ? cause.message : "The stock could not be adjusted.");
    } finally { setBusy(false); }
  }

  async function archiveStock() {
    if (!archiving) return;
    setBusy(true);
    try {
      await apiFetch(`/api/v1/admin/inventory/${archiving.id}/archive`, { method: "POST" });
      toast.success("Stock record archived"); setArchiving(null); setReloadKey((value) => value + 1);
    } catch (cause) {
      toast.error(cause instanceof Error ? cause.message : "The record could not be archived.");
    } finally { setBusy(false); }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="inline-flex rounded-lg border border-line bg-surface p-0.5">
          <button type="button" onClick={() => setTab("stock")} className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${tab === "stock" ? "bg-brand text-white" : "text-muted hover:text-ink"}`}><Boxes className="size-3.5" /> Stock levels</button>
          <button type="button" onClick={() => setTab("warehouses")} className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${tab === "warehouses" ? "bg-brand text-white" : "text-muted hover:text-ink"}`}><WarehouseIcon className="size-3.5" /> Warehouses</button>
        </div>
        {tab === "stock" && canAdjust && <Button size="sm" onClick={openCreate}><Plus /> Add stock</Button>}
      </div>

      {tab === "stock" ? (
        <Card>
          <div className="flex flex-col gap-2 border-b border-line p-3 sm:flex-row sm:items-center">
            <div className="flex flex-1 items-center gap-2">
              <div className="relative flex-1 sm:max-w-xs">
                <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted" />
                <Input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search this page…" className="h-8 pl-8 text-xs" />
              </div>
              <Select value={warehouseFilter} onChange={(event) => setWarehouseFilter(event.target.value)} className="h-8 w-auto text-xs">
                <option value="">All warehouses</option>
                {warehouses.map((warehouse) => <option key={warehouse.id} value={warehouse.id}>{warehouse.name}</option>)}
              </Select>
              <Button variant="ghost" size="icon-sm" aria-label="Refresh" onClick={() => setReloadKey((value) => value + 1)} disabled={loading}><RefreshCw className={loading ? "animate-spin" : undefined} /></Button>
            </div>
            <span className="text-[11px] text-muted">{filtered.length} records on this page</span>
          </div>

          {loading ? <TableSkeleton rows={7} columns={7} /> : error ? <ErrorState description={error} onRetry={() => setReloadKey((value) => value + 1)} /> : rows.length === 0 ? (
            <EmptyState icon={<Boxes className="size-5" />} title="No stock records" description="Add stock for a product variant to start tracking on-hand, reserved and available quantities." action={canAdjust ? <Button size="sm" onClick={openCreate}><Plus /> Add stock</Button> : undefined} />
          ) : (
            <>
              <TableWrapper>
                <Table className="min-w-[820px]">
                  <THead><TR><TH>Product</TH><TH>Warehouse</TH><TH className="text-right">On hand</TH><TH className="text-right">Reserved</TH><TH className="text-right">Available</TH><TH>Status</TH><TH>Updated</TH><TH className="w-24 text-right">Actions</TH></TR></THead>
                  <TBody>
                    {filtered.map((row) => (
                      <TR key={row.id}>
                        <TD><span className="block max-w-56 truncate font-medium text-ink">{row.productName}</span><span className="text-[11px] text-muted">SKU {row.sku}</span></TD>
                        <TD>{row.warehouseName}</TD>
                        <TD className="text-right tabular-nums">{row.onHandQuantity}</TD>
                        <TD className="text-right tabular-nums">{row.reservedQuantity}</TD>
                        <TD className="text-right font-medium text-ink tabular-nums">{row.availableQuantity}</TD>
                        <TD><span className={row.state === "out_of_stock" ? "inline-flex rounded-full bg-danger-soft px-2 py-0.5 text-[11px] font-medium text-danger" : row.state === "low_stock" ? "inline-flex rounded-full bg-warning-soft px-2 py-0.5 text-[11px] font-medium text-warning" : "inline-flex rounded-full bg-success-soft px-2 py-0.5 text-[11px] font-medium text-success"}>{stateLabel[row.state] ?? row.state}</span><span className="ml-1 text-[10px] text-muted">≤{row.lowStockThreshold}</span></TD>
                        <TD className="whitespace-nowrap text-xs text-muted">{formatDate(row.updatedAt)}</TD>
                        <TD className="text-right">
                          <div className="flex items-center justify-end gap-0.5">
                            {canAdjust && <Button variant="ghost" size="icon-sm" aria-label={`Adjust ${row.productName}`} onClick={() => openAdjust(row)}><Pencil /></Button>}
                            {canAdjust && <Button variant="ghost" size="icon-sm" aria-label={`Archive ${row.productName}`} onClick={() => setArchiving(row)} disabled={row.reservedQuantity > 0}><Trash2 /></Button>}
                          </div>
                        </TD>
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
      ) : (
        <WarehousePanel canManage={canManageWarehouses} />
      )}

      <Sheet open={creating} onClose={() => setCreating(false)} title="Add stock" description="Create an inventory record for a product variant in a warehouse." width="md"
        footer={<><Button variant="secondary" size="sm" onClick={() => setCreating(false)} disabled={busy}>Cancel</Button><Button size="sm" onClick={(event) => void createStock(event)} disabled={busy || !createForm.warehouseId || !createForm.variantId}>{busy ? "Saving…" : "Add stock"}</Button></>}>
        <form onSubmit={createStock} className="space-y-4">
          {formError && <div role="alert" className="rounded-lg border border-danger/20 bg-danger-soft px-3 py-2 text-xs text-danger">{formError}</div>}
          {options.warehouses.length === 0 && <div className="rounded-lg border border-warning/20 bg-warning-soft px-3 py-2 text-xs text-warning">Create an active warehouse first.</div>}
          <FormField label="Warehouse" required><Select value={createForm.warehouseId} onChange={(event) => setCreateForm((current) => ({ ...current, warehouseId: event.target.value }))}><option value="">Select a warehouse…</option>{options.warehouses.map((warehouse) => <option key={warehouse.id} value={warehouse.id}>{warehouse.name} ({warehouse.code})</option>)}</Select></FormField>
          <FormField label="Product variant" required hint="Variants come from the product catalogue.">
            <Select value={createForm.variantId} onChange={(event) => setCreateForm((current) => ({ ...current, variantId: event.target.value }))}>
              <option value="">{options.variants.length === 0 ? "No variants found — create a product with a variant first" : "Select a variant…"}</option>
              {options.variants.map((variant) => <option key={variant.variantId} value={variant.variantId}>{variant.productName} · {variant.sku}</option>)}
            </Select>
          </FormField>
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField label="Opening quantity" required><Input type="number" min={0} step={1} value={createForm.onHandQuantity} onChange={(event) => setCreateForm((current) => ({ ...current, onHandQuantity: event.target.value }))} /></FormField>
            <FormField label="Low-stock threshold"><Input type="number" min={0} step={1} value={createForm.lowStockThreshold} onChange={(event) => setCreateForm((current) => ({ ...current, lowStockThreshold: event.target.value }))} /></FormField>
          </div>
          <FormField label="Reason" required><Input value={createForm.reason} onChange={(event) => setCreateForm((current) => ({ ...current, reason: event.target.value }))} /></FormField>
        </form>
      </Sheet>

      <Sheet open={Boolean(adjusting)} onClose={() => setAdjusting(null)} title="Adjust stock" description={adjusting ? `${adjusting.productName} · ${adjusting.warehouseName}` : undefined} width="md"
        footer={<><Button variant="secondary" size="sm" onClick={() => setAdjusting(null)} disabled={busy}>Cancel</Button><Button size="sm" onClick={(event) => void adjustStock(event)} disabled={busy || !adjustForm.quantityDelta || adjustForm.reason.trim().length < 2}>{busy ? "Saving…" : "Apply adjustment"}</Button></>}>
        <form onSubmit={adjustStock} className="space-y-4">
          {formError && <div role="alert" className="rounded-lg border border-danger/20 bg-danger-soft px-3 py-2 text-xs text-danger">{formError}</div>}
          {adjusting && (
            <div className="grid grid-cols-3 gap-2 rounded-lg border border-line bg-surface-2 p-3 text-center text-xs">
              <div><p className="text-muted">On hand</p><p className="text-base font-semibold text-ink tabular-nums">{adjusting.onHandQuantity}</p></div>
              <div><p className="text-muted">Reserved</p><p className="text-base font-semibold text-ink tabular-nums">{adjusting.reservedQuantity}</p></div>
              <div><p className="text-muted">Available</p><p className="text-base font-semibold text-ink tabular-nums">{adjusting.availableQuantity}</p></div>
            </div>
          )}
          <FormField label="Quantity change" required hint="Use a negative number to reduce stock, e.g. -3."><Input type="number" step={1} value={adjustForm.quantityDelta} onChange={(event) => setAdjustForm((current) => ({ ...current, quantityDelta: event.target.value }))} /></FormField>
          <FormField label="Low-stock threshold"><Input type="number" min={0} step={1} value={adjustForm.lowStockThreshold} onChange={(event) => setAdjustForm((current) => ({ ...current, lowStockThreshold: event.target.value }))} /></FormField>
          <FormField label="Reason" required><Textarea rows={3} value={adjustForm.reason} onChange={(event) => setAdjustForm((current) => ({ ...current, reason: event.target.value }))} placeholder="Stocktake correction, damaged units, supplier receipt…" /></FormField>
          {canViewMovements && (
            <div className="space-y-2 border-t border-line pt-4">
              <p className="inline-flex items-center gap-1.5 text-xs font-medium text-ink"><History className="size-3.5" /> Recent movements</p>
              {movementsLoading ? <p className="text-xs text-muted">Loading movements…</p> : movements.length === 0 ? <p className="text-xs text-muted">No movements recorded yet.</p> : (
                <ul className="space-y-2">
                  {movements.map((movement) => (
                    <li key={movement.id} className="flex items-center justify-between gap-3 rounded-md border border-line px-2.5 py-2 text-xs">
                      <div><p className="font-medium capitalize text-ink">{movement.movementType.replaceAll("_", " ")}</p><p className="text-muted">{movement.reason || "—"}</p></div>
                      <div className="text-right"><p className={movement.quantityDelta > 0 ? "font-semibold text-success tabular-nums" : "font-semibold text-danger tabular-nums"}>{movement.quantityDelta > 0 ? "+" : ""}{movement.quantityDelta}</p><p className="text-[10px] text-muted">{formatDate(movement.movedAt, true)}</p></div>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </form>
      </Sheet>

      <Dialog open={Boolean(archiving)} onClose={() => setArchiving(null)} title="Archive stock record?" description="Archiving removes the record from active stock. Records with reservations cannot be archived." size="sm"
        footer={<><Button variant="secondary" size="sm" onClick={() => setArchiving(null)} disabled={busy}>Cancel</Button><Button variant="danger" size="sm" onClick={() => void archiveStock()} disabled={busy}>{busy ? "Archiving…" : "Archive"}</Button></>}>
        <p className="text-sm text-ink-soft">{archiving ? `${archiving.productName} · ${archiving.warehouseName}` : ""}</p>
      </Dialog>
    </div>
  );
}

function WarehousePanel({ canManage }: { canManage: boolean }) {
  const [rows, setRows] = useState<WarehouseRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [reloadKey, setReloadKey] = useState(0);
  const [editing, setEditing] = useState<WarehouseRow | null>(null);
  const [creating, setCreating] = useState(false);
  const [archiving, setArchiving] = useState<WarehouseRow | null>(null);
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState("");
  const [form, setForm] = useState({ name: "", code: "", line1: "", city: "", state: "", postalCode: "", country: "" });

  const loadWarehouses = useCallback(async () => {
    setLoading(true); setError("");
    try {
      const result = await apiFetch<{ items: WarehouseRow[] }>("/api/v1/admin/warehouses?limit=50");
      setRows(result.items);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not load warehouses.");
    } finally { setLoading(false); }
  }, []);

  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { void loadWarehouses(); }, [loadWarehouses, reloadKey]);

  const openCreate = () => { setForm({ name: "", code: "", line1: "", city: "", state: "", postalCode: "", country: "" }); setFormError(""); setCreating(true); };
  const openEdit = (row: WarehouseRow) => { setForm({ name: row.name, code: row.code, line1: "", city: row.city, state: row.state, postalCode: "", country: row.country }); setFormError(""); setEditing(row); };
  const close = () => { setCreating(false); setEditing(null); };

  async function save(event: FormEvent) {
    event.preventDefault();
    setBusy(true); setFormError("");
    try {
      if (editing) {
        await apiFetch(`/api/v1/admin/warehouses/${editing.id}`, { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify(form) });
        toast.success("Warehouse updated");
      } else {
        await apiFetch("/api/v1/admin/warehouses", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(form) });
        toast.success("Warehouse created");
      }
      close(); setReloadKey((value) => value + 1);
    } catch (cause) {
      setFormError(cause instanceof Error ? cause.message : "The warehouse could not be saved.");
    } finally { setBusy(false); }
  }

  async function archive() {
    if (!archiving) return;
    setBusy(true);
    try {
      await apiFetch(`/api/v1/admin/warehouses/${archiving.id}`, { method: "DELETE" });
      toast.success("Warehouse archived"); setArchiving(null); setReloadKey((value) => value + 1);
    } catch (cause) {
      toast.error(cause instanceof Error ? cause.message : "The warehouse could not be archived.");
    } finally { setBusy(false); }
  }

  return (
    <>
      <Card>
        <div className="flex items-center justify-between gap-2 border-b border-line p-3">
          <p className="text-xs text-muted">{rows.filter((row) => row.status === "active").length} active warehouses</p>
          <div className="flex items-center gap-2">
            <Button variant="ghost" size="icon-sm" aria-label="Refresh" onClick={() => setReloadKey((value) => value + 1)} disabled={loading}><RefreshCw className={loading ? "animate-spin" : undefined} /></Button>
            {canManage && <Button size="sm" onClick={openCreate}><Plus /> New warehouse</Button>}
          </div>
        </div>
        {loading ? <TableSkeleton rows={4} columns={5} /> : error ? <ErrorState description={error} onRetry={() => setReloadKey((value) => value + 1)} /> : rows.length === 0 ? (
          <EmptyState icon={<WarehouseIcon className="size-5" />} title="No warehouses yet" description="Create a warehouse to store and track inventory." action={canManage ? <Button size="sm" onClick={openCreate}><Plus /> New warehouse</Button> : undefined} />
        ) : (
          <TableWrapper>
            <Table>
              <THead><TR><TH>Warehouse</TH><TH>Code</TH><TH>Location</TH><TH>Status</TH><TH className="w-24 text-right">Actions</TH></TR></THead>
              <TBody>
                {rows.map((row) => (
                  <TR key={row.id}>
                    <TD className="font-medium text-ink">{row.name}</TD>
                    <TD><Badge variant="outline">{row.code}</Badge></TD>
                    <TD className="text-xs text-muted">{[row.city, row.state, row.country].filter(Boolean).join(", ") || "—"}</TD>
                    <TD><StatusBadge status={row.status} /></TD>
                    <TD className="text-right">
                      {canManage && <div className="flex items-center justify-end gap-0.5"><Button variant="ghost" size="icon-sm" aria-label={`Edit ${row.name}`} onClick={() => openEdit(row)} disabled={row.status === "archived"}><Pencil /></Button><Button variant="ghost" size="icon-sm" aria-label={`Archive ${row.name}`} onClick={() => setArchiving(row)} disabled={row.status === "archived"}><Trash2 /></Button></div>}
                    </TD>
                  </TR>
                ))}
              </TBody>
            </Table>
          </TableWrapper>
        )}
      </Card>

      <Sheet open={creating || Boolean(editing)} onClose={close} title={editing ? "Edit warehouse" : "New warehouse"} width="md"
        footer={<><Button variant="secondary" size="sm" onClick={close} disabled={busy}>Cancel</Button><Button size="sm" onClick={(event) => void save(event)} disabled={busy}>{busy ? "Saving…" : editing ? "Save changes" : "Create warehouse"}</Button></>}>
        <form onSubmit={save} className="space-y-4">
          {formError && <div role="alert" className="rounded-lg border border-danger/20 bg-danger-soft px-3 py-2 text-xs text-danger">{formError}</div>}
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField label="Name" required><Input value={form.name} onChange={(event) => setForm((current) => ({ ...current, name: event.target.value }))} /></FormField>
            <FormField label="Code" required hint={editing ? "Codes cannot be changed." : "Unique short code, e.g. WH-BLR."}><Input value={form.code} onChange={(event) => setForm((current) => ({ ...current, code: event.target.value }))} disabled={Boolean(editing)} /></FormField>
          </div>
          <FormField label="Address"><Input value={form.line1} onChange={(event) => setForm((current) => ({ ...current, line1: event.target.value }))} /></FormField>
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField label="City"><Input value={form.city} onChange={(event) => setForm((current) => ({ ...current, city: event.target.value }))} /></FormField>
            <FormField label="State"><Input value={form.state} onChange={(event) => setForm((current) => ({ ...current, state: event.target.value }))} /></FormField>
            <FormField label="Postal code"><Input value={form.postalCode} onChange={(event) => setForm((current) => ({ ...current, postalCode: event.target.value }))} /></FormField>
            <FormField label="Country"><Input value={form.country} onChange={(event) => setForm((current) => ({ ...current, country: event.target.value }))} /></FormField>
          </div>
        </form>
      </Sheet>

      <Dialog open={Boolean(archiving)} onClose={() => setArchiving(null)} title="Archive warehouse?" description="Warehouses with remaining stock cannot be archived." size="sm"
        footer={<><Button variant="secondary" size="sm" onClick={() => setArchiving(null)} disabled={busy}>Cancel</Button><Button variant="danger" size="sm" onClick={() => void archive()} disabled={busy}>{busy ? "Archiving…" : "Archive"}</Button></>}>
        <p className="text-sm text-ink-soft">{archiving?.name}</p>
      </Dialog>
    </>
  );
}
