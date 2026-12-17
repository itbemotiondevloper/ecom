"use client";

import { useState, type FormEvent } from "react";
import { toast } from "sonner";
import { CheckCircle2, Settings as SettingsIcon } from "lucide-react";
import { apiFetch } from "@/lib/api/client";
import { Button } from "@/components/ui/button";
import { FormField, Input, Select } from "@/components/ui/form";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";

type StoreSettings = { storeName: string; defaultCurrency: string; timeZone: string; locale: string; taxDisplayMode: "inclusive" | "exclusive" };

const currencies = ["INR", "USD", "EUR", "GBP", "AED", "AUD", "CAD", "SGD"];

export function SettingsClient({ initial, canUpdate, integrations }: { initial: StoreSettings; canUpdate: boolean; integrations: { cloudinary: boolean; payments: boolean; shipping: boolean } }) {
  const [form, setForm] = useState<StoreSettings>(initial);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function save(event: FormEvent) {
    event.preventDefault();
    setBusy(true); setError("");
    try {
      await apiFetch("/api/v1/admin/settings/store", { method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify(form) });
      toast.success("Store settings saved");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Settings could not be saved.");
    } finally { setBusy(false); }
  }

  return (
    <form onSubmit={save} className="space-y-4">
      <Card>
        <CardHeader><div><CardTitle>Store profile</CardTitle><p className="text-xs text-muted">Currency and locale drive money formatting across the admin. Existing orders keep their captured currency.</p></div></CardHeader>
        <CardContent className="space-y-4">
          {error && <div role="alert" className="rounded-lg border border-danger/20 bg-danger-soft px-3 py-2 text-xs text-danger">{error}</div>}
          <FormField label="Store name" required><Input value={form.storeName} onChange={(event) => setForm((current) => ({ ...current, storeName: event.target.value }))} disabled={!canUpdate} /></FormField>
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField label="Default currency" hint="ISO 4217 code. Money is stored in minor units.">
              <Select value={form.defaultCurrency} onChange={(event) => setForm((current) => ({ ...current, defaultCurrency: event.target.value }))} disabled={!canUpdate}>
                {currencies.includes(form.defaultCurrency) ? null : <option value={form.defaultCurrency}>{form.defaultCurrency}</option>}
                {currencies.map((currency) => <option key={currency} value={currency}>{currency}</option>)}
              </Select>
            </FormField>
            <FormField label="Locale" hint="BCP 47 locale, e.g. en-IN."><Input value={form.locale} onChange={(event) => setForm((current) => ({ ...current, locale: event.target.value }))} disabled={!canUpdate} /></FormField>
            <FormField label="Time zone" hint="IANA timezone, e.g. Asia/Kolkata."><Input value={form.timeZone} onChange={(event) => setForm((current) => ({ ...current, timeZone: event.target.value }))} disabled={!canUpdate} /></FormField>
            <FormField label="Tax display"><Select value={form.taxDisplayMode} onChange={(event) => setForm((current) => ({ ...current, taxDisplayMode: event.target.value as StoreSettings["taxDisplayMode"] }))} disabled={!canUpdate}><option value="inclusive">Tax inclusive</option><option value="exclusive">Tax exclusive</option></Select></FormField>
          </div>
          {canUpdate && <div className="flex justify-end"><Button size="sm" type="submit" disabled={busy}>{busy ? "Saving…" : "Save settings"}</Button></div>}
          {!canUpdate && <p className="text-xs text-muted">Your role has read-only access to store settings.</p>}
        </CardContent>
      </Card>

      <Card>
        <CardHeader><div><CardTitle>Integration readiness</CardTitle><p className="text-xs text-muted">Secrets are read from the server environment and never displayed in the admin.</p></div></CardHeader>
        <CardContent className="space-y-2">
          <Integration label="Cloudinary media" note="Signed server-side uploads for images and video." configured={integrations.cloudinary} />
          <Integration label="Razorpay payments" note="Payments, refunds and verified webhooks." configured={integrations.payments} />
          <Integration label="Shipping carrier" note="Automated labels and tracking sync." configured={integrations.shipping} />
          <div className="rounded-lg border border-line bg-surface-2 px-3 py-2 text-xs text-muted">
            <p className="flex items-center gap-1.5 font-medium text-ink"><SettingsIcon className="size-3.5" /> Security administration</p>
            <p className="mt-0.5">Roles, admin users, sessions and audit logs are managed under Administration. Sensitive changes are audited.</p>
          </div>
        </CardContent>
      </Card>
    </form>
  );
}

function Integration({ label, note, configured }: { label: string; note: string; configured: boolean }) {
  return (
    <div className="flex items-center justify-between gap-3 rounded-lg border border-line px-3 py-2">
      <div><p className="text-sm font-medium text-ink">{label}</p><p className="text-[11px] text-muted">{note}</p></div>
      {configured ? <Badge variant="success"><CheckCircle2 className="size-3" /> Configured</Badge> : <Badge variant="warning">Configuration required</Badge>}
    </div>
  );
}
