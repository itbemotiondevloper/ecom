"use client";

import { useCallback, useEffect, useMemo, useState, type ChangeEvent } from "react";
import { Archive, ChevronLeft, ChevronRight, Pencil, Plus, RefreshCw, Search, Star } from "lucide-react";
import { toast } from "sonner";
import { apiFetch } from "@/lib/api/client";
import { cn } from "@/lib/utils";
import { Badge, StatusBadge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input, Label, Select, Switch, Textarea } from "@/components/ui/form";
import { Card } from "@/components/ui/card";
import { Table, TableWrapper, TBody, TD, TH, THead, TR } from "@/components/ui/table";
import { Dialog, DropdownMenu, MenuItem, Sheet } from "@/components/ui/overlay";
import { EmptyState, ErrorState, TableSkeleton } from "@/components/ui/feedback";
import type { ColumnDef, ContentModuleDef, FieldDef } from "@/features/content/modules";

type Row = Record<string, unknown> & { id: string };
type FormState = Record<string, string | boolean>;

function formatMoney(currency: string, minor: number) {
  try {
    return new Intl.NumberFormat("en-IN", { style: "currency", currency, maximumFractionDigits: 2 }).format(minor / 100);
  } catch {
    return `${currency} ${(minor / 100).toFixed(2)}`;
  }
}

