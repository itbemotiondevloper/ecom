"use client";

/* eslint-disable react-hooks/set-state-in-effect */

import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { Pencil, Plus, RefreshCw, Search, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { apiFetch, ApiError } from "@/lib/api/client";
import { formatDate } from "@/lib/format";

import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { FormField, Input, Select, Switch } from "@/components/ui/form";
import { Table, TableWrapper, TBody, TD, TH, THead, TR } from "@/components/ui/table";
import { Dialog, Sheet } from "@/components/ui/overlay";
import { EmptyState, ErrorState, TableSkeleton } from "@/components/ui/feedback";
import { StatusBadge } from "@/components/ui/badge";

type Option = { valueKey: string; label: string };
type OptionDraft = Option & { rowId: number; valueKeyTouched: boolean };
type Row = {
  id: string; label: string; key: string; valueType: string; options: Option[];
  filterable: boolean; variantAxis: boolean; displayOrder: number; status: string; createdAt?: string | null;
};

type FormState = {
  label: string; key: string; valueType: string; options: OptionDraft[];
  filterable: boolean; variantAxis: boolean; displayOrder: number; status: string; keyTouched: boolean;
};

function createForm(): FormState {
  return {
    label: "", key: "", valueType: "option", options: [],
    filterable: true, variantAxis: true, displayOrder: 0, status: "active", keyTouched: false,
  };
}

function errorDetails(cause: unknown, fallback: string): { message: string; fields: Record<string, string[]> } {
  if (cause instanceof ApiError) return { message: cause.message, fields: cause.fieldErrors };
  return { message: cause instanceof Error ? cause.message : fallback, fields: {} };
}

function slugify(value: string, separator = "-") {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, separator).replace(new RegExp(`^${separator}|${separator}$`, "g"), "");
}

