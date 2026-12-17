"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { Plus, RefreshCw, Tag } from "lucide-react";
import { toast } from "sonner";
import { apiFetch } from "@/lib/api/client";
import { formatCurrency, formatDate } from "@/lib/format";
import { Badge, StatusBadge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { FormField, Input, Select, Textarea } from "@/components/ui/form";
import { Card } from "@/components/ui/card";
import { Table, TableWrapper, TBody, TD, TH, THead, TR } from "@/components/ui/table";
import { EmptyState, ErrorState, TableSkeleton } from "@/components/ui/feedback";
import { CursorPagination } from "@/components/ui/tabs";
import { Sheet, Dialog } from "@/components/ui/overlay";
import { EntityMultiSelect, type EntityOption } from "@/features/admin/entity-multi-select";

type Coupon = {
  id: string; code: string; description: string; discountType: "percentage" | "fixed";
  percentOffBps: number; amountOffMinor: number; minimumOrderMinor: number; maximumDiscountMinor: number;
  usageLimit: number; perCustomerLimit: number; usageCount: number; status: string;
  productIds: string[]; categoryIds: string[]; startsAt: string | null; endsAt: string | null; createdAt: string | null;
};

type ProductOptionRow = { id: string; name: string; sku?: string | null };
type CategoryOptionRow = { id: string; name: string; fullPath?: string; slug?: string };

type CouponForm = {
  code: string; description: string; discountType: "percentage" | "fixed";
  percent: string; amount: string; minimumOrder: string; maximumDiscount: string;
  usageLimit: string; perCustomerLimit: string;
  productIds: string[]; categoryIds: string[];
  startsAt: string; endsAt: string; status: string;
};

const emptyForm: CouponForm = {
  code: "", description: "", discountType: "percentage", percent: "10", amount: "",
  minimumOrder: "", maximumDiscount: "", usageLimit: "", perCustomerLimit: "",
  productIds: [], categoryIds: [], startsAt: "", endsAt: "", status: "active",
};

type ApiFieldErrorKey = keyof CouponForm | "discountType" | "percentOffBps" | "amountOffMinor" | "minimumOrderMinor" | "maximumDiscountMinor" | "code";
type ApiFieldErrors = Partial<Record<ApiFieldErrorKey, string[]>>;

function toLocalInput(value: string | null): string {
  if (!value) return "";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "";
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}
function fromLocalInput(value: string): string | null {
  if (!value) return null;
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return null;
  return d.toISOString();
}
function rupeesToMinor(value: string): number {
  const n = Number(value);
  if (!Number.isFinite(n) || n < 0) return 0;
  return Math.round(n * 100);
}
function minorToRupees(value: number): string {
  return value > 0 ? String(value / 100) : "";
}

function fieldErrorsFrom(cause: unknown): ApiFieldErrors {
  if (!(cause instanceof Error)) return {};
  const details = (cause as Error & { details?: unknown }).details;
  if (!details || typeof details !== "object") return {};
  const flattened = details as { fieldErrors?: Record<string, string[] | string | undefined> };
  const result: ApiFieldErrors = {};
  for (const [key, value] of Object.entries(flattened.fieldErrors ?? {})) {
    if (!value) continue;
    result[key as ApiFieldErrorKey] = Array.isArray(value) ? value : [value];
  }
  return result;
}

function FieldError({ errors, field }: { errors: ApiFieldErrors; field: ApiFieldErrorKey }) {
  const messages = errors[field];
  return messages?.length ? <p className="text-xs text-danger">{messages.join(" ")}</p> : null;
}

export function CouponsClient({ canManage }: { canManage: boolean }) {
  const [items, setItems] = useState<Coupon[]>([]);
  const [nextCursor, setNextCursor] = useState<string | undefined>();
  const [history, setHistory] = useState<(string | undefined)[]>([undefined]);
  const [pageIndex, setPageIndex] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [reloadKey, setReloadKey] = useState(0);
  const [statusFilter, setStatusFilter] = useState("");
  const [sheetOpen, setSheetOpen] = useState(false);
  const [editing, setEditing] = useState<Coupon | null>(null);
  const [archiving, setArchiving] = useState<Coupon | null>(null);
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState("");
  const [fieldErrors, setFieldErrors] = useState<ApiFieldErrors>({});
  const [form, setForm] = useState<CouponForm>(emptyForm);
  const [productOptions, setProductOptions] = useState<EntityOption[]>([]);
  const [categoryOptions, setCategoryOptions] = useState<EntityOption[]>([]);
  const [optionsError, setOptionsError] = useState("");

  const load = useCallback(async (cursor?: string) => {
    setLoading(true); setError("");
    try {
      const params = new URLSearchParams({ limit: "25" });
      if (cursor) params.set("cursor", cursor);
      if (statusFilter) params.set("status", statusFilter);
      const result = await apiFetch<{ items: Coupon[]; nextCursor: string | null }>(`/api/v1/admin/coupons?${params}`);
      setItems(result.items); setNextCursor(result.nextCursor ?? undefined);
    } catch (e) { setError(e instanceof Error ? e.message : "Could not load coupons"); }
    finally { setLoading(false); }
  }, [statusFilter]);

  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { void load(undefined); }, [load, reloadKey]);

  const loadOptions = useCallback(async () => {
    setOptionsError("");
    try {
      const [products, categories] = await Promise.all([
        apiFetch<{ items: ProductOptionRow[] }>("/api/v1/admin/products?limit=100"),
        apiFetch<{ items: CategoryOptionRow[] }>("/api/v1/admin/categories?limit=100"),
      ]);
      setProductOptions(products.items.map((product) => ({ id: product.id, label: product.name, sublabel: product.sku && product.sku !== "—" ? product.sku : undefined })));
      setCategoryOptions(categories.items.map((category) => ({ id: category.id, label: category.fullPath || category.name, sublabel: category.fullPath && category.fullPath !== category.name ? category.name : undefined })));
    } catch { setOptionsError("Could not load products or categories. Search lists may be incomplete."); }
  }, []);

  const openCreate = () => { setEditing(null); setForm(emptyForm); setFormError(""); setFieldErrors({}); setSheetOpen(true); void loadOptions(); };
  const openEdit = (c: Coupon) => {
    setEditing(c);
    void loadOptions();
    setForm({
      code: c.code,
      description: c.description ?? "",
      discountType: c.discountType,
      percent: c.discountType === "percentage" ? String(c.percentOffBps / 100) : "10",
      amount: c.discountType === "fixed" ? minorToRupees(c.amountOffMinor) : "",
      minimumOrder: minorToRupees(c.minimumOrderMinor),
      maximumDiscount: minorToRupees(c.maximumDiscountMinor),
      usageLimit: c.usageLimit ? String(c.usageLimit) : "",
      perCustomerLimit: c.perCustomerLimit ? String(c.perCustomerLimit) : "",
      productIds: c.productIds ?? [],
      categoryIds: c.categoryIds ?? [],
      startsAt: toLocalInput(c.startsAt),
      endsAt: toLocalInput(c.endsAt),
      status: c.status === "archived" ? "inactive" : c.status,
    });
    setFormError(""); setFieldErrors({}); setSheetOpen(true);
  };

  const save = async (event: FormEvent) => {
    event.preventDefault();
    if (!form.code.trim()) { setFormError("Coupon code is required."); return; }
    const percentOffBps = Math.round(Number(form.percent) * 100);
    const amountOffMinor = rupeesToMinor(form.amount);
    if (form.discountType === "percentage" && (!Number.isFinite(percentOffBps) || percentOffBps < 1 || percentOffBps > 10000)) { setFormError("Percentage must be between 0.01 and 100."); return; }
    if (form.discountType === "fixed" && amountOffMinor < 1) { setFormError("Fixed discount amount must be greater than zero."); return; }
    setBusy(true); setFormError(""); setFieldErrors({});
    try {
      const payload = {
        code: form.code.trim().toUpperCase(),
        description: form.description.trim(),
        discountType: form.discountType,
        percentOffBps: form.discountType === "percentage" ? percentOffBps : 0,
        amountOffMinor: form.discountType === "fixed" ? amountOffMinor : 0,
        minimumOrderMinor: rupeesToMinor(form.minimumOrder),
        maximumDiscountMinor: rupeesToMinor(form.maximumDiscount),
        usageLimit: form.usageLimit ? Math.max(0, Math.floor(Number(form.usageLimit))) : 0,
        perCustomerLimit: form.perCustomerLimit ? Math.max(0, Math.floor(Number(form.perCustomerLimit))) : 0,
        productIds: form.productIds,
        categoryIds: form.categoryIds,
        startsAt: fromLocalInput(form.startsAt),
        endsAt: fromLocalInput(form.endsAt),
        status: form.status,
      };
      if (editing) await apiFetch(`/api/v1/admin/coupons/${editing.id}`, { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify(payload) });
      else await apiFetch("/api/v1/admin/coupons", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(payload) });
      toast.success(editing ? "Coupon updated" : "Coupon created");
      setSheetOpen(false); setReloadKey((k) => k + 1);
    } catch (e) {
      const errors = fieldErrorsFrom(e);
      setFieldErrors(errors);
      setFormError(Object.values(errors).flat().join(" ") || (e instanceof Error ? e.message : "Could not save coupon"));
    } finally { setBusy(false); }
  };

  const archive = async () => {
    if (!archiving) return;
    setBusy(true);
    try { await apiFetch(`/api/v1/admin/coupons/${archiving.id}/archive`, { method: "POST" }); toast.success("Coupon archived"); setArchiving(null); setReloadKey((k) => k + 1); }
    catch (e) { toast.error(e instanceof Error ? e.message : "Failed"); }
    finally { setBusy(false); }
  };

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Select value={statusFilter} onChange={(e) => { setStatusFilter(e.target.value); setHistory([undefined]); setPageIndex(0); }} className="h-8 w-auto text-xs">
            <option value="">All statuses</option>
            {["active", "inactive", "archived"].map((s) => <option key={s} value={s}>{s}</option>)}
          </Select>
          <Button variant="ghost" size="icon-sm" onClick={() => setReloadKey((k) => k + 1)} disabled={loading}><RefreshCw className={loading ? "animate-spin" : undefined} /></Button>
        </div>
        {canManage && <Button size="sm" onClick={openCreate}><Plus /> New coupon</Button>}
      </div>

      <Card>
        {loading ? <TableSkeleton rows={5} columns={7} /> : error ? <ErrorState description={error} onRetry={() => setReloadKey((k) => k + 1)} /> : items.length === 0 ? (
          <EmptyState icon={<Tag className="size-5" />} title="No coupons yet" description="Create discount coupons for your customers." action={canManage ? <Button size="sm" onClick={openCreate}><Plus /> New coupon</Button> : undefined} />
        ) : (
          <>
            <TableWrapper>
              <Table className="min-w-[860px]">
                <THead><TR><TH>Code</TH><TH>Discount</TH><TH>Min order</TH><TH>Usage</TH><TH>Valid</TH><TH>Status</TH>{canManage && <TH className="w-28">Actions</TH>}</TR></THead>
                <TBody>
                  {items.map((coupon) => (
                    <TR key={coupon.id}>
                      <TD><span className="font-mono font-semibold text-ink">{coupon.code}</span>{coupon.description && <p className="text-xs text-muted">{coupon.description}</p>}</TD>
                      <TD>
                        <Badge variant={coupon.discountType === "percentage" ? "brand" : "success"}>
                          {coupon.discountType === "percentage" ? `${coupon.percentOffBps / 100}%` : formatCurrency(coupon.amountOffMinor, "INR")} off
                        </Badge>
                        {coupon.maximumDiscountMinor > 0 && <p className="mt-1 text-[11px] text-muted">Max {formatCurrency(coupon.maximumDiscountMinor, "INR")}</p>}
                      </TD>
                      <TD className="text-xs text-muted">{coupon.minimumOrderMinor ? formatCurrency(coupon.minimumOrderMinor, "INR") : "No minimum"}</TD>
                      <TD className="tabular-nums text-sm">{coupon.usageCount}{coupon.usageLimit > 0 ? ` / ${coupon.usageLimit}` : " / unlimited"}{coupon.perCustomerLimit > 0 && <p className="text-[11px] text-muted">{coupon.perCustomerLimit}/customer</p>}</TD>
                      <TD className="text-xs text-muted whitespace-nowrap">{coupon.startsAt ? formatDate(coupon.startsAt) : "Now"}{coupon.endsAt ? ` - ${formatDate(coupon.endsAt)}` : " - no expiry"}</TD>
                      <TD><StatusBadge status={coupon.status} /></TD>
                      {canManage && <TD><div className="flex gap-1.5"><Button size="sm" variant="secondary" onClick={() => openEdit(coupon)}>Edit</Button>{coupon.status !== "archived" && <Button size="sm" variant="danger-ghost" onClick={() => setArchiving(coupon)}>Archive</Button>}</div></TD>}
                    </TR>
                  ))}
                </TBody>
              </Table>
            </TableWrapper>
            <CursorPagination hasNext={Boolean(nextCursor)} disabled={loading} summary={`Page ${pageIndex + 1} - ${items.length} coupons`}
              onPrevious={() => { const next = pageIndex - 1; setPageIndex(next); void load(history[next]); }}
              onNext={() => { const c = nextCursor; setHistory((h) => [...h.slice(0, pageIndex + 1), c]); setPageIndex((p) => p + 1); void load(c); }} />
          </>
        )}
      </Card>

      <Sheet open={sheetOpen} onClose={() => setSheetOpen(false)} title={editing ? "Edit coupon" : "New coupon"} width="md"
        footer={<><Button variant="secondary" size="sm" onClick={() => setSheetOpen(false)}>Cancel</Button><Button size="sm" onClick={(event) => void save(event)} disabled={busy}>{busy ? "Saving..." : editing ? "Save changes" : "Create coupon"}</Button></>}>
        <form onSubmit={save} className="space-y-4">
          {formError && <div role="alert" className="rounded-lg border border-danger/20 bg-danger-soft px-3 py-2 text-xs text-danger">{formError}</div>}
          <FormField label="Coupon code" required hint="Uppercase letters, numbers, dash or underscore." error={fieldErrors.code?.[0]}><Input value={form.code} onChange={(e) => setForm((f) => ({ ...f, code: e.target.value.toUpperCase().replace(/[^A-Z0-9_-]/g, "") }))} placeholder="WELCOME10" /></FormField>
          <FormField label="Description" error={fieldErrors.description?.[0]}><Textarea rows={2} value={form.description} onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))} placeholder="Customer-facing/internal note" /></FormField>
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField label="Discount type" error={fieldErrors.discountType?.[0]}><Select value={form.discountType} onChange={(e) => setForm((f) => ({ ...f, discountType: e.target.value as "percentage" | "fixed" }))}><option value="percentage">Percentage (%)</option><option value="fixed">Fixed amount (INR)</option></Select></FormField>
            {form.discountType === "percentage" ? (
              <FormField label="Discount percent" required hint="Example: 10 for 10% off."><Input type="number" min={0.01} max={100} step="0.01" value={form.percent} onChange={(e) => setForm((f) => ({ ...f, percent: e.target.value }))} /><FieldError errors={fieldErrors} field="percent" /><FieldError errors={fieldErrors} field="percentOffBps" /></FormField>
            ) : (
              <FormField label="Discount amount (INR)" required hint="Example: 200 for Rs 200 off."><Input type="number" min={0.01} step="0.01" value={form.amount} onChange={(e) => setForm((f) => ({ ...f, amount: e.target.value }))} /><FieldError errors={fieldErrors} field="amount" /><FieldError errors={fieldErrors} field="amountOffMinor" /></FormField>
            )}
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField label="Minimum order (INR)"><Input type="number" min={0} step="0.01" value={form.minimumOrder} onChange={(e) => setForm((f) => ({ ...f, minimumOrder: e.target.value }))} placeholder="0" /><FieldError errors={fieldErrors} field="minimumOrder" /><FieldError errors={fieldErrors} field="minimumOrderMinor" /></FormField>
            <FormField label="Maximum discount (INR)" hint="0 = no cap. Useful for % coupons."><Input type="number" min={0} step="0.01" value={form.maximumDiscount} onChange={(e) => setForm((f) => ({ ...f, maximumDiscount: e.target.value }))} placeholder="0" /><FieldError errors={fieldErrors} field="maximumDiscount" /><FieldError errors={fieldErrors} field="maximumDiscountMinor" /></FormField>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField label="Total usage limit" hint="0 = unlimited."><Input type="number" min={0} step="1" value={form.usageLimit} onChange={(e) => setForm((f) => ({ ...f, usageLimit: e.target.value }))} /><FieldError errors={fieldErrors} field="usageLimit" /></FormField>
            <FormField label="Per-customer limit" hint="0 = unlimited. Checked when customer email is known."><Input type="number" min={0} step="1" value={form.perCustomerLimit} onChange={(e) => setForm((f) => ({ ...f, perCustomerLimit: e.target.value }))} /><FieldError errors={fieldErrors} field="perCustomerLimit" /></FormField>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField label="Starts at"><Input type="datetime-local" value={form.startsAt} onChange={(e) => setForm((f) => ({ ...f, startsAt: e.target.value }))} /><FieldError errors={fieldErrors} field="startsAt" /></FormField>
            <FormField label="Ends at"><Input type="datetime-local" value={form.endsAt} onChange={(e) => setForm((f) => ({ ...f, endsAt: e.target.value }))} /><FieldError errors={fieldErrors} field="endsAt" /></FormField>
          </div>
          <FormField label="Eligible products" hint="Search and select products. Leave empty for all products.">
            {optionsError && <p className="text-xs text-danger">{optionsError}</p>}
            <EntityMultiSelect options={productOptions} value={form.productIds} onChange={(ids) => setForm((f) => ({ ...f, productIds: ids }))} placeholder="Search products…" emptyLabel={productOptions.length === 0 ? "No products available" : "No matching products"} />
            <FieldError errors={fieldErrors} field="productIds" />
          </FormField>
          <FormField label="Eligible categories" hint="Search and select categories. Leave empty for all categories.">
            <EntityMultiSelect options={categoryOptions} value={form.categoryIds} onChange={(ids) => setForm((f) => ({ ...f, categoryIds: ids }))} placeholder="Search categories…" emptyLabel={categoryOptions.length === 0 ? "No categories available" : "No matching categories"} />
            <FieldError errors={fieldErrors} field="categoryIds" />
          </FormField>
          <FormField label="Status"><Select value={form.status} onChange={(e) => setForm((f) => ({ ...f, status: e.target.value }))}><option value="active">Active</option><option value="inactive">Inactive</option></Select><FieldError errors={fieldErrors} field="status" /></FormField>
        </form>
      </Sheet>

      <Dialog open={Boolean(archiving)} onClose={() => setArchiving(null)} title="Archive coupon?" description="Archived coupons can no longer be used at checkout." size="sm"
        footer={<><Button variant="secondary" size="sm" onClick={() => setArchiving(null)}>Cancel</Button><Button variant="danger" size="sm" disabled={busy} onClick={() => void archive()}>{busy ? "Archiving..." : "Archive"}</Button></>}>
        <p className="text-sm font-mono font-semibold text-ink">{archiving?.code}</p>
      </Dialog>
    </>
  );
}