function formatDate(value: unknown, withTime = false) {
  if (typeof value !== "string" || !value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleDateString(undefined, withTime ? { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" } : { day: "2-digit", month: "short", year: "numeric" });
}

function toInput(field: FieldDef, raw: unknown): string | boolean {
  if (field.type === "boolean") return Boolean(raw ?? field.defaultValue ?? false);
  if (field.type === "tags") return Array.isArray(raw) ? raw.join(", ") : "";
  if (field.type === "money" || field.type === "percent") {
    const value = typeof raw === "number" ? raw : typeof raw === "string" && raw ? Number(raw) : null;
    return value === null || Number.isNaN(value) ? "" : String(value / 100);
  }
  if (raw === null || raw === undefined) return field.defaultValue !== undefined && typeof field.defaultValue !== "boolean" && !Array.isArray(field.defaultValue) ? String(field.defaultValue) : "";
  if (Array.isArray(raw)) return raw.join(", ");
  return String(raw);
}

function initialForm(module: ContentModuleDef, record?: Row): FormState {
  const state: FormState = {};
  for (const field of module.fields) state[field.name] = toInput(field, record ? record[field.name] : field.defaultValue);
  return state;
}

function toPayload(module: ContentModuleDef, state: FormState) {
  const payload: Record<string, unknown> = {};
  for (const field of module.fields) {
    const value = state[field.name];
    switch (field.type) {
      case "boolean": payload[field.name] = Boolean(value); break;
      case "tags": payload[field.name] = String(value).split(",").map((entry) => entry.trim()).filter(Boolean); break;
      case "money":
      case "percent": payload[field.name] = Math.round(Number(value || 0) * 100); break;
      case "number": payload[field.name] = value === "" ? 0 : Number(value); break;
      default: payload[field.name] = value === undefined ? "" : String(value);
    }
  }
  return payload;
}

function FieldControl({ field, value, onChange, disabled }: { field: FieldDef; value: string | boolean; onChange: (value: string | boolean) => void; disabled?: boolean }) {
  if (field.type === "boolean") {
    return (
      <div className="flex items-center justify-between rounded-lg border border-line bg-surface-2 px-3 py-2">
        <span className="text-sm text-ink-soft">{field.label}</span>
        <Switch checked={Boolean(value)} onChange={onChange} disabled={disabled} label={field.label} />
      </div>
    );
  }
  if (field.type === "select") {
    return (
      <div className="space-y-1.5">
        <Label htmlFor={field.name}>{field.label}{field.required && <span className="ml-0.5 text-danger">*</span>}</Label>
        <Select id={field.name} value={String(value ?? "")} onChange={(event) => onChange(event.target.value)} disabled={disabled}>
          {!field.options?.some((option) => option.value === value) && <option value="">Select…</option>}
          {field.options?.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
        </Select>
        {field.hint && <p className="text-xs text-muted">{field.hint}</p>}
      </div>
    );
  }
  const common = { id: field.name, name: field.name, value: String(value ?? ""), onChange: (event: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => onChange(event.target.value), disabled, placeholder: field.placeholder, required: field.required };
  return (
    <div className="space-y-1.5">
      <Label htmlFor={field.name}>{field.label}{field.required && <span className="ml-0.5 text-danger">*</span>}</Label>
      {field.type === "textarea" || field.type === "richtext" ? (
        <Textarea {...common} rows={field.type === "richtext" ? 8 : 3} className={field.type === "richtext" ? "font-mono text-xs" : undefined} />
      ) : field.type === "tags" ? (
        <Input {...common} placeholder={field.placeholder ?? "value one, value two"} />
      ) : field.type === "money" ? (
        <div className="relative"><span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-xs text-muted">¤</span><Input {...common} type="number" min={0} step="0.01" className="pl-7" /></div>
      ) : field.type === "percent" ? (
        <div className="relative"><Input {...common} type="number" min={0} max={100} step="0.01" className="pr-8" /><span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs text-muted">%</span></div>
      ) : field.type === "number" ? (
        <Input {...common} type="number" step="1" />
      ) : field.type === "date" ? (
        <Input {...common} type="date" />
      ) : field.type === "datetime" ? (
        <Input {...common} type="datetime-local" />
      ) : field.type === "email" ? (
        <Input {...common} type="email" />
      ) : field.type === "color" ? (
        <div className="flex items-center gap-2"><Input {...common} type="color" className="h-9 w-12 p-1" /><Input value={String(value ?? "")} onChange={(event) => onChange(event.target.value)} disabled={disabled} /></div>
      ) : (
        <Input {...common} type={field.type === "url" ? "text" : "text"} />
      )}
      {field.hint && <p className="text-xs text-muted">{field.hint}</p>}
    </div>
  );
}

function Cell({ column, row, currency }: { column: ColumnDef; row: Row; currency: string }) {
  const value = row[column.name];
  if (column.kind === "status") return <StatusBadge status={String(value ?? "—")} />;
  if (column.kind === "boolean") return value ? <Badge variant="success">Yes</Badge> : <Badge variant="neutral">No</Badge>;
  if (column.kind === "money") return <span className="whitespace-nowrap tabular-nums">{typeof value === "number" ? formatMoney(currency, value) : "—"}</span>;
  if (column.kind === "date") return <span className="whitespace-nowrap text-xs text-muted">{formatDate(value)}</span>;
  if (column.kind === "rating") {
    const rating = typeof value === "number" ? Math.round(value) : 0;
    return <span className="inline-flex items-center gap-0.5 text-warning">{Array.from({ length: 5 }).map((_, index) => <Star key={index} className={cn("size-3", index < rating ? "fill-current" : "opacity-25")} />)}</span>;
  }
  if (column.kind === "image") {
    // Cloudinary previews use remote URLs outside the Next image loader.
    // eslint-disable-next-line @next/next/no-img-element
    return typeof value === "string" && value ? <img src={value} alt="" className="size-8 rounded-md border border-line object-cover" /> : <span className="text-muted">-</span>;
  }
  if (column.kind === "tags") return Array.isArray(value) ? <span className="text-xs text-muted">{value.length} tag{value.length === 1 ? "" : "s"}</span> : <span className="text-muted">—</span>;
  if (column.kind === "number") return <span className="tabular-nums">{typeof value === "number" ? value : "—"}</span>;
  if (value === null || value === undefined || value === "") return <span className="text-muted">—</span>;
  if (typeof value === "boolean") return value ? "Yes" : "No";
  if (Array.isArray(value)) return <span className="text-xs text-muted">{value.length ? value.join(", ") : "—"}</span>;
  if (typeof value === "object") return <span className="text-muted">—</span>;
  return <span className="block max-w-[280px] truncate">{String(value)}</span>;
}

export function ContentManager({ module, currency }: { module: ContentModuleDef; currency: string }) {
  const [rows, setRows] = useState<Row[]>([]);
  const [nextCursor, setNextCursor] = useState<string | undefined>();
  const [history, setHistory] = useState<(string | undefined)[]>([undefined]);
  const [pageIndex, setPageIndex] = useState(0);
  const [status, setStatus] = useState("");
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [reloadKey, setReloadKey] = useState(0);
  const [creating, setCreating] = useState(false);
  const [editing, setEditing] = useState<Row | null>(null);
  const [archiving, setArchiving] = useState<Row | null>(null);
  const [form, setForm] = useState<FormState>(() => initialForm(module));
  const [formError, setFormError] = useState("");
  const [busy, setBusy] = useState(false);

  const statusField = module.fields.find((field) => field.name === module.statusField);

  const load = useCallback(async (cursor?: string) => {
    if (!cursor) { setHistory([undefined]); setPageIndex(0); }
    setLoading(true); setError("");
    try {
      const params = new URLSearchParams({ limit: "25" });
      if (cursor) params.set("cursor", cursor);
      if (status) params.set("status", status);
      const result = await apiFetch<{ items: Row[]; nextCursor: string | null }>(`/api/v1/admin/content/${module.id}?${params.toString()}`);
      setRows(result.items);
      setNextCursor(result.nextCursor ?? undefined);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not load records.");
    } finally {
      setLoading(false);
    }
  }, [module.id, status]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load(undefined);
  }, [load, reloadKey]);

  const refresh = () => setReloadKey((value) => value + 1);

  const filtered = useMemo(() => {
    const term = query.trim().toLowerCase();
    if (!term) return rows;
    return rows.filter((row) => module.searchFields.concat(module.titleField).some((field) => String(row[field] ?? "").toLowerCase().includes(term)));
  }, [rows, query, module.searchFields, module.titleField]);

  const openCreate = () => { setForm(initialForm(module)); setFormError(""); setCreating(true); };
  const openEdit = (row: Row) => { setForm(initialForm(module, row)); setFormError(""); setEditing(row); };

  const save = async (event?: { preventDefault: () => void }) => {
    event?.preventDefault();
    const missing = module.fields.find((field) => field.required && !String(form[field.name] ?? "").trim());
    if (missing) { setFormError(`${missing.label} is required.`); return; }
    setBusy(true); setFormError("");
    try {
      const payload = toPayload(module, form);
      const url = editing ? `/api/v1/admin/content/${module.id}/${editing.id}` : `/api/v1/admin/content/${module.id}`;
      await apiFetch(url, { method: editing ? "PATCH" : "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(payload) });
      toast.success(editing ? `${module.singular} updated` : `${module.singular} created`);
      setCreating(false); setEditing(null); refresh();
    } catch (cause) {
      setFormError(cause instanceof Error ? cause.message : "The record could not be saved.");
    } finally {
      setBusy(false);
    }
  };

  const archive = async () => {
    if (!archiving) return;
    setBusy(true);
    try {
      await apiFetch(`/api/v1/admin/content/${module.id}/${archiving.id}/archive`, { method: "POST" });
      toast.success(`${module.singular} archived`);
      setArchiving(null); refresh();
    } catch (cause) {
      toast.error(cause instanceof Error ? cause.message : "The record could not be archived.");
    } finally {
      setBusy(false);
    }
  };

  const sheetOpen = creating || Boolean(editing);
  const closeSheet = () => { setCreating(false); setEditing(null); setFormError(""); };

  return (
    <>
      <Card>
        <div className="flex flex-col gap-2 border-b border-line p-3 sm:flex-row sm:items-center">
          <div className="flex flex-1 items-center gap-2">
            <div className="relative flex-1 sm:max-w-xs">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted" />
              <Input value={query} onChange={(event) => setQuery(event.target.value)} placeholder={`Search ${module.label.toLowerCase()}…`} className="h-8 pl-8 text-xs" />
            </div>
            {statusField?.options && (
              <Select value={status} onChange={(event) => setStatus(event.target.value)} className="h-8 w-auto text-xs">
                <option value="">All statuses</option>
                {statusField.options.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
              </Select>
            )}
            <Button variant="ghost" size="icon-sm" onClick={refresh} aria-label="Refresh" disabled={loading}><RefreshCw className={cn(loading && "animate-spin")} /></Button>
          </div>
          <div className="flex items-center gap-2">
            <span className="hidden text-[11px] text-muted sm:inline">{filtered.length} on this page</span>
            <Button size="sm" onClick={openCreate}><Plus /> New {module.singular.toLowerCase()}</Button>
          </div>
        </div>

        {loading ? <TableSkeleton rows={7} columns={module.columns.length + 1} /> : error ? (
          <ErrorState description={error} onRetry={refresh} />
        ) : rows.length === 0 ? (
          <EmptyState title={`No ${module.label.toLowerCase()} yet`} description={`Create your first ${module.singular.toLowerCase()} to publish it on the storefront.`} action={<Button size="sm" onClick={openCreate}><Plus /> New {module.singular.toLowerCase()}</Button>} />
        ) : filtered.length === 0 ? (
          <EmptyState title="No matches" description="No records on this page match your search." action={<Button size="sm" variant="secondary" onClick={() => setQuery("")}>Clear search</Button>} />
        ) : (
          <>
            <TableWrapper>
              <Table className="min-w-[720px]">
                <THead>
                  <TR>
                    {module.columns.map((column) => <TH key={column.name}>{column.label}</TH>)}
                    <TH className="w-12 text-right">Actions</TH>
                  </TR>
                </THead>
                <TBody>
                  {filtered.map((row) => (
                    <TR key={row.id}>
                      {module.columns.map((column) => <TD key={column.name} className={column.name === module.titleField ? "font-medium text-ink" : undefined}><Cell column={column} row={row} currency={currency} /></TD>)}
                      <TD className="text-right">
                        <DropdownMenu trigger={<span className="grid size-7 place-items-center rounded-md text-muted hover:bg-surface-2 hover:text-ink">⋯</span>}>
                          {(close) => (
                            <>
                              <MenuItem onSelect={() => { close(); openEdit(row); }}><Pencil className="size-4" /> Edit</MenuItem>
                              <MenuItem variant="danger" onSelect={() => { close(); setArchiving(row); }} disabled={row.status === "archived" || Boolean(row.deletedAt)}><Archive className="size-4" /> Archive</MenuItem>
                            </>
                          )}
                        </DropdownMenu>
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

      <Sheet
        open={sheetOpen}
        onClose={closeSheet}
        title={editing ? `Edit ${module.singular.toLowerCase()}` : `New ${module.singular.toLowerCase()}`}
        description={module.description}
        width="lg"
        footer={
          <>
            <Button variant="secondary" size="sm" onClick={closeSheet} disabled={busy}>Cancel</Button>
            <Button size="sm" onClick={(event) => void save(event)} disabled={busy}>{busy ? "Saving…" : editing ? "Save changes" : `Create ${module.singular.toLowerCase()}`}</Button>
          </>
        }
      >
        <form onSubmit={save} className="space-y-4">
          {formError && <div role="alert" className="rounded-lg border border-danger/20 bg-danger-soft px-3 py-2 text-xs text-danger">{formError}</div>}
          <div className="grid gap-4 sm:grid-cols-2">
            {module.fields.map((field) => {
              const disabled = Boolean(editing && module.uniqueNamespace && field.name === module.slugField);
              return (
                <div key={field.name} className={cn(field.span === 2 || field.type === "richtext" ? "sm:col-span-2" : field.span === 3 ? "sm:col-span-2" : undefined)}>
                  <FieldControl field={field} value={form[field.name]} onChange={(value) => setForm((current) => ({ ...current, [field.name]: value }))} disabled={disabled} />
                </div>
              );
            })}
          </div>
        </form>
      </Sheet>

      <Dialog
        open={Boolean(archiving)}
        onClose={() => setArchiving(null)}
        title={`Archive ${module.singular.toLowerCase()}?`}
        description="Archived records are hidden from new selections but kept for history. This can be audited."
        size="sm"
        footer={
          <>
            <Button variant="secondary" size="sm" onClick={() => setArchiving(null)} disabled={busy}>Cancel</Button>
            <Button variant="danger" size="sm" onClick={() => void archive()} disabled={busy}>{busy ? "Archiving…" : "Archive"}</Button>
          </>
        }
      >
        <p className="text-sm text-ink-soft">{archiving ? String(archiving[module.titleField] ?? "This record") : ""}</p>
      </Dialog>
    </>
  );
}
