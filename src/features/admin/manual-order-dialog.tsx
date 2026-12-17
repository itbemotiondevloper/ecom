"use client";

import { useEffect, useState } from "react";
import { LoaderCircle, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { apiFetch } from "@/lib/api/client";
import { formatCurrency } from "@/lib/format";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/overlay";
import { FormField, Input, Select } from "@/components/ui/form";

type StockVariant = {
  variantId: string; productId: string; sku: string; productName: string;
  status: string; sellingPriceMinor: number; currency: string; availableQuantity: number;
};
type Warehouse = { id: string; name: string; code: string };
type Line = StockVariant & { quantity: number };
type Address = { fullName: string; phone: string; line1: string; line2: string; city: string; state: string; postalCode: string; country: string };

const blankAddress: Address = { fullName: "", phone: "", line1: "", line2: "", city: "", state: "", postalCode: "", country: "India" };

export function ManualOrderDialog({ open, onClose, onCreated }: { open: boolean; onClose: () => void; onCreated: (id: string) => void }) {
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [warehouses, setWarehouses] = useState<Warehouse[]>([]);
  const [variants, setVariants] = useState<StockVariant[]>([]);
  const [warehouseId, setWarehouseId] = useState("");
  const [customerName, setCustomerName] = useState("");
  const [customerEmail, setCustomerEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [paymentMethod, setPaymentMethod] = useState<"cod" | "other_online">("cod");
  const [shippingAddress, setShippingAddress] = useState<Address>(blankAddress);
  const [billingSame, setBillingSame] = useState(true);
  const [billingAddress, setBillingAddress] = useState<Address>(blankAddress);
  const [shippingMinor, setShippingMinor] = useState("0");
  const [taxMinor, setTaxMinor] = useState("0");
  const [discountMinor, setDiscountMinor] = useState("0");
  const [notes, setNotes] = useState("");
  const [lines, setLines] = useState<Line[]>([]);
  const [selectedVariant, setSelectedVariant] = useState("");
  const [idempotencyKey, setIdempotencyKey] = useState("");

  useEffect(() => {
    if (!open) return;
    let active = true;
    const load = async () => {
      setLoading(true);
      setIdempotencyKey(crypto.randomUUID());
      try {
        const options = await apiFetch<{ warehouses: Warehouse[]; variants: StockVariant[] }>("/api/v1/admin/inventory/options");
        if (!active) return;
        setWarehouses(options.warehouses);
        setVariants(options.variants);
        setWarehouseId(options.warehouses[0]?.id ?? "");
      } catch (cause: unknown) {
        if (active) setError(cause instanceof Error ? cause.message : "Could not load stock options.");
      } finally {
        if (active) setLoading(false);
      }
    };
    void load();
    return () => { active = false; };
  }, [open]);

  function addLine() {
    const variant = variants.find((item) => item.variantId === selectedVariant);
    if (!variant) { setError("Select a variant to add."); return; }
    if (lines.some((line) => line.variantId === variant.variantId)) { setError("That variant is already on the order. Change its quantity instead."); return; }
    setError("");
    setLines((current) => [...current, { ...variant, quantity: 1 }]);
    setSelectedVariant("");
  }

  const subtotal = lines.reduce((sum, line) => sum + line.sellingPriceMinor * line.quantity, 0);
  const shipping = Math.round((Number(shippingMinor) || 0) * 100);
  const tax = Math.round((Number(taxMinor) || 0) * 100);
  const discount = Math.round((Number(discountMinor) || 0) * 100);
  const currency = lines[0]?.currency ?? "INR";

  async function submit() {
    setError("");
    if (!customerName.trim() || !shippingAddress.fullName.trim() || !shippingAddress.line1.trim() || !shippingAddress.city.trim() || !shippingAddress.postalCode.trim()) {
      setError("Enter the customer name and a complete shipping address."); return;
    }
    if (lines.length === 0) { setError("Add at least one variant."); return; }
    if (!warehouseId) { setError("Select a warehouse."); return; }
    setSaving(true);
    try {
      const result = await apiFetch<{ order: { id: string } }>("/api/v1/admin/orders/create", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          idempotencyKey,
          customerName: customerName.trim(),
          customerEmail: customerEmail.trim(),
          phone: phone.trim(),
          warehouseId,
          paymentMethod,
          shippingAddress: { ...shippingAddress, phone: phone.trim() || shippingAddress.phone },
          billingAddress: billingSame ? undefined : billingAddress,
          items: lines.map((line) => ({ productId: line.productId, variantId: line.variantId, quantity: line.quantity })),
          shippingMinor: shipping,
          taxMinor: tax,
          discountMinor: discount,
          notes: notes.trim(),
        }),
      });
      toast.success("Manual order created and stock deducted");
      setLines([]);
      setCustomerName(""); setCustomerEmail(""); setPhone(""); setNotes("");
      setShippingAddress(blankAddress); setBillingAddress(blankAddress);
      onCreated(result.order.id);
      onClose();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "The order could not be created.");
    } finally { setSaving(false); }
  }

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title="Create manual order"
      description="Prices, totals and stock are resolved on the server. Stock is deducted transactionally."
      size="xl"
      footer={<>
        <span className="mr-auto text-xs text-muted">{lines.length} item{lines.length === 1 ? "" : "s"} · {formatCurrency(Math.max(0, subtotal + shipping + tax - discount), currency)}</span>
        <Button variant="secondary" size="sm" onClick={onClose}>Cancel</Button>
        <Button size="sm" disabled={saving || loading} onClick={() => void submit()}>{saving ? <LoaderCircle className="animate-spin" /> : null}{saving ? "Creating…" : "Create order"}</Button>
      </>}
    >
      <div className="space-y-5">
        {error && <p role="alert" className="rounded-lg border border-danger/20 bg-danger-soft px-3 py-2 text-xs text-danger">{error}</p>}
        <section className="space-y-3">
          <h3 className="text-xs font-semibold uppercase tracking-wide text-muted">Customer &amp; fulfilment</h3>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <FormField label="Customer name" required><Input value={customerName} onChange={(event) => setCustomerName(event.target.value)} /></FormField>
            <FormField label="Email"><Input type="email" value={customerEmail} onChange={(event) => setCustomerEmail(event.target.value)} /></FormField>
            <FormField label="Phone"><Input value={phone} onChange={(event) => setPhone(event.target.value)} /></FormField>
            <FormField label="Warehouse" required><Select value={warehouseId} onChange={(event) => setWarehouseId(event.target.value)}><option value="">Select warehouse</option>{warehouses.map((warehouse) => <option key={warehouse.id} value={warehouse.id}>{warehouse.name} ({warehouse.code})</option>)}</Select></FormField>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <FormField label="Payment method"><Select value={paymentMethod} onChange={(event) => setPaymentMethod(event.target.value as "cod" | "other_online")}><option value="cod">Cash on delivery</option><option value="other_online">Other online (payment recorded)</option></Select></FormField>
            <FormField label="Order note"><Input value={notes} onChange={(event) => setNotes(event.target.value)} placeholder="Optional note from the customer" /></FormField>
          </div>
        </section>

        <section className="space-y-3">
          <div className="flex items-center justify-between"><h3 className="text-xs font-semibold uppercase tracking-wide text-muted">Shipping address</h3><label className="flex items-center gap-1.5 text-xs text-ink-soft"><input type="checkbox" checked={billingSame} onChange={(event) => setBillingSame(event.target.checked)} /> Billing address is the same</label></div>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {(["fullName", "line1", "line2", "city", "state", "postalCode", "country"] as const).map((field) => (
              <FormField key={field} label={field === "fullName" ? "Recipient" : field.replace(/([A-Z])/g, " $1").replace(/^./, (value) => value.toUpperCase())} className={field === "line1" ? "sm:col-span-2" : undefined}>
                <Input value={shippingAddress[field]} onChange={(event) => setShippingAddress({ ...shippingAddress, [field]: event.target.value })} />
              </FormField>
            ))}
          </div>
          {!billingSame && (
            <div className="grid gap-3 rounded-lg border border-line bg-surface-2 p-3 sm:grid-cols-2 lg:grid-cols-4">
              {(["fullName", "line1", "line2", "city", "state", "postalCode", "country"] as const).map((field) => (
                <FormField key={field} label={`Billing ${field.replace(/([A-Z])/g, " $1").toLowerCase()}`}>
                  <Input value={billingAddress[field]} onChange={(event) => setBillingAddress({ ...billingAddress, [field]: event.target.value })} />
                </FormField>
              ))}
            </div>
          )}
        </section>

        <section className="space-y-3">
          <h3 className="text-xs font-semibold uppercase tracking-wide text-muted">Items</h3>
          <div className="flex flex-wrap items-end gap-2 rounded-lg border border-line bg-surface-2 p-3">
            <FormField label="Available variant" className="min-w-64 flex-1">
              <Select value={selectedVariant} onChange={(event) => setSelectedVariant(event.target.value)} disabled={loading}>
                <option value="">{loading ? "Loading variants…" : "Select product variant"}</option>
                {variants.map((variant) => <option key={variant.variantId} value={variant.variantId}>{variant.productName} · {variant.sku} · {formatCurrency(variant.sellingPriceMinor, variant.currency)} · {variant.availableQuantity} available</option>)}
              </Select>
            </FormField>
            <Button size="sm" variant="secondary" onClick={addLine} disabled={loading || !selectedVariant}><Plus /> Add item</Button>
          </div>
          {lines.length === 0 ? <p className="rounded-lg border border-dashed border-line py-6 text-center text-xs text-muted">No items added yet.</p> : (
            <div className="divide-y divide-line overflow-hidden rounded-lg border border-line">
              {lines.map((line, index) => (
                <div key={line.variantId} className="grid items-center gap-2 p-2 sm:grid-cols-[1fr_100px_120px_auto]">
                  <div className="min-w-0"><p className="truncate text-xs font-medium text-ink">{line.productName}</p><p className="text-[11px] text-muted">{line.sku} · {formatCurrency(line.sellingPriceMinor, line.currency)} · {line.availableQuantity} available</p></div>
                  <Input type="number" min={1} max={1000} value={line.quantity} onChange={(event) => setLines((current) => current.map((item, i) => i === index ? { ...item, quantity: Math.max(1, Math.min(1000, Number(event.target.value) || 1)) } : item))} className="h-8 text-xs" />
                  <p className="text-right text-xs font-medium tabular-nums text-ink">{formatCurrency(line.sellingPriceMinor * line.quantity, line.currency)}</p>
                  <Button size="icon-sm" variant="ghost" aria-label="Remove item" onClick={() => setLines((current) => current.filter((_, i) => i !== index))}><Trash2 /></Button>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="space-y-3">
          <h3 className="text-xs font-semibold uppercase tracking-wide text-muted">Amounts (major currency units)</h3>
          <div className="grid gap-3 sm:grid-cols-3">
            <FormField label="Shipping"><Input type="number" min={0} step="0.01" value={shippingMinor} onChange={(event) => setShippingMinor(event.target.value)} /></FormField>
            <FormField label="Tax"><Input type="number" min={0} step="0.01" value={taxMinor} onChange={(event) => setTaxMinor(event.target.value)} /></FormField>
            <FormField label="Discount"><Input type="number" min={0} step="0.01" value={discountMinor} onChange={(event) => setDiscountMinor(event.target.value)} /></FormField>
          </div>
          <div className="flex justify-end gap-6 rounded-lg bg-surface-2 p-3 text-xs">
            <span className="text-muted">Subtotal <b className="ml-1 text-ink">{formatCurrency(subtotal, currency)}</b></span>
            <span className="text-muted">Total <b className="ml-1 text-ink">{formatCurrency(Math.max(0, subtotal + shipping + tax - discount), currency)}</b></span>
          </div>
        </section>
      </div>
    </Dialog>
  );
}
