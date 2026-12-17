"use client";

import Link from "next/link";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { ChevronLeft, ChevronRight, MapPin, Pencil, Plus, RefreshCw, Search, Tags, Trash2, Truck } from "lucide-react";
import { toast } from "sonner";
import { apiFetch } from "@/lib/api/client";
import { formatCurrency, formatDate } from "@/lib/format";
import { Badge, StatusBadge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { FormField, Input, Select } from "@/components/ui/form";
import { Card } from "@/components/ui/card";
import { Table, TableWrapper, TBody, TD, TH, THead, TR } from "@/components/ui/table";
import { Dialog, Sheet } from "@/components/ui/overlay";
import { EmptyState, ErrorState, TableSkeleton } from "@/components/ui/feedback";

type Zone = { id: string; name: string; regions: string[]; countries: string[]; status: string; createdAt: string | null };
type Rate = { id: string; zoneId: string; name: string; method: string; amountMinor: number; currency: string; minWeightGrams: number; maxWeightGrams: number | null; freeAboveMinor: number | null; status: string };
type Shipment = { id: string; orderId: string | null; orderNumber: string; carrier: string; trackingNumber: string; status: string; shippedAt: string | null; deliveredAt: string | null; createdAt: string | null };

const emptyZone = { name: "", regions: "", countries: "", status: "active" };
const emptyRate = { name: "", method: "flat", amount: "0", minWeightGrams: "0", maxWeightGrams: "", freeAbove: "", status: "active" };

export function ShippingClient({ canManage, providerConfigured, provider }: { canManage: boolean; providerConfigured: boolean; provider: string }) {
  const [tab, setTab] = useState<"shipments" | "zones">("shipments");
  return (
    <div className="space-y-4">
      {!providerConfigured && (
        <div className="rounded-lg border border-warning/20 bg-warning-soft px-4 py-3 text-sm text-warning">
          <p className="font-medium">Carrier integration not configured</p>
          <p className="mt-0.5 text-xs">Zones, rates and manual shipments are fully manageable. Add SHIPPING_PROVIDER, SHIPPING_API_KEY and SHIPPING_WEBHOOK_SECRET to enable automated labels and tracking sync{provider !== "manual" ? ` for ${provider}` : ""}.</p>
        </div>
      )}
      <div className="inline-flex rounded-lg border border-line bg-surface p-0.5">
        <button type="button" onClick={() => setTab("shipments")} className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium ${tab === "shipments" ? "bg-brand text-white" : "text-muted hover:text-ink"}`}><Truck className="size-3.5" /> Shipments</button>
        <button type="button" onClick={() => setTab("zones")} className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium ${tab === "zones" ? "bg-brand text-white" : "text-muted hover:text-ink"}`}><MapPin className="size-3.5" /> Zones &amp; rates</button>
      </div>
      {tab === "shipments" ? <ShipmentsPanel /> : <ZonesPanel canManage={canManage} />}
    </div>
  );
}

