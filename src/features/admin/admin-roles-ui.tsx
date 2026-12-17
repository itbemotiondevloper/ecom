"use client";

import { createColumnHelper, tableFeatures, useTable } from "@tanstack/react-table";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { apiFetch } from "@/lib/api/client";

interface RoleRow { id: string; name: string; slug: string; description: string; status: "active" | "inactive"; isSystemRole: boolean; version: number; permissionKeys: string[]; assignedAdminCount: number; updatedAt: string; mayEdit?: boolean; }
interface PageData { items: RoleRow[]; nextCursor: string | null; }
interface PermissionItem { key: string; module: string; implemented: boolean; sensitive: boolean; }
const features = tableFeatures({});
const helper = createColumnHelper<typeof features, RoleRow>();

export function AdminRolesTable({ initial }: { initial: PageData }) {
  const columns = useMemo(() => helper.columns([
    helper.accessor("name", { header: "Role", cell: ({ row }) => <div><Link href={`/admin/roles/${row.original.id}`} className="font-medium text-slate-900 hover:text-indigo-700">{row.original.name}</Link><p className="mt-0.5 text-xs text-slate-500">{row.original.description}</p></div> }),
    helper.accessor("status", { header: "Status", cell: ({ getValue }) => <span className="text-sm capitalize text-slate-700">{getValue()}</span> }),
    helper.accessor("isSystemRole", { header: "Type", cell: ({ getValue }) => <span className="rounded-full bg-slate-100 px-2 py-1 text-xs text-slate-700">{getValue() ? "System" : "Custom"}</span> }),
    helper.accessor("assignedAdminCount", { header: "Assigned admins" }),
    helper.accessor("updatedAt", { header: "Last updated", cell: ({ getValue }) => <span className="text-sm text-slate-600">{new Date(getValue()).toLocaleDateString()}</span> }),
  ]), []);
  const table = useTable({ features, columns, data: initial.items });
  return <div className="overflow-x-auto"><table className="w-full min-w-[700px] text-left"><thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">{table.getHeaderGroups().map((group) => <tr key={group.id}>{group.headers.map((header) => <th key={header.id} className="px-4 py-3 font-semibold">{header.isPlaceholder ? null : <table.FlexRender header={header} />}</th>)}</tr>)}</thead><tbody className="divide-y divide-slate-100">{table.getRowModel().rows.map((row) => <tr key={row.id}>{row.getAllCells().map((cell) => <td key={cell.id} className="px-4 py-4"><table.FlexRender cell={cell} /></td>)}</tr>)}</tbody></table>{initial.items.length === 0 && <p className="p-8 text-center text-sm text-slate-500">No role records have been provisioned.</p>}</div>;
}

