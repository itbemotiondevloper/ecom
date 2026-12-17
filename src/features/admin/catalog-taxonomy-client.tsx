"use client";

/* eslint-disable react-hooks/set-state-in-effect */

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { ChevronDown, ChevronRight, ImageIcon, Pencil, Plus, RefreshCw, Search, Tags, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { apiFetch, ApiError } from "@/lib/api/client";

import { Badge, StatusBadge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { FormField, Input, Select, Switch, Textarea } from "@/components/ui/form";
import { Card } from "@/components/ui/card";
import { Table, TableWrapper, TBody, TD, TH, THead, TR } from "@/components/ui/table";
import { Dialog, Sheet } from "@/components/ui/overlay";
import { EmptyState, ErrorState, TableSkeleton } from "@/components/ui/feedback";
import { CursorPagination } from "@/components/ui/tabs";
import { MediaPicker, type MediaAsset } from "@/features/admin/media-picker";
import { cn } from "@/lib/utils";

type Kind = "categories" | "brands";
type Seo = { title: string; description: string; canonicalUrl: string; ogImageUrl: string; noIndex: boolean };
type MediaRef = { assetId: string; role: "image" | "video"; altText: string; url?: string | null };

type CategoryRow = {
  id: string; name: string; slug: string; fullPath: string; description: string; status: string;
  parentId: string | null; ancestorIds: string[]; displayOrder: number;
  depth: number; parentName: string | null; childCount: number; createdAt?: string;
  image?: MediaRef | null; seo?: Partial<Seo>;
};
type BrandRow = {
  id: string; name: string; slug: string; description: string; status: string; featured: boolean;
  createdAt?: string; logo?: MediaRef | null; seo?: Partial<Seo>;
};
type Row = CategoryRow | BrandRow;

type FormState = {
  name: string; slug: string; description: string; status: string; featured: boolean;
  slugTouched: boolean; parentId: string; displayOrder: number; media: MediaRef | null; seo: Seo;
};

const isCategoryRow = (row: Row): row is CategoryRow => "depth" in row;
const labels = { categories: { singular: "category", plural: "categories" }, brands: { singular: "brand", plural: "brands" } } as const;
const emptySeo: Seo = { title: "", description: "", canonicalUrl: "", ogImageUrl: "", noIndex: false };

function createForm(): FormState {
  return {
    name: "", slug: "", description: "", status: "active", featured: false,
    slugTouched: false, parentId: "", displayOrder: 0, media: null, seo: { ...emptySeo },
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

function mediaFrom(value: unknown): MediaRef | null {
  if (!value || typeof value !== "object") return null;
  const ref = value as Record<string, unknown>;
  const assetId = typeof ref.assetId === "string" ? ref.assetId : "";
  if (!assetId) return null;
  return {
    assetId,
    role: ref.role === "video" ? "video" : "image",
    altText: typeof ref.altText === "string" ? ref.altText : "",
    url: typeof ref.url === "string" ? ref.url : null,
  };
}

function mediaFromAsset(asset: MediaAsset): MediaRef {
  return {
    assetId: asset.id,
    role: asset.resourceType === "video" ? "video" : "image",
    altText: asset.altText || asset.originalFilename,
    url: asset.secureUrl,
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

export function CatalogTaxonomyClient({ kind, canManage = true }: { kind: Kind; canManage?: boolean }) {
  const [rows, setRows] = useState<Row[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [reloadKey, setReloadKey] = useState(0);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [collapsed, setCollapsed] = useState<Set<string>>(new Set());
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [cursorHistory, setCursorHistory] = useState<(string | undefined)[]>([undefined]);
  const [pageIndex, setPageIndex] = useState(0);

  // Sheet state
  const [editing, setEditing] = useState<Row | null>(null);
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState<FormState>(createForm);
  const [formError, setFormError] = useState("");
  const [fieldErrors, setFieldErrors] = useState<Record<string, string[]>>({});
  const [busy, setBusy] = useState(false);
  const [archiving, setArchiving] = useState<Row | null>(null);
  const [pickerOpen, setPickerOpen] = useState(false);

  const noun = labels[kind];

  const load = useCallback(async (cursor?: string) => {
    setLoading(true);
    setError("");
    try {
      const params = new URLSearchParams({ limit: "100" });
      if (cursor) params.set("cursor", cursor);
      if (kind === "brands" && statusFilter) params.set("status", statusFilter);
      const result = await apiFetch<{ items: Row[]; nextCursor?: string | null }>(`/api/v1/admin/${kind}?${params.toString()}`);
      setRows(cursor ? (current) => [...current, ...result.items] : result.items);
      setNextCursor(result.nextCursor ?? null);
    } catch (cause) {
      setError(errorDetails(cause, `Could not load ${noun.plural}.`).message);
    } finally {
      setLoading(false);
    }
  }, [kind, noun.plural, statusFilter]);

  useEffect(() => {
    setCursorHistory([undefined]);
    setPageIndex(0);
    void load();
  }, [load, reloadKey]);

  // Visible rows after search/filter + collapsed tree pruning.
  const visible = rows.filter((row) => {
    if (kind === "categories" && statusFilter && row.status !== statusFilter) return false;
    const term = search.trim().toLowerCase();
    if (term && !`${row.name} ${row.slug}`.toLowerCase().includes(term)) return false;
    if (isCategoryRow(row) && row.parentId) {
      for (const ancestorId of row.ancestorIds) {
        if (collapsed.has(ancestorId)) return false;
      }
    }
    return true;
  });

  const toggleCollapse = (id: string) => {
    setCollapsed((previous) => {
      const next = new Set(previous);
      if (next.has(id)) next.delete(id); else next.add(id);
      return next;
    });
  };

  // Only valid, non-archived parents; never the record itself or one of its descendants.
  const parentOptions = kind === "categories"
    ? (rows as CategoryRow[]).filter((row) => {
        if (row.id === editing?.id) return false;
        if (editing && row.ancestorIds.includes(editing.id)) return false;
        // The service allows at most five ancestors; keep the current parent selectable when editing.
        return row.ancestorIds.length < 5 || row.id === form.parentId;
      })
    : [];

  function openCreate(defaultParentId = "") {
    setEditing(null);
    setForm({ ...createForm(), parentId: defaultParentId });
    setFormError(""); setFieldErrors({}); setOpen(true);
  }

  function openEdit(row: Row) {
    setEditing(row);
    setForm({
      name: row.name, slug: row.slug, description: row.description,
      status: row.status, featured: isCategoryRow(row) ? false : row.featured,
      slugTouched: true,
      parentId: isCategoryRow(row) ? (row.parentId ?? "") : "",
      displayOrder: isCategoryRow(row) ? row.displayOrder : 0,
      media: mediaFrom(isCategoryRow(row) ? row.image : (row as BrandRow).logo),
      seo: seoFrom(row.seo),
    });
    setFormError(""); setFieldErrors({}); setOpen(true);
  }

  function changeName(value: string) {
    setForm((current) => ({
      ...current,
      name: value,
      slug: current.slugTouched ? current.slug : slugify(value),
    }));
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
    const common = {
      name: form.name.trim(),
      slug: form.slug.trim(),
      description: form.description.trim(),
      status: form.status,
      seo: seoPayload(form.seo),
    };
    const payload = kind === "categories"
      ? { ...common, parentId: form.parentId || null, ancestorIds: [], displayOrder: form.displayOrder, image: cleanMedia(form.media) }
      : { ...common, featured: form.featured, logo: cleanMedia(form.media) };
    try {
      await apiFetch(`/api/v1/admin/${kind}${editing ? `/${editing.id}` : ""}`, {
        method: editing ? "PATCH" : "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(payload),
      });
      toast.success(editing ? `${noun.singular} updated` : `${noun.singular} created`);
      setOpen(false);
      setReloadKey((value) => value + 1);
    } catch (cause) {
      const details = errorDetails(cause, `The ${noun.singular} could not be saved.`);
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
      await apiFetch(`/api/v1/admin/${kind}/${archiving.id}`, { method: "DELETE" });
      toast.success(`${noun.singular} archived`);
      setArchiving(null);
      setReloadKey((value) => value + 1);
    } catch (cause) {
      toast.error(errorDetails(cause, `The ${noun.singular} could not be archived.`).message);
    } finally {
      setBusy(false);
    }
  }

  function goNext() {
    if (!nextCursor) return;
    const cursor = nextCursor;
    setCursorHistory((history) => [...history.slice(0, pageIndex + 1), cursor]);
    setPageIndex((value) => value + 1);
    void load(cursor);
  }

  function goPrevious() {
    if (pageIndex === 0) return;
    const index = pageIndex - 1;
    setPageIndex(index);
    void load(cursorHistory[index]);
  }

  const hasChildren = (id: string) => kind === "categories"
    && (rows as CategoryRow[]).some((row) => row.parentId === id && row.status !== "archived");

  const fieldError = (field: string) => fieldErrors[field]?.[0];

  return (
    <>
      <Card>
        {/* Toolbar */}
        <div className="flex flex-col gap-2 border-b border-line p-3 sm:flex-row sm:items-center">
          <div className="flex flex-1 items-center gap-2">
            <div className="relative flex-1 sm:max-w-xs">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted" />
              <Input value={search} onChange={(event) => setSearch(event.target.value)} placeholder={`Search ${noun.plural}…`} className="h-8 pl-8 text-xs" />
            </div>
            <Select value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)} className="h-8 w-auto text-xs">
              <option value="">All statuses</option>
              {["active", "inactive", "archived"].map((status) => <option key={status} value={status}>{status}</option>)}
            </Select>
            <Button variant="ghost" size="icon-sm" onClick={() => setReloadKey((value) => value + 1)} disabled={loading}><RefreshCw className={loading ? "animate-spin" : undefined} /></Button>
          </div>
          <div className="flex items-center gap-2">
            <span className="text-[11px] text-muted">{visible.length} shown</span>
            {canManage && <Button size="sm" onClick={() => openCreate()}><Plus /> New {noun.singular}</Button>}
          </div>
        </div>

        {/* Table */}
        {loading && rows.length === 0
          ? <TableSkeleton rows={5} columns={kind === "categories" ? 5 : 4} />
          : error
            ? <ErrorState description={error} onRetry={() => setReloadKey((value) => value + 1)} />
            : visible.length === 0
              ? (
                <EmptyState
                  icon={<Tags className="size-5" />}
                  title={`No ${noun.plural} found`}
                  description={rows.length === 0 ? `Create your first ${noun.singular} to organise the catalog.` : "Try a different search or status filter."}
                  action={canManage && rows.length === 0 ? <Button size="sm" onClick={() => openCreate()}><Plus /> New {noun.singular}</Button> : undefined}
                />
              )
              : (
                <TableWrapper>
                  <Table className="min-w-[600px]">
                    <THead>
                      <TR>
                        <TH>Name</TH>
                        {kind === "categories" && <TH>Parent</TH>}
                        {kind === "brands" && <TH>Featured</TH>}
                        <TH>Slug</TH>
                        <TH>Status</TH>
                        <TH className="w-28 text-right">Actions</TH>
                      </TR>
                    </THead>
                    <TBody>
                      {visible.map((row) => {
                        const category = isCategoryRow(row) ? row : null;
                        const isCollapsible = category && hasChildren(row.id);
                        const isCollapsed = collapsed.has(row.id);
                        return (
                          <TR key={row.id} className={row.status === "archived" ? "opacity-50" : undefined}>
                            <TD>
                              <div className="flex items-center gap-1">
                                {category && category.depth > 0 && (
                                  <span className="shrink-0 text-muted" style={{ paddingLeft: (category.depth - 1) * 20 }}>
                                    <ChevronRight className="inline size-3 text-muted/50" />
                                  </span>
                                )}
                                {isCollapsible && (
                                  <button type="button" onClick={() => toggleCollapse(row.id)} className="shrink-0 text-muted hover:text-ink" aria-label={isCollapsed ? `Expand ${row.name}` : `Collapse ${row.name}`}>
                                    {isCollapsed ? <ChevronRight className="size-3.5" /> : <ChevronDown className="size-3.5" />}
                                  </button>
                                )}
                                <div>
                                  <span className={cn("font-medium text-ink", category && category.depth > 0 && "text-sm")}>{row.name}</span>
                                  {category && category.childCount > 0 && <span className="ml-1 text-[11px] text-muted">({category.childCount})</span>}
                                  {row.description && <p className="max-w-56 truncate text-[11px] text-muted">{row.description}</p>}
                                </div>
                              </div>
                            </TD>
                            {kind === "categories" && category && (
                              <TD className="text-xs text-muted">
                                {category.parentName
                                  ? <span className="inline-flex items-center gap-1"><ChevronRight className="size-3 text-muted/50" />{category.parentName}</span>
                                  : <span className="text-muted/50">Root</span>}
                              </TD>
                            )}
                            {kind === "brands" && <TD>{(row as BrandRow).featured ? <Badge variant="brand">Featured</Badge> : <span className="text-xs text-muted">—</span>}</TD>}
                            <TD className="font-mono text-xs text-muted">
                              {kind === "categories" && category ? `/${category.fullPath}` : `/${row.slug}`}
                            </TD>
                            <TD><StatusBadge status={row.status} /></TD>
                            <TD className="text-right">
                              {canManage && (
                                <div className="flex items-center justify-end gap-0.5">
                                  {kind === "categories" && row.status !== "archived" && (
                                    <Button
                                      variant="ghost"
                                      size="icon-sm"
                                      aria-label={`Add subcategory under ${row.name}`}
                                      title={category && category.ancestorIds.length >= 5 ? "Maximum nesting depth reached" : "Add subcategory"}
                                      disabled={Boolean(category && category.ancestorIds.length >= 5)}
                                      onClick={() => openCreate(row.id)}
                                    >
                                      <Plus className="size-3.5" />
                                    </Button>
                                  )}
                                  <Button variant="ghost" size="icon-sm" aria-label={`Edit ${row.name}`} onClick={() => openEdit(row)} disabled={row.status === "archived"}><Pencil className="size-3.5" /></Button>
                                  <Button variant="ghost" size="icon-sm" aria-label={`Archive ${row.name}`} onClick={() => setArchiving(row)} disabled={row.status === "archived"}><Trash2 className="size-3.5" /></Button>
                                </div>
                              )}
                            </TD>
                          </TR>
                        );
                      })}
                    </TBody>
                  </Table>
                </TableWrapper>
              )}
        {kind === "brands" && rows.length > 0 && !error && (
          <CursorPagination
            hasNext={Boolean(nextCursor)}
            disabled={loading}
            summary={`Page ${pageIndex + 1} · ${rows.length} loaded`}
            onPrevious={goPrevious}
            onNext={goNext}
          />
        )}
      </Card>

      {/* Create / edit sheet */}
      <Sheet
        open={open}
        onClose={() => setOpen(false)}
        title={editing ? `Edit ${noun.singular}` : `New ${noun.singular}`}
        width="md"
        footer={
          <>
            <Button variant="secondary" size="sm" onClick={() => setOpen(false)} disabled={busy}>Cancel</Button>
            <Button type="submit" form="taxonomy-form" size="sm" disabled={busy || !form.name.trim() || !form.slug.trim()}>
              {busy ? "Saving…" : editing ? "Save changes" : `Create ${noun.singular}`}
            </Button>
          </>
        }
      >
        <form id="taxonomy-form" onSubmit={(event) => void save(event)} className="space-y-4">
          {formError && <div role="alert" className="rounded-lg border border-danger/20 bg-danger-soft px-3 py-2 text-xs text-danger">{formError}</div>}

          <FormField label="Name" required error={fieldError("name")}>
            <Input value={form.name} onChange={(event) => changeName(event.target.value)} placeholder={kind === "categories" ? "Shirts" : "North Loom"} aria-invalid={Boolean(fieldError("name"))} />
          </FormField>

          <FormField
            label="Slug"
            required
            hint={kind === "categories" ? "Must be unique within the parent category." : "Must be unique across brands."}
            error={fieldError("slug")}
          >
            <Input value={form.slug} onChange={(event) => setForm((current) => ({ ...current, slugTouched: true, slug: slugify(event.target.value) }))} placeholder="apparel" aria-invalid={Boolean(fieldError("slug"))} />
            {kind === "categories" && (
              <p className="mt-1 text-[11px] text-muted font-mono">
                {form.parentId
                  ? (() => {
                      const parent = parentOptions.find((option) => option.id === form.parentId) as CategoryRow | undefined;
                      const parentPath = parent ? parent.fullPath ?? parent.slug : "";
                      return `/${parentPath}/${form.slug || "…"}`;
                    })()
                  : `/${form.slug || "…"}`}
              </p>
            )}
          </FormField>

          {kind === "categories" && (
            <FormField label="Parent category" hint="Leave blank to create a root category." error={fieldError("parentId")}>
              <Select value={form.parentId} onChange={(event) => setForm((current) => ({ ...current, parentId: event.target.value }))} aria-invalid={Boolean(fieldError("parentId"))}>
                <option value="">— Root (no parent) —</option>
                {parentOptions.map((option) => (
                  <option key={option.id} value={option.id}>
                    {"  ".repeat(option.depth)}{option.depth > 0 ? "↳ " : ""}{option.name} (/{option.fullPath})
                  </option>
                ))}
              </Select>
              {form.parentId && (
                <p className="mt-1 text-[11px] text-muted">
                  This will be a subcategory of <strong>{parentOptions.find((option) => option.id === form.parentId)?.name ?? "the selected category"}</strong>.
                </p>
              )}
            </FormField>
          )}

          <FormField label="Description" error={fieldError("description")}>
            <Textarea rows={3} value={form.description} onChange={(event) => setForm((current) => ({ ...current, description: event.target.value }))} aria-invalid={Boolean(fieldError("description"))} />
          </FormField>

          <FormField label={kind === "categories" ? "Category image" : "Logo"} hint="Choose one image from the media library.">
            <div className="flex items-center gap-3 rounded-lg border border-line bg-surface p-2">
              {form.media?.url
                ? <img src={form.media.url} alt={form.media.altText || ""} className="size-14 shrink-0 rounded-md border border-line object-cover" />
                : <div className="grid size-14 shrink-0 place-items-center rounded-md border border-line bg-surface-2 text-muted"><ImageIcon className="size-5" /></div>}
              <div className="min-w-0 flex-1">
                <p className="truncate text-xs font-medium text-ink">{form.media ? form.media.altText || "Selected asset" : "No image selected"}</p>
                {form.media && <p className="truncate font-mono text-[10px] text-muted">{form.media.assetId}</p>}
              </div>
              <Button type="button" variant="secondary" size="sm" onClick={() => setPickerOpen(true)}>Choose</Button>
              {form.media && (
                <Button type="button" variant="ghost" size="icon-sm" aria-label="Remove image" onClick={() => setForm((current) => ({ ...current, media: null }))}>
                  <Trash2 className="size-3.5" />
                </Button>
              )}
            </div>
          </FormField>

          {kind === "categories" && (
            <FormField label="Display order" hint="Lower numbers appear first." error={fieldError("displayOrder")}>
              <Input type="number" min={0} max={1_000_000} value={form.displayOrder} onChange={(event) => setForm((current) => ({ ...current, displayOrder: Number(event.target.value) || 0 }))} aria-invalid={Boolean(fieldError("displayOrder"))} />
            </FormField>
          )}

          {kind === "brands" && (
            <div className="rounded-lg border border-line px-3 py-2">
              <Switch checked={form.featured} onChange={(checked) => setForm((current) => ({ ...current, featured: checked }))} label="Featured brand — shown in prominent placements" />
            </div>
          )}

          <FormField label="Status" error={fieldError("status")}>
            <Select value={form.status} onChange={(event) => setForm((current) => ({ ...current, status: event.target.value }))} aria-invalid={Boolean(fieldError("status"))}>
              <option value="active">Active</option>
              <option value="inactive">Inactive (hidden from storefront)</option>
            </Select>
          </FormField>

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
        onConfirm={(assets) => {
          const asset = assets[0];
          if (asset) setForm((current) => ({ ...current, media: mediaFromAsset(asset) }));
          setPickerOpen(false);
        }}
        selectedIds={form.media ? [form.media.assetId] : []}
        multiple={false}
        kind="image"
      />

      {/* Archive confirm */}
      <Dialog
        open={Boolean(archiving)}
        onClose={() => setArchiving(null)}
        title={`Archive ${noun.singular}?`}
        description={kind === "categories" && archiving && isCategoryRow(archiving) && archiving.childCount > 0
          ? `This category has ${archiving.childCount} subcategor${archiving.childCount === 1 ? "y" : "ies"}. Archive or move them first.`
          : `The ${noun.singular} is hidden from the catalog and can no longer be edited. Historical references are preserved.`}
        size="sm"
        footer={
          <>
            <Button variant="secondary" size="sm" onClick={() => setArchiving(null)} disabled={busy}>Cancel</Button>
            <Button variant="danger" size="sm" onClick={() => void archive()} disabled={busy || (kind === "categories" && archiving ? isCategoryRow(archiving) && archiving.childCount > 0 : false)}>
              {busy ? "Archiving…" : "Archive"}
            </Button>
          </>
        }
      >
        <p className="text-sm font-medium text-ink-soft">{archiving?.name}</p>
        {archiving && isCategoryRow(archiving) && archiving.parentName && (
          <p className="mt-1 text-xs text-muted">Subcategory of {archiving.parentName}</p>
        )}
      </Dialog>
    </>
  );
}