function ShipmentsPanel() {
  const [rows, setRows] = useState<Shipment[]>([]);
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
      const result = await apiFetch<{ items: Shipment[]; nextCursor: string | null }>(`/api/v1/admin/shipping/shipments?${params.toString()}`);
      setRows(result.items); setNextCursor(result.nextCursor ?? undefined);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not load shipments.");
    } finally { setLoading(false); }
  }, [status]);

  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { void load(undefined); }, [load, reloadKey]);

  const filtered = rows.filter((row) => !search.trim() || `${row.orderNumber} ${row.carrier} ${row.trackingNumber}`.toLowerCase().includes(search.trim().toLowerCase()));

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
            {["pending", "label_created", "in_transit", "out_for_delivery", "delivered", "failed", "returned"].map((value) => <option key={value} value={value}>{value.replaceAll("_", " ")}</option>)}
          </Select>
          <Button variant="ghost" size="icon-sm" aria-label="Refresh" onClick={() => setReloadKey((value) => value + 1)} disabled={loading}><RefreshCw className={loading ? "animate-spin" : undefined} /></Button>
        </div>
        <span className="text-[11px] text-muted">{filtered.length} on this page</span>
      </div>
      {loading ? <TableSkeleton rows={6} columns={6} /> : error ? <ErrorState description={error} onRetry={() => setReloadKey((value) => value + 1)} /> : rows.length === 0 ? (
        <EmptyState icon={<Truck className="size-5" />} title="No shipments yet" description="Shipments created for fulfilled orders will be tracked here." />
      ) : (
        <>
          <TableWrapper>
            <Table className="min-w-[720px]">
              <THead><TR><TH>Order</TH><TH>Carrier</TH><TH>Tracking</TH><TH>Status</TH><TH>Shipped</TH><TH>Delivered</TH></TR></THead>
              <TBody>
                {filtered.map((row) => (
                  <TR key={row.id}>
                    <TD>{row.orderId ? <Link href={`/admin/orders/${row.orderId}`} className="font-medium text-brand hover:underline">{row.orderNumber || row.orderId.slice(0, 8)}</Link> : <span className="text-muted">—</span>}</TD>
                    <TD>{row.carrier || "—"}</TD>
                    <TD className="max-w-40 truncate text-xs text-muted">{row.trackingNumber || "—"}</TD>
                    <TD><StatusBadge status={row.status} /></TD>
                    <TD className="whitespace-nowrap text-xs text-muted">{formatDate(row.shippedAt)}</TD>
                    <TD className="whitespace-nowrap text-xs text-muted">{formatDate(row.deliveredAt)}</TD>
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

function ZonesPanel({ canManage }: { canManage: boolean }) {
  const [zones, setZones] = useState<Zone[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [reloadKey, setReloadKey] = useState(0);
  const [zoneForm, setZoneForm] = useState(emptyZone);
  const [zoneEditing, setZoneEditing] = useState<Zone | null>(null);
  const [zoneOpen, setZoneOpen] = useState(false);
  const [zoneArchiving, setZoneArchiving] = useState<Zone | null>(null);
  const [selectedZone, setSelectedZone] = useState<Zone | null>(null);
  const [rates, setRates] = useState<Rate[]>([]);
  const [ratesLoading, setRatesLoading] = useState(false);
  const [rateForm, setRateForm] = useState(emptyRate);
  const [rateEditing, setRateEditing] = useState<Rate | null>(null);
  const [rateOpen, setRateOpen] = useState(false);
  const [rateArchiving, setRateArchiving] = useState<Rate | null>(null);
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState("");

  const loadZones = useCallback(async () => {
    setLoading(true); setError("");
    try {
      const result = await apiFetch<{ items: Zone[] }>("/api/v1/admin/shipping/zones?limit=100");
      setZones(result.items);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not load zones.");
    } finally { setLoading(false); }
  }, []);

  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { void loadZones(); }, [loadZones, reloadKey]);

  const loadRates = useCallback(async (zoneId: string) => {
    setRatesLoading(true);
    try {
      const result = await apiFetch<{ items: Rate[] }>(`/api/v1/admin/shipping/rates?zoneId=${encodeURIComponent(zoneId)}&limit=100`);
      setRates(result.items);
    } catch {
      toast.error("Could not load rates for this zone.");
      setRates([]);
    } finally { setRatesLoading(false); }
  }, []);

  const openZone = (zone?: Zone) => {
    if (zone) { setZoneEditing(zone); setZoneForm({ name: zone.name, regions: zone.regions.join(", "), countries: zone.countries.join(", "), status: zone.status }); }
    else { setZoneEditing(null); setZoneForm(emptyZone); }
    setFormError(""); setZoneOpen(true);
  };

  async function saveZone(event: FormEvent) {
    event.preventDefault();
    setBusy(true); setFormError("");
    const payload = { name: zoneForm.name, regions: zoneForm.regions.split(",").map((value) => value.trim()).filter(Boolean), countries: zoneForm.countries.split(",").map((value) => value.trim().toUpperCase()).filter(Boolean), status: zoneForm.status };
    try {
      if (zoneEditing) await apiFetch(`/api/v1/admin/shipping/zones/${zoneEditing.id}`, { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify(payload) });
      else await apiFetch("/api/v1/admin/shipping/zones", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(payload) });
      toast.success(zoneEditing ? "Zone updated" : "Zone created");
      setZoneOpen(false); setReloadKey((value) => value + 1);
    } catch (cause) {
      setFormError(cause instanceof Error ? cause.message : "The zone could not be saved.");
    } finally { setBusy(false); }
  }

  async function archiveZone() {
    if (!zoneArchiving) return;
    setBusy(true);
    try {
      await apiFetch(`/api/v1/admin/shipping/zones/${zoneArchiving.id}`, { method: "DELETE" });
      toast.success("Zone archived"); setZoneArchiving(null); setReloadKey((value) => value + 1);
    } catch (cause) {
      toast.error(cause instanceof Error ? cause.message : "The zone could not be archived.");
    } finally { setBusy(false); }
  }

  const openRates = (zone: Zone) => { setSelectedZone(zone); setRateOpen(false); void loadRates(zone.id); };
  const openRate = (rate?: Rate) => {
    if (rate) { setRateEditing(rate); setRateForm({ name: rate.name, method: rate.method, amount: String(rate.amountMinor / 100), minWeightGrams: String(rate.minWeightGrams), maxWeightGrams: rate.maxWeightGrams === null ? "" : String(rate.maxWeightGrams), freeAbove: rate.freeAboveMinor === null ? "" : String(rate.freeAboveMinor / 100), status: rate.status }); }
    else { setRateEditing(null); setRateForm(emptyRate); }
    setFormError(""); setRateOpen(true);
  };

  async function saveRate(event: FormEvent) {
    event.preventDefault();
    if (!selectedZone) return;
    setBusy(true); setFormError("");
    const payload = {
      zoneId: selectedZone.id, name: rateForm.name, method: rateForm.method,
      amountMinor: Math.round(Number(rateForm.amount || 0) * 100),
      minWeightGrams: Number(rateForm.minWeightGrams || 0),
      maxWeightGrams: rateForm.maxWeightGrams === "" ? null : Number(rateForm.maxWeightGrams),
      freeAboveMinor: rateForm.freeAbove === "" ? null : Math.round(Number(rateForm.freeAbove) * 100),
      status: rateForm.status,
    };
    try {
      if (rateEditing) await apiFetch(`/api/v1/admin/shipping/rates/${rateEditing.id}`, { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify(payload) });
      else await apiFetch("/api/v1/admin/shipping/rates", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(payload) });
      toast.success(rateEditing ? "Rate updated" : "Rate created");
      setRateOpen(false); await loadRates(selectedZone.id);
    } catch (cause) {
      setFormError(cause instanceof Error ? cause.message : "The rate could not be saved.");
    } finally { setBusy(false); }
  }

  async function archiveRate() {
    if (!rateArchiving || !selectedZone) return;
    setBusy(true);
    try {
      await apiFetch(`/api/v1/admin/shipping/rates/${rateArchiving.id}`, { method: "DELETE" });
      toast.success("Rate archived"); setRateArchiving(null); await loadRates(selectedZone.id);
    } catch (cause) {
      toast.error(cause instanceof Error ? cause.message : "The rate could not be archived.");
    } finally { setBusy(false); }
  }

  return (
    <>
      <Card>
        <div className="flex items-center justify-between gap-2 border-b border-line p-3">
          <p className="text-xs text-muted">{zones.filter((zone) => zone.status === "active").length} active zones</p>
          <div className="flex items-center gap-2">
            <Button variant="ghost" size="icon-sm" aria-label="Refresh" onClick={() => setReloadKey((value) => value + 1)} disabled={loading}><RefreshCw className={loading ? "animate-spin" : undefined} /></Button>
            {canManage && <Button size="sm" onClick={() => openZone()}><Plus /> New zone</Button>}
          </div>
        </div>
        {loading ? <TableSkeleton rows={4} columns={4} /> : error ? <ErrorState description={error} onRetry={() => setReloadKey((value) => value + 1)} /> : zones.length === 0 ? (
          <EmptyState icon={<MapPin className="size-5" />} title="No shipping zones" description="Create zones and rates to control delivery pricing." action={canManage ? <Button size="sm" onClick={() => openZone()}><Plus /> New zone</Button> : undefined} />
        ) : (
          <TableWrapper>
            <Table>
              <THead><TR><TH>Zone</TH><TH>Coverage</TH><TH>Status</TH><TH className="w-32 text-right">Actions</TH></TR></THead>
              <TBody>
                {zones.map((zone) => (
                  <TR key={zone.id}>
                    <TD className="font-medium text-ink">{zone.name}</TD>
                    <TD>{[...zone.regions, ...zone.countries].length ? <div className="flex flex-wrap gap-1">{[...zone.regions, ...zone.countries].slice(0, 4).map((entry) => <Badge key={entry} variant="outline">{entry}</Badge>)}{[...zone.regions, ...zone.countries].length > 4 && <Badge variant="neutral">+{[...zone.regions, ...zone.countries].length - 4}</Badge>}</div> : <span className="text-muted">Anywhere</span>}</TD>
                    <TD><StatusBadge status={zone.status} /></TD>
                    <TD className="text-right">
                      <div className="flex items-center justify-end gap-0.5">
                        <Button variant="ghost" size="sm" onClick={() => openRates(zone)}><Tags /> Rates</Button>
                        {canManage && <Button variant="ghost" size="icon-sm" aria-label={`Edit ${zone.name}`} onClick={() => openZone(zone)} disabled={zone.status === "archived"}><Pencil /></Button>}
                        {canManage && <Button variant="ghost" size="icon-sm" aria-label={`Archive ${zone.name}`} onClick={() => setZoneArchiving(zone)} disabled={zone.status === "archived"}><Trash2 /></Button>}
                      </div>
                    </TD>
                  </TR>
                ))}
              </TBody>
            </Table>
          </TableWrapper>
        )}
      </Card>

      <Sheet open={zoneOpen} onClose={() => setZoneOpen(false)} title={zoneEditing ? "Edit zone" : "New shipping zone"} width="md"
        footer={<><Button variant="secondary" size="sm" onClick={() => setZoneOpen(false)} disabled={busy}>Cancel</Button><Button size="sm" onClick={(event) => void saveZone(event)} disabled={busy || !zoneForm.name.trim()}>{busy ? "Saving…" : zoneEditing ? "Save changes" : "Create zone"}</Button></>}>
        <form onSubmit={saveZone} className="space-y-4">
          {formError && <div role="alert" className="rounded-lg border border-danger/20 bg-danger-soft px-3 py-2 text-xs text-danger">{formError}</div>}
          <FormField label="Zone name" required><Input value={zoneForm.name} onChange={(event) => setZoneForm((current) => ({ ...current, name: event.target.value }))} placeholder="Domestic — South India" /></FormField>
          <FormField label="Regions" hint="Comma separated states or regions."><Input value={zoneForm.regions} onChange={(event) => setZoneForm((current) => ({ ...current, regions: event.target.value }))} placeholder="Karnataka, Tamil Nadu" /></FormField>
          <FormField label="Countries" hint="Comma separated ISO country codes."><Input value={zoneForm.countries} onChange={(event) => setZoneForm((current) => ({ ...current, countries: event.target.value }))} placeholder="IN, LK" /></FormField>
          <FormField label="Status"><Select value={zoneForm.status} onChange={(event) => setZoneForm((current) => ({ ...current, status: event.target.value }))}><option value="active">Active</option><option value="inactive">Inactive</option></Select></FormField>
        </form>
      </Sheet>

      <Sheet open={Boolean(selectedZone)} onClose={() => setSelectedZone(null)} title={selectedZone ? `Rates · ${selectedZone.name}` : "Rates"} description="Flat, free and weight-based delivery pricing." width="lg"
        footer={<Button variant="secondary" size="sm" onClick={() => setSelectedZone(null)}>Close</Button>}>
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <p className="text-xs text-muted">{rates.filter((rate) => rate.status === "active").length} active rates</p>
            {canManage && <Button size="sm" onClick={() => openRate()}><Plus /> New rate</Button>}
          </div>
          {ratesLoading ? <TableSkeleton rows={3} columns={4} /> : rates.length === 0 ? (
            <EmptyState icon={<Tags className="size-5" />} title="No rates in this zone" description="Add a rate so this zone can quote delivery charges." action={canManage ? <Button size="sm" onClick={() => openRate()}><Plus /> New rate</Button> : undefined} />
          ) : (
            <TableWrapper>
              <Table>
                <THead><TR><TH>Rate</TH><TH>Method</TH><TH className="text-right">Amount</TH><TH>Status</TH><TH className="w-20 text-right">Actions</TH></TR></THead>
                <TBody>
                  {rates.map((rate) => (
                    <TR key={rate.id}>
                      <TD className="font-medium text-ink">{rate.name}{rate.freeAboveMinor !== null && <span className="block text-[11px] text-muted">Free above {formatCurrency(rate.freeAboveMinor, rate.currency)}</span>}</TD>
                      <TD className="capitalize">{rate.method.replaceAll("_", " ")}</TD>
                      <TD className="text-right tabular-nums">{formatCurrency(rate.amountMinor, rate.currency, { maximumFractionDigits: 2 })}</TD>
                      <TD><StatusBadge status={rate.status} /></TD>
                      <TD className="text-right">{canManage && <div className="flex items-center justify-end gap-0.5"><Button variant="ghost" size="icon-sm" aria-label={`Edit ${rate.name}`} onClick={() => openRate(rate)} disabled={rate.status === "archived"}><Pencil /></Button><Button variant="ghost" size="icon-sm" aria-label={`Archive ${rate.name}`} onClick={() => setRateArchiving(rate)} disabled={rate.status === "archived"}><Trash2 /></Button></div>}</TD>
                    </TR>
                  ))}
                </TBody>
              </Table>
            </TableWrapper>
          )}
        </div>
      </Sheet>

      <Sheet open={rateOpen} onClose={() => setRateOpen(false)} title={rateEditing ? "Edit rate" : "New rate"} width="md"
        footer={<><Button variant="secondary" size="sm" onClick={() => setRateOpen(false)} disabled={busy}>Cancel</Button><Button size="sm" onClick={(event) => void saveRate(event)} disabled={busy || !rateForm.name.trim()}>{busy ? "Saving…" : rateEditing ? "Save changes" : "Create rate"}</Button></>}>
        <form onSubmit={saveRate} className="space-y-4">
          {formError && <div role="alert" className="rounded-lg border border-danger/20 bg-danger-soft px-3 py-2 text-xs text-danger">{formError}</div>}
          <FormField label="Rate name" required><Input value={rateForm.name} onChange={(event) => setRateForm((current) => ({ ...current, name: event.target.value }))} placeholder="Standard delivery" /></FormField>
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField label="Method"><Select value={rateForm.method} onChange={(event) => setRateForm((current) => ({ ...current, method: event.target.value }))}><option value="flat">Flat rate</option><option value="free">Free</option><option value="weight_based">Weight based</option></Select></FormField>
            <FormField label="Amount" hint="Major units, e.g. 49.00."><Input type="number" min={0} step="0.01" value={rateForm.amount} onChange={(event) => setRateForm((current) => ({ ...current, amount: event.target.value }))} disabled={rateForm.method === "free"} /></FormField>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField label="Minimum weight (g)"><Input type="number" min={0} value={rateForm.minWeightGrams} onChange={(event) => setRateForm((current) => ({ ...current, minWeightGrams: event.target.value }))} /></FormField>
            <FormField label="Maximum weight (g)" hint="Leave blank for no upper bound."><Input type="number" min={0} value={rateForm.maxWeightGrams} onChange={(event) => setRateForm((current) => ({ ...current, maxWeightGrams: event.target.value }))} /></FormField>
          </div>
          <FormField label="Free above" hint="Optional order subtotal in major units."><Input type="number" min={0} step="0.01" value={rateForm.freeAbove} onChange={(event) => setRateForm((current) => ({ ...current, freeAbove: event.target.value }))} /></FormField>
          <FormField label="Status"><Select value={rateForm.status} onChange={(event) => setRateForm((current) => ({ ...current, status: event.target.value }))}><option value="active">Active</option><option value="inactive">Inactive</option></Select></FormField>
        </form>
      </Sheet>

      <Dialog open={Boolean(zoneArchiving)} onClose={() => setZoneArchiving(null)} title="Archive shipping zone?" description="Rates remain for audit history, but the zone is no longer offered at checkout." size="sm"
        footer={<><Button variant="secondary" size="sm" onClick={() => setZoneArchiving(null)} disabled={busy}>Cancel</Button><Button variant="danger" size="sm" onClick={() => void archiveZone()} disabled={busy}>{busy ? "Archiving…" : "Archive"}</Button></>}>
        <p className="text-sm text-ink-soft">{zoneArchiving?.name}</p>
      </Dialog>

      <Dialog open={Boolean(rateArchiving)} onClose={() => setRateArchiving(null)} title="Archive rate?" description="The rate will no longer be quoted at checkout." size="sm"
        footer={<><Button variant="secondary" size="sm" onClick={() => setRateArchiving(null)} disabled={busy}>Cancel</Button><Button variant="danger" size="sm" onClick={() => void archiveRate()} disabled={busy}>{busy ? "Archiving…" : "Archive"}</Button></>}>
        <p className="text-sm text-ink-soft">{rateArchiving?.name}</p>
      </Dialog>
    </>
  );
}