export function AdminRoleEditor({ initial, canEdit, canArchive }: { initial?: RoleRow; canEdit: boolean; canArchive: boolean }) {
  const [permissions, setPermissions] = useState<PermissionItem[]>([]);
  const [selected, setSelected] = useState<string[]>(initial?.permissionKeys ?? []);
  const [name, setName] = useState(initial?.name ?? "");
  const [description, setDescription] = useState(initial?.description ?? "");
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [saving, setSaving] = useState(false);
  const inaccessible = initial?.permissionKeys.some((permission) => !permissions.some((item) => item.key === permission)) ?? false;
  const locked = !canEdit || Boolean(initial?.isSystemRole) || inaccessible;
  const availableModules = [...new Set(permissions.map((permission) => permission.module))];
  const toggle = (key: string, checked: boolean) => setSelected((current) => checked ? [...new Set([...current, key])] : current.filter((item) => item !== key));
  const submit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault(); setSaving(true); setError(""); setMessage("");
    try {
      const input = { name, description, permissionKeys: selected };
      if (initial) await apiFetch(`/api/v1/admin/roles/${initial.id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...input, version: initial.version }) });
      else await apiFetch("/api/v1/admin/roles", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(input) });
      setMessage("Role saved successfully.");
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Could not save role."); }
    finally { setSaving(false); }
  };
  const archive = async () => {
    if (!initial || !window.confirm(`Archive the ${initial.name} role?`)) return;
    setSaving(true); setError("");
    try { await apiFetch(`/api/v1/admin/roles/${initial.id}/archive`, { method: "POST" }); setMessage("Role archived. It can no longer grant permissions."); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "Could not archive role."); }
    finally { setSaving(false); }
  };

  // Permissions are fetched from the server catalogue; no role definitions are supplied by the UI.
  useEffect(() => { void apiFetch<PermissionItem[]>("/api/v1/admin/permissions").then(setPermissions).catch((cause: unknown) => setError(cause instanceof Error ? cause.message : "Could not load permissions.")); }, []);

  return <form onSubmit={submit} className="space-y-5">
    {error && <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800">{error}</p>}{message && <p role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">{message}</p>}
    {locked && <p className="rounded-xl border border-indigo-100 bg-indigo-50 p-4 text-sm text-indigo-900">{initial?.isSystemRole ? "Protected system roles cannot be edited." : inaccessible ? "This role includes permissions outside your delegation scope, so it is read-only for this account." : "You do not have permission to edit roles."}</p>}
    <fieldset disabled={locked} className="space-y-4 rounded-2xl border border-slate-200 bg-white p-6 disabled:opacity-75"><div><label htmlFor="roleName" className="text-sm font-medium">Role name</label><input id="roleName" required minLength={2} maxLength={80} value={name} onChange={(event) => setName(event.target.value)} className="mt-2 h-11 w-full rounded-xl border border-slate-200 px-3 text-sm" /></div><div><label htmlFor="roleDescription" className="text-sm font-medium">Description</label><textarea id="roleDescription" maxLength={500} rows={3} value={description} onChange={(event) => setDescription(event.target.value)} className="mt-2 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm" /></div><div className="flex items-center justify-between border-t border-slate-100 pt-4"><h2 className="font-semibold">Permissions</h2><span className="text-xs text-slate-500">{selected.length} selected</span></div>{permissions.length === 0 ? <p className="text-sm text-slate-500">Loading authorized permissions…</p> : availableModules.map((module) => { const modulePermissions = permissions.filter((item) => item.module === module); const allSelected = modulePermissions.every((item) => selected.includes(item.key)); return <fieldset key={module} className="rounded-xl border border-slate-100 p-4"><legend className="px-1 text-sm font-semibold capitalize">{module.replaceAll("_", " ")}</legend><label className="mb-3 flex items-center gap-2 text-xs font-medium text-indigo-700"><input type="checkbox" checked={allSelected} onChange={(event) => { for (const permission of modulePermissions) toggle(permission.key, event.target.checked); }} />Select all authorized permissions in this module</label><div className="grid gap-2 sm:grid-cols-2">{modulePermissions.map((item) => <label key={item.key} className="flex items-start gap-2 rounded-lg bg-slate-50 p-2.5 text-xs"><input type="checkbox" checked={selected.includes(item.key)} onChange={(event) => toggle(item.key, event.target.checked)} /><span><span className="font-medium text-slate-800">{item.key}</span><span className="mt-0.5 block text-slate-500">{item.implemented ? "Available now" : "Planned module"}{item.sensitive ? " · Sensitive permission" : ""}</span></span></label>)}</div></fieldset>; })}</fieldset>
    <div className="flex flex-wrap gap-3"><button disabled={locked || saving || permissions.length === 0} className="rounded-xl bg-slate-950 px-4 py-2.5 text-sm font-medium text-white disabled:opacity-40">{saving ? "Saving…" : initial ? "Save role" : "Create role"}</button>{initial && canArchive && !initial.isSystemRole && initial.status === "active" && initial.assignedAdminCount === 0 && <button type="button" disabled={saving} onClick={() => void archive()} className="rounded-xl border border-rose-200 px-4 py-2.5 text-sm font-medium text-rose-700">Archive role</button>}</div>
  </form>;
}
