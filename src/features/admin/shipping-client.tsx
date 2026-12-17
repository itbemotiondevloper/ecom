"use client";

import { useCallback, useEffect, useState } from "react";
import { Plus, RefreshCw } from "lucide-react";
import { toast } from "sonner";
import { apiFetch } from "@/lib/api/client";
import { formatCurrency, formatDate } from "@/lib/format";
import { StatusBadge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { FormField, Input, Select } from "@/components/ui/form";
import { Card } from "@/components/ui/card";
import { Table, TableWrapper, TBody, TD, TH, THead, TR } from "@/components/ui/table";
import { EmptyState, ErrorState, TableSkeleton } from "@/components/ui/feedback";
import { CursorPagination, Tabs } from "@/components/ui/tabs";
import { Sheet, Dialog } from "@/components/ui/overlay";

type Zone = { id: string; name: string; regions: string[]; countries: string[]; status: string; createdAt: string | null };
type Rate = { id: string; zoneId: string; name: string; method: string; amountMinor: number; currency: string; freeAboveMinor: number | null; status: string; createdAt: string | null };
type Shipment = { id: string; orderId: string | null; orderNumber: string; carrier: string; trackingNumber: string; status: string; shippedAt: string | null; createdAt: string | null };

export function ShippingClient({ canManage, provider, providerConfigured }: { canManage: boolean; provider: string; providerConfigured: boolean }) {
  const [zones, setZones] = useState<Zone[]>([]);
  const [rates, setRates] = useState<Rate[]>([]);
  const [shipments, setShipments] = useState<Shipment[]>([]);
  const [nextShipCursor, setNextShipCursor] = useState<string | undefined>();
  const [shipHistory, setShipHistory] = useState<(string | undefined)[]>([undefined]);
  const [shipPage, setShipPage] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [reloadKey, setReloadKey] = useState(0);

  // Zone form
  const [zoneSheet, setZoneSheet] = useState(false);
  const [editingZone, setEditingZone] = useState<Zone | null>(null);
  const [zoneName, setZoneName] = useState("");
  const [zoneRegions, setZoneRegions] = useState("");
  const [zoneBusy, setZoneBusy] = useState(false);
  const [archiveZone, setArchiveZone] = useState<Zone | null>(null);

  // Rate form
  const [rateSheet, setRateSheet] = useState(false);
  const [editingRate, setEditingRate] = useState<Rate | null>(null);
  const [rateZoneId, setRateZoneId] = useState("");
  const [rateName, setRateName] = useState("");
  const [rateMethod, setRateMethod] = useState("flat");
  const [rateAmount, setRateAmount] = useState("");
  const [rateFreeAbove, setRateFreeAbove] = useState("");
  const [rateBusy, setRateBusy] = useState(false);

  const loadAll = useCallback(async (shipCursor?: string) => {
    setLoading(true); setError("");
    try {
      const [z, r, s] = await Promise.all([
        apiFetch<{ items: Zone[] }>("/api/v1/admin/shipping/zones?limit=50"),
        apiFetch<{ items: Rate[] }>("/api/v1/admin/shipping/rates?limit=50"),
        apiFetch<{ items: Shipment[]; nextCursor: string | null }>(`/api/v1/admin/shipping/shipments?limit=25${shipCursor ? `&cursor=${shipCursor}` : ""}`),
      ]);
      setZones(z.items); setRates(r.items); setShipments(s.items); setNextShipCursor(s.nextCursor ?? undefined);
    } catch (e) { setError(e instanceof Error ? e.message : "Could not load shipping data"); }
    finally { setLoading(false); }
  }, []);

  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { void loadAll(); }, [loadAll, reloadKey]);

  const openZone = (zone?: Zone) => { setEditingZone(zone ?? null); setZoneName(zone?.name ?? ""); setZoneRegions(zone?.regions.join(", ") ?? ""); setZoneSheet(true); };
  const saveZone = async () => {
    if (!zoneName.trim()) return;
    setZoneBusy(true);
    try {
      const payload = { name: zoneName.trim(), regions: zoneRegions.split(",").map((r) => r.trim()).filter(Boolean), countries: ["IN"], status: "active" };
      if (editingZone) await apiFetch(`/api/v1/admin/shipping/zones/${editingZone.id}`, { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify(payload) });
      else await apiFetch("/api/v1/admin/shipping/zones", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(payload) });
      toast.success(editingZone ? "Zone updated" : "Zone created");
      setZoneSheet(false); setReloadKey((k) => k + 1);
    } catch (e) { toast.error(e instanceof Error ? e.message : "Failed to save zone"); }
    finally { setZoneBusy(false); }
  };
  const doArchiveZone = async () => {
    if (!archiveZone) return;
    setZoneBusy(true);
    try { await apiFetch(`/api/v1/admin/shipping/zones/${archiveZone.id}`, { method: "DELETE" }); toast.success("Zone archived"); setArchiveZone(null); setReloadKey((k) => k + 1); }
    catch (e) { toast.error(e instanceof Error ? e.message : "Failed"); }
    finally { setZoneBusy(false); }
  };

  const openRate = (rate?: Rate) => { setEditingRate(rate ?? null); setRateName(rate?.name ?? ""); setRateZoneId(rate?.zoneId ?? (zones[0]?.id ?? "")); setRateMethod(rate?.method ?? "flat"); setRateAmount(rate ? String(rate.amountMinor / 100) : ""); setRateFreeAbove(rate?.freeAboveMinor ? String(rate.freeAboveMinor / 100) : ""); setRateSheet(true); };
  const saveRate = async () => {
    if (!rateName.trim() || !rateZoneId) return;
    setRateBusy(true);
    try {
      const payload = { zoneId: rateZoneId, name: rateName.trim(), method: rateMethod, amountMinor: Math.round(Number(rateAmount || 0) * 100), currency: "INR", freeAboveMinor: rateFreeAbove ? Math.round(Number(rateFreeAbove) * 100) : null, minWeightGrams: 0, maxWeightGrams: null, status: "active" };
      if (editingRate) await apiFetch(`/api/v1/admin/shipping/rates/${editingRate.id}`, { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify(payload) });
      else await apiFetch("/api/v1/admin/shipping/rates", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(payload) });
      toast.success(editingRate ? "Rate updated" : "Rate created");
      setRateSheet(false); setReloadKey((k) => k + 1);
    } catch (e) { toast.error(e instanceof Error ? e.message : "Failed"); }
    finally { setRateBusy(false); }
  };

  if (loading) return <TableSkeleton rows={5} columns={4} />;
  if (error) return <ErrorState description={error} onRetry={() => setReloadKey((k) => k + 1)} />;

  return (
    <>
      {!providerConfigured && <div className="rounded-xl border border-warning/30 bg-warning-soft px-4 py-3 text-xs text-ink-soft">Automated shipping labels and tracking are disabled. Configure <strong>SHIPPING_PROVIDER</strong>, <strong>SHIPPING_API_KEY</strong> in .env.local to enable them. Manual zones, rates and shipment tracking work without it.</div>}

      <Tabs items={[
        {
          id: "zones", label: "Zones", count: zones.length, content: (
            <div className="space-y-3">
              {canManage && <div className="flex justify-end"><Button size="sm" onClick={() => openZone()}><Plus /> New zone</Button></div>}
              <Card>
                {zones.length === 0 ? <EmptyState title="No shipping zones" description="Create zones to define where you ship." action={canManage ? <Button size="sm" onClick={() => openZone()}><Plus /> New zone</Button> : undefined} /> : (
                  <TableWrapper><Table><THead><TR><TH>Zone</TH><TH>Regions</TH><TH>Status</TH>{canManage && <TH className="w-24">Actions</TH>}</TR></THead>
                    <TBody>{zones.map((z) => <TR key={z.id}><TD className="font-medium text-ink">{z.name}</TD><TD className="text-xs text-muted">{z.regions.join(", ") || z.countries.join(", ")}</TD><TD><StatusBadge status={z.status} /></TD>{canManage && <TD><div className="flex gap-1.5"><Button size="sm" variant="secondary" onClick={() => openZone(z)}>Edit</Button><Button size="sm" variant="danger-ghost" onClick={() => setArchiveZone(z)}>Archive</Button></div></TD>}</TR>)}</TBody>
                  </Table></TableWrapper>
                )}
              </Card>
            </div>
          ),
        },
        {
          id: "rates", label: "Rates", count: rates.length, content: (
            <div className="space-y-3">
              {canManage && <div className="flex justify-end"><Button size="sm" onClick={() => openRate()}><Plus /> New rate</Button></div>}
              <Card>
                {rates.length === 0 ? <EmptyState title="No shipping rates" description="Add rates to your zones." action={canManage ? <Button size="sm" onClick={() => openRate()}><Plus /> New rate</Button> : undefined} /> : (
                  <TableWrapper><Table className="min-w-[600px]"><THead><TR><TH>Rate</TH><TH>Zone</TH><TH>Method</TH><TH className="text-right">Amount</TH><TH>Free above</TH><TH>Status</TH>{canManage && <TH className="w-16">Edit</TH>}</TR></THead>
                    <TBody>{rates.map((r) => <TR key={r.id}><TD className="font-medium text-ink">{r.name}</TD><TD className="text-xs text-muted">{zones.find((z) => z.id === r.zoneId)?.name ?? r.zoneId}</TD><TD className="text-xs capitalize">{r.method.replace("_", " ")}</TD><TD className="text-right tabular-nums">{r.method === "free" ? "Free" : formatCurrency(r.amountMinor, r.currency)}</TD><TD className="text-xs text-muted">{r.freeAboveMinor ? formatCurrency(r.freeAboveMinor, r.currency) : "—"}</TD><TD><StatusBadge status={r.status} /></TD>{canManage && <TD><Button size="sm" variant="secondary" onClick={() => openRate(r)}>Edit</Button></TD>}</TR>)}</TBody>
                  </Table></TableWrapper>
                )}
              </Card>
            </div>
          ),
        },
        {
          id: "shipments", label: "Shipments", count: shipments.length, content: (
            <Card>
              <div className="flex justify-end p-3"><Button variant="ghost" size="icon-sm" onClick={() => setReloadKey((k) => k + 1)}><RefreshCw className="size-4" /></Button></div>
              {shipments.length === 0 ? <EmptyState title="No shipments" description="Shipments are created when orders are fulfilled." /> : (
                <>
                  <TableWrapper><Table className="min-w-[640px]"><THead><TR><TH>Order</TH><TH>Carrier</TH><TH>Tracking</TH><TH>Status</TH><TH>Shipped</TH><TH>Created</TH></TR></THead>
                    <TBody>{shipments.map((s) => <TR key={s.id}><TD className="font-medium text-ink">{s.orderNumber || s.orderId?.slice(0, 8).toUpperCase() || "—"}</TD><TD className="text-sm">{s.carrier || "—"}</TD><TD className="font-mono text-xs">{s.trackingNumber || "—"}</TD><TD><StatusBadge status={s.status} /></TD><TD className="text-xs text-muted whitespace-nowrap">{formatDate(s.shippedAt)}</TD><TD className="text-xs text-muted whitespace-nowrap">{formatDate(s.createdAt)}</TD></TR>)}</TBody>
                  </Table></TableWrapper>
                  <CursorPagination hasNext={Boolean(nextShipCursor)} disabled={loading} summary={`Page ${shipPage + 1}`}
                    onPrevious={() => { const next = shipPage - 1; setShipPage(next); void loadAll(shipHistory[next]); }}
                    onNext={() => { const c = nextShipCursor; setShipHistory((h) => [...h.slice(0, shipPage + 1), c]); setShipPage((p) => p + 1); void loadAll(c); }} />
                </>
              )}
            </Card>
          ),
        },
      ]} />

      <Sheet open={zoneSheet} onClose={() => setZoneSheet(false)} title={editingZone ? "Edit zone" : "New shipping zone"} width="sm"
        footer={<><Button variant="secondary" size="sm" onClick={() => setZoneSheet(false)}>Cancel</Button><Button size="sm" onClick={() => void saveZone()} disabled={zoneBusy || !zoneName.trim()}>{zoneBusy ? "Saving…" : editingZone ? "Save" : "Create zone"}</Button></>}>
        <div className="space-y-4">
          <FormField label="Zone name" required><Input value={zoneName} onChange={(e) => setZoneName(e.target.value)} placeholder="India Standard" /></FormField>
          <FormField label="Regions" hint="Comma-separated states or regions."><Input value={zoneRegions} onChange={(e) => setZoneRegions(e.target.value)} placeholder="Maharashtra, Delhi, Karnataka" /></FormField>
        </div>
      </Sheet>

      <Sheet open={rateSheet} onClose={() => setRateSheet(false)} title={editingRate ? "Edit rate" : "New shipping rate"} width="sm"
        footer={<><Button variant="secondary" size="sm" onClick={() => setRateSheet(false)}>Cancel</Button><Button size="sm" onClick={() => void saveRate()} disabled={rateBusy}>{rateBusy ? "Saving…" : editingRate ? "Save" : "Create rate"}</Button></>}>
        <div className="space-y-4">
          <FormField label="Zone" required><Select value={rateZoneId} onChange={(e) => setRateZoneId(e.target.value)}><option value="">Select zone…</option>{zones.filter((z) => z.status === "active").map((z) => <option key={z.id} value={z.id}>{z.name}</option>)}</Select></FormField>
          <FormField label="Rate name" required><Input value={rateName} onChange={(e) => setRateName(e.target.value)} placeholder="Standard Delivery (3-5 days)" /></FormField>
          <FormField label="Method"><Select value={rateMethod} onChange={(e) => setRateMethod(e.target.value)}><option value="flat">Flat rate</option><option value="free">Free shipping</option><option value="weight_based">Weight based</option></Select></FormField>
          {rateMethod !== "free" && <FormField label="Amount (₹)" required><Input type="number" min={0} step="0.01" value={rateAmount} onChange={(e) => setRateAmount(e.target.value)} placeholder="99.00" /></FormField>}
          <FormField label="Free shipping above (₹)" hint="Leave blank to never offer free shipping."><Input type="number" min={0} step="0.01" value={rateFreeAbove} onChange={(e) => setRateFreeAbove(e.target.value)} placeholder="999.00" /></FormField>
        </div>
      </Sheet>

      <Dialog open={Boolean(archiveZone)} onClose={() => setArchiveZone(null)} title="Archive zone?" description="All rates in this zone will also stop being offered. Orders already placed are not affected." size="sm"
        footer={<><Button variant="secondary" size="sm" onClick={() => setArchiveZone(null)}>Cancel</Button><Button variant="danger" size="sm" disabled={zoneBusy} onClick={() => void doArchiveZone()}>{zoneBusy ? "Archiving…" : "Archive"}</Button></>}>
        <p className="text-sm text-ink-soft">{archiveZone?.name}</p>
      </Dialog>
    </>
  );
}