export function CatalogAttributesClient({ canManage }: { canManage: boolean }) {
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
  const rowIdRef = useRef(0);

  function nextRowId() {
    rowIdRef.current += 1;
    return rowIdRef.current;
  }

  function newOption(valueKey = "", label = ""): OptionDraft {
    return { rowId: nextRowId(), valueKey, label, valueKeyTouched: Boolean(valueKey) };
  }

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const result = await apiFetch<{ items: Row[] }>("/api/v1/admin/attributes?limit=100");
      setRows(result.items);
    } catch (cause) {
      setError(errorDetails(cause, "Could not load attributes.").message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void load(); }, [load, reloadKey]);

  const visible = rows.filter((row) => {
    const term = search.trim().toLowerCase();
    return !term || `${row.label} ${row.key}`.toLowerCase().includes(term);
  });

  function openCreate() {
    setEditing(null);
    setForm({ ...createForm(), options: [newOption()] });
    setFormError(""); setFieldErrors({}); setOpen(true);
  }

  function openEdit(row: Row) {
    setEditing(row);
    setForm({
      label: row.label, key: row.key, valueType: row.valueType,
      options: row.options.map((option) => newOption(option.valueKey, option.label)),
      filterable: row.filterable, variantAxis: row.variantAxis,
      displayOrder: row.displayOrder, status: row.status, keyTouched: true,
    });
    setFormError(""); setFieldErrors({}); setOpen(true);
  }

  function changeLabel(value: string) {
    setForm((current) => ({
      ...current,
      label: value,
      key: current.keyTouched ? current.key : slugify(value, "_"),
    }));
  }

  function changeOptionLabel(rowId: number, value: string) {
    setForm((current) => ({
      ...current,
      options: current.options.map((option) => option.rowId === rowId
        ? { ...option, label: value, valueKey: option.valueKeyTouched ? option.valueKey : slugify(value) }
        : option),
    }));
  }

  async function save(event: FormEvent) {
    event.preventDefault();
    const options: Option[] = form.valueType === "option"
      ? form.options.map((option) => ({ valueKey: option.valueKey.trim(), label: option.label.trim() }))
      : [];
    if (!form.label.trim() || !form.key.trim()) {
      setFormError("Label and key are required.");
      setFieldErrors({});
      return;
    }
    if (form.valueType === "option") {
      if (options.length === 0) {
        setFormError("Add at least one option.");
        setFieldErrors({});
        return;
      }
      if (options.some((option) => !option.valueKey || !option.label)) {
        setFormError("Every option needs a value key and a label.");
        setFieldErrors({});
        return;
      }
      if (new Set(options.map((option) => option.valueKey)).size !== options.length) {
        setFormError("Option value keys must be unique.");
        setFieldErrors({});
        return;
      }
    }
    setBusy(true);
    setFormError("");
    setFieldErrors({});
    const payload = {
      label: form.label.trim(),
      key: form.key.trim().toLowerCase().replace(/[^a-z0-9_]+/g, "_"),
      valueType: form.valueType,
      options,
      filterable: form.filterable,
      variantAxis: form.variantAxis,
      displayOrder: form.displayOrder,
      status: form.status,
    };
    try {
      await apiFetch(`/api/v1/admin/attributes${editing ? `/${editing.id}` : ""}`, {
        method: editing ? "PATCH" : "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(payload),
      });
      toast.success(editing ? "Attribute updated" : "Attribute created");
      setOpen(false);
      setReloadKey((value) => value + 1);
    } catch (cause) {
      const details = errorDetails(cause, "Could not save attribute.");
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
      await apiFetch(`/api/v1/admin/attributes/${archiving.id}`, { method: "DELETE" });
      toast.success("Attribute archived");
      setArchiving(null);
      setReloadKey((value) => value + 1);
    } catch (cause) {
      toast.error(errorDetails(cause, "Could not archive attribute.").message);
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
            <Input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search attributes…" className="h-8 pl-8 text-xs" />
          </div>
          <div className="flex flex-1 items-center justify-end gap-2">
            <span className="text-[11px] text-muted">{visible.length} shown</span>
            <Button variant="ghost" size="icon-sm" onClick={() => setReloadKey((value) => value + 1)} disabled={loading}><RefreshCw className={loading ? "animate-spin" : undefined} /></Button>
            {canManage && <Button size="sm" onClick={openCreate}><Plus /> New attribute</Button>}
          </div>
        </div>
        {loading && rows.length === 0
          ? <TableSkeleton rows={5} columns={5} />
          : error
            ? <ErrorState description={error} onRetry={() => setReloadKey((value) => value + 1)} />
            : visible.length === 0
              ? (
                <EmptyState
                  title={rows.length === 0 ? "No attributes yet" : "No attributes found"}
                  description={rows.length === 0 ? "Create attributes like size or color to power variant options." : "Try a different search."}
                  action={canManage && rows.length === 0 ? <Button size="sm" onClick={openCreate}><Plus /> New attribute</Button> : undefined}
                />
              )
              : (
                <TableWrapper>
                  <Table className="min-w-[760px]">
                    <THead>
                      <TR>
                        <TH>Attribute</TH><TH>Key</TH><TH>Type</TH><TH>Values</TH><TH>Status</TH><TH>Updated</TH>
                        {canManage && <TH className="text-right">Actions</TH>}
                      </TR>
                    </THead>
                    <TBody>
                      {visible.map((row) => (
                        <TR key={row.id}>
                          <TD className="font-medium text-ink">{row.label}</TD>
                          <TD className="font-mono text-xs text-muted">{row.key}</TD>
                          <TD className="text-xs text-muted">{row.valueType}</TD>
                          <TD className="text-xs text-muted">
                            {row.options.length > 0
                              ? `${row.options.slice(0, 4).map((option) => option.label).join(", ")}${row.options.length > 4 ? ` +${row.options.length - 4}` : ""}`
                              : "—"}
                          </TD>
                          <TD><StatusBadge status={row.status} /></TD>
                          <TD className="text-xs text-muted">{formatDate(row.createdAt ?? undefined)}</TD>
                          {canManage && (
                            <TD className="text-right">
                              <div className="flex justify-end gap-0.5">
                                <Button variant="ghost" size="icon-sm" aria-label={`Edit ${row.label}`} onClick={() => openEdit(row)} disabled={row.status === "archived"}><Pencil className="size-3.5" /></Button>
                                <Button variant="ghost" size="icon-sm" aria-label={`Archive ${row.label}`} onClick={() => setArchiving(row)} disabled={row.status === "archived"}><Trash2 className="size-3.5" /></Button>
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
        title={editing ? "Edit attribute" : "New attribute"}
        width="md"
        footer={
          <>
            <Button variant="secondary" size="sm" onClick={() => setOpen(false)} disabled={busy}>Cancel</Button>
            <Button type="submit" form="attribute-form" size="sm" disabled={busy || !form.label.trim() || !form.key.trim()}>
              {busy ? "Saving…" : editing ? "Save changes" : "Create attribute"}
            </Button>
          </>
        }
      >
        <form id="attribute-form" onSubmit={(event) => void save(event)} className="space-y-4">
          {formError && <div role="alert" className="rounded-lg border border-danger/20 bg-danger-soft px-3 py-2 text-xs text-danger">{formError}</div>}

          <FormField label="Label" required error={fieldError("label")}>
            <Input value={form.label} onChange={(event) => changeLabel(event.target.value)} aria-invalid={Boolean(fieldError("label"))} />
          </FormField>
          <FormField label="Key" required hint="Lowercase identifier used in variant combinations." error={fieldError("key")}>
            <Input value={form.key} onChange={(event) => setForm((current) => ({ ...current, keyTouched: true, key: event.target.value.toLowerCase().replace(/[^a-z0-9_]+/g, "_") }))} aria-invalid={Boolean(fieldError("key"))} />
          </FormField>

          <div className="grid gap-4 sm:grid-cols-2">
            <FormField label="Value type" error={fieldError("valueType")}>
              <Select value={form.valueType} onChange={(event) => setForm((current) => ({ ...current, valueType: event.target.value }))} aria-invalid={Boolean(fieldError("valueType"))}>
                <option value="option">Option list</option>
                <option value="text">Text</option>
                <option value="number">Number</option>
                <option value="boolean">Boolean</option>
              </Select>
            </FormField>
            <FormField label="Display order" hint="Lower numbers appear first." error={fieldError("displayOrder")}>
              <Input type="number" min={0} max={1_000_000} value={form.displayOrder} onChange={(event) => setForm((current) => ({ ...current, displayOrder: Number(event.target.value) || 0 }))} aria-invalid={Boolean(fieldError("displayOrder"))} />
            </FormField>
          </div>

          {form.valueType === "option" && (
            <FormField label="Options" hint="Value keys must be unique. Labels are shown in variant and filter controls." error={fieldError("options")}>
              <div className="space-y-2 rounded-lg border border-line bg-surface p-2">
                <div className="grid gap-2 px-1 text-[10px] font-medium uppercase tracking-wide text-muted sm:grid-cols-[1fr_1fr_auto]">
                  <span>Value key</span><span>Label</span><span />
                </div>
                {form.options.map((option, index) => {
                  const keyIssue = fieldError(`options.${index}.valueKey`);
                  const labelIssue = fieldError(`options.${index}.label`);
                  return (
                    <div key={option.rowId} className="space-y-1">
                      <div className="grid gap-2 sm:grid-cols-[1fr_1fr_auto]">
                        <Input
                          value={option.valueKey}
                          placeholder="sm"
                          aria-label={`Option ${index + 1} value key`}
                          aria-invalid={Boolean(keyIssue)}
                          onChange={(event) => setForm((current) => ({
                            ...current,
                            options: current.options.map((entry) => entry.rowId === option.rowId
                              ? { ...entry, valueKey: event.target.value, valueKeyTouched: true }
                              : entry),
                          }))}
                        />
                        <Input
                          value={option.label}
                          placeholder="Small"
                          aria-label={`Option ${index + 1} label`}
                          aria-invalid={Boolean(labelIssue)}
                          onChange={(event) => changeOptionLabel(option.rowId, event.target.value)}
                        />
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon-sm"
                          aria-label={`Remove option ${index + 1}`}
                          onClick={() => setForm((current) => ({ ...current, options: current.options.filter((entry) => entry.rowId !== option.rowId) }))}
                        >
                          <Trash2 className="size-3.5" />
                        </Button>
                      </div>
                      {(keyIssue || labelIssue) && <p className="px-1 text-[11px] text-danger">{[keyIssue, labelIssue].filter(Boolean).join(" ")}</p>}
                    </div>
                  );
                })}
                <Button type="button" variant="secondary" size="sm" onClick={() => setForm((current) => ({ ...current, options: [...current.options, newOption()] }))}>
                  <Plus /> Add option
                </Button>
              </div>
            </FormField>
          )}

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="rounded-lg border border-line px-3 py-2">
              <Switch checked={form.filterable} onChange={(checked) => setForm((current) => ({ ...current, filterable: checked }))} label="Filterable" />
            </div>
            <div className="rounded-lg border border-line px-3 py-2">
              <Switch checked={form.variantAxis} onChange={(checked) => setForm((current) => ({ ...current, variantAxis: checked }))} label="Use for variants" />
            </div>
          </div>

          <FormField label="Status" error={fieldError("status")}>
            <Select value={form.status} onChange={(event) => setForm((current) => ({ ...current, status: event.target.value }))} aria-invalid={Boolean(fieldError("status"))}>
              <option value="active">Active</option>
              <option value="inactive">Inactive</option>
            </Select>
          </FormField>
        </form>
      </Sheet>

      <Dialog
        open={Boolean(archiving)}
        onClose={() => setArchiving(null)}
        title="Archive attribute?"
        description="Archived attributes are hidden from new variant setup."
        size="sm"
        footer={
          <>
            <Button variant="secondary" size="sm" onClick={() => setArchiving(null)} disabled={busy}>Cancel</Button>
            <Button variant="danger" size="sm" disabled={busy} onClick={() => void archive()}>{busy ? "Archiving…" : "Archive"}</Button>
          </>
        }
      >
        <p className="text-sm font-medium text-ink">{archiving?.label}</p>
      </Dialog>
    </>
  );
}
