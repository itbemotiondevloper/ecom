"use client";

/* eslint-disable react-hooks/set-state-in-effect */

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { ImageIcon, Pencil, Plus, RefreshCw, Search, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { apiFetch, ApiError } from "@/lib/api/client";
import { formatDate } from "@/lib/format";

import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { FormField, Input, Select, Switch, Textarea } from "@/components/ui/form";
import { Table, TableWrapper, TBody, TD, TH, THead, TR } from "@/components/ui/table";
import { Dialog, Sheet } from "@/components/ui/overlay";
import { EmptyState, ErrorState, TableSkeleton } from "@/components/ui/feedback";
import { StatusBadge } from "@/components/ui/badge";
import { EntityMultiSelect, type EntityOption } from "@/features/admin/entity-multi-select";
import { MediaPicker, type MediaAsset } from "@/features/admin/media-picker";

type Seo = { title: string; description: string; canonicalUrl: string; ogImageUrl: string; noIndex: boolean };
type MediaRef = { assetId: string; role: "image" | "video"; altText: string; url?: string | null };
type ProductRow = { id: string; name: string; slug: string; publicationStatus: string };
type Row = {
  id: string; name: string; slug: string; description: string; status: string; featured: boolean;
  displayOrder: number; productIds: string[]; banner?: MediaRef | null; bannerUrl?: string | null;
  seo?: Partial<Seo>; createdAt?: string | null; updatedAt?: string | null;
};

type FormState = {
  name: string; slug: string; description: string; status: string; featured: boolean;
  displayOrder: number; productIds: string[]; slugTouched: boolean; banner: MediaRef | null; seo: Seo;
};

const emptySeo: Seo = { title: "", description: "", canonicalUrl: "", ogImageUrl: "", noIndex: false };

function createForm(): FormState {
  return {
    name: "", slug: "", description: "", status: "active", featured: false,
    displayOrder: 0, productIds: [], slugTouched: false, banner: null, seo: { ...emptySeo },
  };
}

function seoFrom(value: unknown): Seo {
  const source = value && typeof value === "object" ? value as Record<string, unknown> : {};
  const text = (field: keyof Seo) => typeof source[field] === "string" ? source[field] as string : "";
  return {
    title: text("title"), description: text("description"),
    canonicalUrl: text("canonicalUrl"), ogImageUrl: text("ogImageUrl"),
    noIndex: source.noIndex === true,
  };
}

function seoPayload(seo: Seo) {
  return {
    ...(seo.title.trim() ? { title: seo.title.trim() } : {}),
    ...(seo.description.trim() ? { description: seo.description.trim() } : {}),
    ...(seo.canonicalUrl.trim() ? { canonicalUrl: seo.canonicalUrl.trim() } : {}),
    ...(seo.ogImageUrl.trim() ? { ogImageUrl: seo.ogImageUrl.trim() } : {}),
    noIndex: seo.noIndex,
  };
}

function mediaFrom(value: unknown, fallbackUrl?: string | null): MediaRef | null {
  if (!value || typeof value !== "object") return null;
  const ref = value as Record<string, unknown>;
  const assetId = typeof ref.assetId === "string" ? ref.assetId : "";
  if (!assetId) return null;
  const url = typeof ref.url === "string" ? ref.url : fallbackUrl ?? null;
  return {
    assetId,
    role: ref.role === "video" ? "video" : "image",
    altText: typeof ref.altText === "string" ? ref.altText : "",
    url,
  };
}

function cleanMedia(ref: MediaRef | null) {
  return ref ? { assetId: ref.assetId, role: ref.role, altText: ref.altText } : null;
}

function errorDetails(cause: unknown, fallback: string): { message: string; fields: Record<string, string[]> } {
  if (cause instanceof ApiError) return { message: cause.message, fields: cause.fieldErrors };
  return { message: cause instanceof Error ? cause.message : fallback, fields: {} };
}

function slugify(value: string) {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
}

export function CatalogCollectionsClient({ canManage }: { canManage: boolean }) {
  const [rows, setRows] = useState<Row[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [reloadKey, setReloadKey] = useState(0);
  const [search, setSearch] = useState("");

  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<Row | null>(null);
  const [form, setForm] = useState<FormState>(createForm);
  const [formError, setFormError] = useState("");
  const [fieldErrors, setFieldErrors] = useState<Record<string, string[]>>({});
  const [busy, setBusy] = useState(false);
  const [archiving, setArchiving] = useState<Row | null>(null);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [productOptions, setProductOptions] = useState<EntityOption[]>([]);
  const [productsLoading, setProductsLoading] = useState(false);
  const [productsError, setProductsError] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const result = await apiFetch<{ items: Row[] }>("/api/v1/admin/collections?limit=100");
      setRows(result.items);
    } catch (cause) {
      setError(errorDetails(cause, "Could not load collections.").message);
    } finally {
      setLoading(false);
    }
  }, []);

  const loadProducts = useCallback(async () => {
    setProductsLoading(true);
    setProductsError("");
    try {
      const result = await apiFetch<{ items: ProductRow[] }>("/api/v1/admin/products?limit=100");
      setProductOptions(result.items.map((product) => ({
        id: product.id,
        label: product.name,
        sublabel: `/${product.slug}${product.publicationStatus === "archived" ? " · archived" : ""}`,
      })));
    } catch (cause) {
      setProductsError(errorDetails(cause, "Could not load products.").message);
    } finally {
      setProductsLoading(false);
    }
  }, []);

  useEffect(() => { void load(); }, [load, reloadKey]);
  useEffect(() => { if (open) void loadProducts(); }, [open, loadProducts]);

  const visible = rows.filter((row) => {
    const term = search.trim().toLowerCase();
    return !term || `${row.name} ${row.slug}`.toLowerCase().includes(term);
  });

  function openCreate() {
    setEditing(null);
    setForm(createForm());
    setFormError(""); setFieldErrors({}); setOpen(true);
  }

  function openEdit(row: Row) {
    setEditing(row);
    setForm({
      name: row.name, slug: row.slug, description: row.description, status: row.status,
      featured: row.featured, displayOrder: row.displayOrder, productIds: [...row.productIds],
      slugTouched: true, banner: mediaFrom(row.banner, row.bannerUrl), seo: seoFrom(row.seo),
    });
    setFormError(""); setFieldErrors({}); setOpen(true);
  }

  function changeName(value: string) {
    setForm((current) => ({ ...current, name: value, slug: current.slugTouched ? current.slug : slugify(value) }));
  }

  async function save(event: FormEvent) {
    event.preventDefault();
    if (!form.name.trim() || !form.slug.trim()) {
      setFormError("Name and slug are required.");
      setFieldErrors({});
      return;
    }
    setBusy(true);
    setFormError("");
    setFieldErrors({});
    const payload = {
      name: form.name.trim(),
      slug: form.slug.trim(),
      description: form.description.trim(),
      status: form.status,
      featured: form.featured,
      displayOrder: form.displayOrder,
      productIds: form.productIds,
      banner: cleanMedia(form.banner),
      seo: seoPayload(form.seo),
    };
    try {
      await apiFetch(`/api/v1/admin/collections${editing ? `/${editing.id}` : ""}`, {
        method: editing ? "PATCH" : "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(payload),
      });
      toast.success(editing ? "Collection updated" : "Collection created");
      setOpen(false);
      setReloadKey((value) => value + 1);
    } catch (cause) {
      const details = errorDetails(cause, "Could not save collection.");
      setFormError(details.message);
      setFieldErrors(details.fields);
    } finally {
      setBusy(false);
    }
  }

  async function archive() {
    if (!archiving) return;
    setBusy(true);
    try {
      await apiFetch(`/api/v1/admin/collections/${archiving.id}`, { method: "DELETE" });
      toast.success("Collection archived");
      setArchiving(null);
      setReloadKey((value) => value + 1);
    } catch (cause) {
      toast.error(errorDetails(cause, "Could not archive collection.").message);
    } finally {
      setBusy(false);
    }
  }

  const fieldError = (field: string) => fieldErrors[field]?.[0];

  return (
    <>
      <Card>
        <div className="flex flex-col gap-2 border-b border-line p-3 sm:flex-row sm:items-center">
          <div className="relative flex-1 sm:max-w-xs">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted" />
            <Input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search collections…" className="h-8 pl-8 text-xs" />
          </div>
          <div className="flex flex-1 items-center justify-end gap-2">
            <span className="text-[11px] text-muted">{visible.length} shown</span>
            <Button variant="ghost" size="icon-sm" onClick={() => setReloadKey((value) => value + 1)} disabled={loading}><RefreshCw className={loading ? "animate-spin" : undefined} /></Button>
            {canManage && <Button size="sm" onClick={openCreate}><Plus /> New collection</Button>}
          </div>
        </div>
        {loading && rows.length === 0
          ? <TableSkeleton rows={5} columns={5} />
          : error
            ? <ErrorState description={error} onRetry={() => setReloadKey((value) => value + 1)} />
            : visible.length === 0
              ? (
                <EmptyState
                  title={rows.length === 0 ? "No collections yet" : "No collections found"}
                  description={rows.length === 0 ? "Create a collection to group products for merchandising." : "Try a different search."}
                  action={canManage && rows.length === 0 ? <Button size="sm" onClick={openCreate}><Plus /> New collection</Button> : undefined}
                />
              )
              : (
                <TableWrapper>
                  <Table className="min-w-[700px]">
                    <THead>
                      <TR>
                        <TH>Name</TH><TH>Slug</TH><TH>Products</TH><TH>Status</TH><TH>Updated</TH>
                        {canManage && <TH className="text-right">Actions</TH>}
                      </TR>
                    </THead>
                    <TBody>
                      {visible.map((row) => (
                        <TR key={row.id}>
                          <TD>
                            <div className="font-medium text-ink">{row.name}</div>
                            {row.description && <div className="max-w-sm truncate text-[11px] text-muted">{row.description}</div>}
                          </TD>
                          <TD className="font-mono text-xs text-muted">/{row.slug}</TD>
                          <TD className="text-xs text-muted">{row.productIds.length}</TD>
                          <TD><StatusBadge status={row.status} /></TD>
                          <TD className="text-xs text-muted">{formatDate(row.updatedAt ?? row.createdAt ?? undefined)}</TD>
                          {canManage && (
                            <TD className="text-right">
                              <div className="flex justify-end gap-0.5">
                                <Button variant="ghost" size="icon-sm" aria-label={`Edit ${row.name}`} onClick={() => openEdit(row)} disabled={row.status === "archived"}><Pencil className="size-3.5" /></Button>
                                <Button variant="ghost" size="icon-sm" aria-label={`Archive ${row.name}`} onClick={() => setArchiving(row)} disabled={row.status === "archived"}><Trash2 className="size-3.5" /></Button>
                              </div>
                            </TD>
                          )}
                        </TR>
                      ))}
                    </TBody>
                  </Table>
                </TableWrapper>
              )}
      </Card>

      <Sheet
        open={open}
        onClose={() => setOpen(false)}
        title={editing ? "Edit collection" : "New collection"}
        width="md"
        footer={
          <>
            <Button variant="secondary" size="sm" onClick={() => setOpen(false)} disabled={busy}>Cancel</Button>
            <Button type="submit" form="collection-form" size="sm" disabled={busy || !form.name.trim() || !form.slug.trim()}>
              {busy ? "Saving…" : editing ? "Save changes" : "Create collection"}
            </Button>
          </>
        }
      >
        <form id="collection-form" onSubmit={(event) => void save(event)} className="space-y-4">
          {formError && <div role="alert" className="rounded-lg border border-danger/20 bg-danger-soft px-3 py-2 text-xs text-danger">{formError}</div>}

          <FormField label="Name" required error={fieldError("name")}>
            <Input value={form.name} onChange={(event) => changeName(event.target.value)} aria-invalid={Boolean(fieldError("name"))} />
          </FormField>
          <FormField label="Slug" required error={fieldError("slug")}>
            <Input value={form.slug} onChange={(event) => setForm((current) => ({ ...current, slugTouched: true, slug: slugify(event.target.value) }))} aria-invalid={Boolean(fieldError("slug"))} />
          </FormField>
          <FormField label="Description" error={fieldError("description")}>
            <Textarea rows={3} value={form.description} onChange={(event) => setForm((current) => ({ ...current, description: event.target.value }))} aria-invalid={Boolean(fieldError("description"))} />
          </FormField>

          <FormField
            label="Banner image"
            hint="Choose one image from the media library."
          >
            <div className="flex items-center gap-3 rounded-lg border border-line bg-surface p-2">
              {form.banner?.url
                ? <img src={form.banner.url} alt={form.banner.altText || ""} className="size-16 shrink-0 rounded-md border border-line object-cover" />
                : <div className="grid size-16 shrink-0 place-items-center rounded-md border border-line bg-surface-2 text-muted"><ImageIcon className="size-5" /></div>}
              <div className="min-w-0 flex-1">
                <p className="truncate text-xs font-medium text-ink">{form.banner ? form.banner.altText || "Selected asset" : "No banner selected"}</p>
                {form.banner && <p className="truncate font-mono text-[10px] text-muted">{form.banner.assetId}</p>}
              </div>
              <Button type="button" variant="secondary" size="sm" onClick={() => setPickerOpen(true)}>Choose</Button>
              {form.banner && (
                <Button type="button" variant="ghost" size="icon-sm" aria-label="Remove banner" onClick={() => setForm((current) => ({ ...current, banner: null }))}>
                  <Trash2 className="size-3.5" />
                </Button>
              )}
            </div>
          </FormField>

          <FormField
            label="Products"
            hint={productsError || "Search and select products to include in this collection. Archived products cannot be saved."}
            error={fieldError("productIds")}
          >
            <EntityMultiSelect
              options={productOptions}
              value={form.productIds}
              onChange={(ids) => setForm((current) => ({ ...current, productIds: ids }))}
              disabled={productsLoading}
              placeholder={productsLoading ? "Loading products…" : "Search products…"}
              emptyLabel={productsLoading ? "Loading products…" : "No products found"}
            />
          </FormField>

          <div className="grid gap-4 sm:grid-cols-2">
            <FormField label="Display order" hint="Lower numbers appear first." error={fieldError("displayOrder")}>
              <Input type="number" min={0} max={1_000_000} value={form.displayOrder} onChange={(event) => setForm((current) => ({ ...current, displayOrder: Number(event.target.value) || 0 }))} aria-invalid={Boolean(fieldError("displayOrder"))} />
            </FormField>
            <FormField label="Status" error={fieldError("status")}>
              <Select value={form.status} onChange={(event) => setForm((current) => ({ ...current, status: event.target.value }))} aria-invalid={Boolean(fieldError("status"))}>
                <option value="active">Active</option>
                <option value="inactive">Inactive</option>
              </Select>
            </FormField>
          </div>

          <div className="rounded-lg border border-line px-3 py-2">
            <Switch checked={form.featured} onChange={(checked) => setForm((current) => ({ ...current, featured: checked }))} label="Featured collection" />
          </div>

          <details className="rounded-lg border border-line">
            <summary className="cursor-pointer px-3 py-2 text-xs font-semibold text-ink-soft">Search engine settings</summary>
            <div className="space-y-3 border-t border-line px-3 py-3">
              <FormField label="SEO title" hint="Maximum 70 characters." error={fieldError("seo.title")}>
                <Input value={form.seo.title} maxLength={70} onChange={(event) => setForm((current) => ({ ...current, seo: { ...current.seo, title: event.target.value } }))} aria-invalid={Boolean(fieldError("seo.title"))} />
              </FormField>
              <FormField label="SEO description" hint="Maximum 180 characters." error={fieldError("seo.description")}>
                <Textarea rows={2} value={form.seo.description} maxLength={180} onChange={(event) => setForm((current) => ({ ...current, seo: { ...current.seo, description: event.target.value } }))} aria-invalid={Boolean(fieldError("seo.description"))} />
              </FormField>
              <FormField label="Canonical URL" error={fieldError("seo.canonicalUrl")}>
                <Input type="url" value={form.seo.canonicalUrl} placeholder="https://example.com/collection" onChange={(event) => setForm((current) => ({ ...current, seo: { ...current.seo, canonicalUrl: event.target.value } }))} aria-invalid={Boolean(fieldError("seo.canonicalUrl"))} />
              </FormField>
              <FormField label="Social image URL" error={fieldError("seo.ogImageUrl")}>
                <Input type="url" value={form.seo.ogImageUrl} placeholder="https://example.com/image.jpg" onChange={(event) => setForm((current) => ({ ...current, seo: { ...current.seo, ogImageUrl: event.target.value } }))} aria-invalid={Boolean(fieldError("seo.ogImageUrl"))} />
              </FormField>
              <div className="rounded-lg border border-line px-3 py-2">
                <Switch checked={form.seo.noIndex} onChange={(checked) => setForm((current) => ({ ...current, seo: { ...current.seo, noIndex: checked } }))} label="No index — ask search engines not to index this page" />
              </div>
            </div>
          </details>
        </form>
      </Sheet>

      <MediaPicker
        open={pickerOpen}
        onClose={() => setPickerOpen(false)}
        onConfirm={(assets: MediaAsset[]) => {
          const asset = assets[0];
          if (asset) {
            setForm((current) => ({
              ...current,
              banner: {
                assetId: asset.id,
                role: asset.resourceType === "video" ? "video" : "image",
                altText: asset.altText || asset.originalFilename,
                url: asset.secureUrl,
              },
            }));
          }
          setPickerOpen(false);
        }}
        selectedIds={form.banner ? [form.banner.assetId] : []}
        multiple={false}
        kind="image"
      />

      <Dialog
        open={Boolean(archiving)}
        onClose={() => setArchiving(null)}
        title="Archive collection?"
        description="The collection will be hidden and its slug can be reused later. Products using it must be updated first."
        size="sm"
        footer={
          <>
            <Button variant="secondary" size="sm" onClick={() => setArchiving(null)} disabled={busy}>Cancel</Button>
            <Button variant="danger" size="sm" disabled={busy} onClick={() => void archive()}>{busy ? "Archiving…" : "Archive"}</Button>
          </>
        }
      >
        <p className="text-sm font-medium text-ink">{archiving?.name}</p>
      </Dialog>
    </>
  );
}
