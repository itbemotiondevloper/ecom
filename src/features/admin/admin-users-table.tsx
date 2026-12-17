"use client";

import { createColumnHelper, tableFeatures, useTable } from "@tanstack/react-table";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { apiFetch } from "@/lib/api/client";

export interface AdminUserRow {
  id: string; email: string; displayName: string; phoneNumber: string | null;
  status: "invited" | "active" | "suspended" | "disabled"; roles: { id: string; name: string }[];
  roleIds: string[]; lastLoginAt: string | null; createdAt: string;
}
interface RoleChoice { id: string; name: string; status: string; isSystemRole: boolean; mayAssign?: boolean; }
interface PageData { items: AdminUserRow[]; nextCursor: string | null; }
const features = tableFeatures({});
const columnsHelper = createColumnHelper<typeof features, AdminUserRow>();
const dateLabel = (value: string | null) => value ? new Date(value).toLocaleDateString() : "Never";

export function AdminUsersTable({ initial, canInvite, canAssignRoles, canSuspend, canRevokeSessions }: { initial: PageData; canInvite: boolean; canAssignRoles: boolean; canSuspend: boolean; canRevokeSessions: boolean }) {
  const [items, setItems] = useState(initial.items);
  const [nextCursor, setNextCursor] = useState(initial.nextCursor);
  const [filter, setFilter] = useState("");
  const [status, setStatus] = useState("");
  const [createdFrom, setCreatedFrom] = useState("");
  const [createdTo, setCreatedTo] = useState("");
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [busyId, setBusyId] = useState("");
  const [roleTarget, setRoleTarget] = useState<AdminUserRow | null>(null);
  const [roleChoices, setRoleChoices] = useState<RoleChoice[]>([]);
  const [selectedRoles, setSelectedRoles] = useState<string[]>([]);
  const [inviteLinks, setInviteLinks] = useState<{ emailVerificationLink: string; passwordResetLink: string } | null>(null);

  useEffect(() => {
    if (!canAssignRoles) return;
    void apiFetch<{ items: RoleChoice[] }>("/api/v1/admin/roles?limit=100").then((page) => setRoleChoices(page.items.filter((role) => role.status === "active" && role.mayAssign))).catch(() => setRoleChoices([]));
  }, [canAssignRoles]);

  const load = async (cursor?: string, append = false) => {
    setError("");
    const params = new URLSearchParams({ limit: "25" });
    if (cursor) params.set("cursor", cursor);
    if (filter.trim()) params.set("email", filter.trim());
    if (status) params.set("status", status);
    if (createdFrom) params.set("from", new Date(`${createdFrom}T00:00:00.000Z`).toISOString());
    if (createdTo) params.set("to", new Date(`${createdTo}T23:59:59.999Z`).toISOString());
    try {
      const page = await apiFetch<PageData>(`/api/v1/admin/users?${params}`);
      setItems((current) => append ? [...current, ...page.items] : page.items);
      setNextCursor(page.nextCursor);
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Could not load administrators."); }
  };

  const updateStatus = async (user: AdminUserRow, next: AdminUserRow["status"]) => {
    if (!window.confirm(`Change ${user.displayName}'s access to ${next}? Existing sessions will be invalidated.`)) return;
    setBusyId(user.id); setError(""); setMessage("");
    try {
      const updated = await apiFetch<AdminUserRow>(`/api/v1/admin/users/${user.id}/status`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ status: next }) });
      setItems((current) => current.map((item) => item.id === user.id ? { ...item, ...updated } : item));
      setMessage(`Updated access for ${user.email}.`);
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Could not update administrator status."); }
    finally { setBusyId(""); }
  };

  const revokeSessions = async (user: AdminUserRow) => {
    if (!window.confirm(`Revoke all active administrator sessions for ${user.email}?`)) return;
    setBusyId(user.id); setError(""); setMessage("");
    try { await apiFetch(`/api/v1/admin/users/${user.id}/revoke-sessions`, { method: "POST" }); setMessage(`Revoked active sessions for ${user.email}.`); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "Could not revoke sessions."); }
    finally { setBusyId(""); }
  };

  const openRoles = async (user: AdminUserRow) => {
    setError("");
    try {
      setSelectedRoles(user.roleIds);
      setRoleTarget(user);
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Could not load roles."); }
  };

  const saveRoles = async () => {
    if (!roleTarget) return;
    setBusyId(roleTarget.id); setError(""); setMessage("");
    try {
      const updated = await apiFetch<AdminUserRow>(`/api/v1/admin/users/${roleTarget.id}/roles`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ roleIds: selectedRoles }) });
      setItems((current) => current.map((item) => item.id === roleTarget.id ? { ...item, ...updated } : item));
      setMessage(`Updated roles for ${roleTarget.email}.`); setRoleTarget(null);
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Could not update roles."); }
    finally { setBusyId(""); }
  };

  const columns = useMemo(() => columnsHelper.columns([
    columnsHelper.accessor("displayName", { header: "Administrator", cell: ({ row }) => <div><Link href={`/admin/users/${row.original.id}`} className="font-medium text-slate-900 hover:text-indigo-700">{row.original.displayName}</Link><p className="mt-0.5 text-xs text-slate-500">{row.original.email}</p></div> }),
    columnsHelper.accessor("roles", { header: "Roles", cell: ({ getValue }) => <div className="flex flex-wrap gap-1">{getValue().length ? getValue().map((role) => <span key={role.id} className="rounded-full bg-slate-100 px-2 py-1 text-xs text-slate-700">{role.name}</span>) : <span className="text-xs text-slate-400">No roles</span>}</div> }),
    columnsHelper.accessor("status", { header: "Status", cell: ({ getValue }) => <span className={`rounded-full px-2.5 py-1 text-xs font-medium capitalize ${getValue() === "active" ? "bg-emerald-50 text-emerald-700" : "bg-amber-50 text-amber-700"}`}>{getValue()}</span> }),
    columnsHelper.accessor("lastLoginAt", { header: "Last login", cell: ({ getValue }) => <span className="text-sm text-slate-600">{dateLabel(getValue())}</span> }),
    columnsHelper.accessor("createdAt", { header: "Created", cell: ({ getValue }) => <span className="text-sm text-slate-600">{dateLabel(getValue())}</span> }),
    columnsHelper.display({ id: "actions", header: "Actions", cell: ({ row }) => <div className="flex flex-wrap gap-2"><Link href={`/admin/users/${row.original.id}`} className="text-xs font-medium text-indigo-700 hover:underline">Edit</Link>{canAssignRoles && <button disabled={busyId === row.original.id} onClick={() => void openRoles(row.original)} className="text-xs font-medium text-indigo-700 hover:underline disabled:opacity-50">Roles</button>}{row.original.status === "active" && canSuspend ? <button disabled={busyId === row.original.id} onClick={() => void updateStatus(row.original, "suspended")} className="text-xs font-medium text-rose-700 hover:underline disabled:opacity-50">Suspend</button> : row.original.status !== "active" && row.original.status !== "disabled" && <button disabled={busyId === row.original.id} onClick={() => void updateStatus(row.original, "active")} className="text-xs font-medium text-emerald-700 hover:underline disabled:opacity-50">Activate</button>}{canRevokeSessions && <button disabled={busyId === row.original.id} onClick={() => void revokeSessions(row.original)} className="text-xs font-medium text-slate-600 hover:underline disabled:opacity-50">Revoke sessions</button>}</div> }),
  ]), [busyId, canAssignRoles, canSuspend, canRevokeSessions]);
  const table = useTable({ features, columns, data: items });

  const invite = async (form: HTMLFormElement) => {
    const data = new FormData(form);
    setError(""); setMessage(""); setInviteLinks(null);
    try {
      const result = await apiFetch<{ user: AdminUserRow; invitation: { emailVerificationLink: string; passwordResetLink: string } }>("/api/v1/admin/users", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email: data.get("email"), displayName: data.get("displayName"), roleIds: data.getAll("roleIds") }) });
      setItems((current) => [result.user, ...current]); setInviteLinks(result.invitation); setMessage(`Invitation created for ${result.user.email}. Provide both account links to the new administrator securely.`); form.reset();
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Could not invite administrator."); }
  };

  return <div className="space-y-6">
    {error && <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800">{error}</p>}{message && <p role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">{message}</p>}
    {inviteLinks && <section className="rounded-2xl border border-amber-200 bg-amber-50 p-5 text-sm"><h2 className="font-semibold text-amber-950">One-time invitation links</h2><p className="mt-1 text-amber-900">Send both links using a secure channel. The user must verify their email and set a password before you activate the account.</p><div className="mt-4 grid gap-3"><label className="block text-xs font-medium text-amber-950">Email verification link<input readOnly value={inviteLinks.emailVerificationLink} onFocus={(event) => event.currentTarget.select()} className="mt-1 w-full rounded-lg border border-amber-200 bg-white p-2 text-xs text-slate-700" /></label><label className="block text-xs font-medium text-amber-950">Password setup link<input readOnly value={inviteLinks.passwordResetLink} onFocus={(event) => event.currentTarget.select()} className="mt-1 w-full rounded-lg border border-amber-200 bg-white p-2 text-xs text-slate-700" /></label></div><button onClick={() => setInviteLinks(null)} className="mt-3 text-xs font-semibold text-amber-950 underline">Hide links</button></section>}
    {canInvite && <section className="rounded-2xl border border-slate-200 bg-white p-5"><h2 className="font-semibold">Invite an administrator</h2><p className="mt-1 text-sm text-slate-500">Creates a Firebase Auth identity and an invited Firestore profile. Email delivery is not configured.</p><form onSubmit={(event) => { event.preventDefault(); void invite(event.currentTarget); }} className="mt-4 grid gap-3 md:grid-cols-[1fr_1fr_auto]" aria-label="Invite administrator"><input required type="text" name="displayName" maxLength={120} placeholder="Full name" className="h-11 rounded-xl border border-slate-200 px-3 text-sm" /><input required type="email" name="email" maxLength={254} placeholder="Email address" className="h-11 rounded-xl border border-slate-200 px-3 text-sm" /><button className="h-11 rounded-xl bg-slate-950 px-4 text-sm font-medium text-white hover:bg-indigo-700">Create invite</button>{canAssignRoles && <div className="md:col-span-3"><details><summary className="cursor-pointer text-xs font-medium text-slate-500">Assign roles</summary><div className="mt-2 flex flex-wrap gap-3">{roleChoices.map((role) => <label key={role.id} className="flex items-center gap-2 text-xs text-slate-700"><input type="checkbox" name="roleIds" value={role.id} disabled={!role.mayAssign} />{role.name}</label>)}</div><p className="mt-2 text-xs text-slate-400">Only roles your administrator may delegate are available.</p></details></div>}</form>
    </section>}
    <section className="rounded-2xl border border-slate-200 bg-white"><div className="flex flex-col gap-3 border-b border-slate-100 p-4 sm:flex-row sm:items-center sm:flex-wrap"><div className="mr-auto"><h2 className="font-semibold">Administrators</h2><p className="mt-1 text-xs text-slate-500">Active, invited and suspended accounts</p></div><input value={filter} onChange={(event) => setFilter(event.target.value)} placeholder="Exact email" aria-label="Filter by exact email" className="h-10 rounded-lg border border-slate-200 px-3 text-sm" /><select aria-label="Filter by status" value={status} onChange={(event) => setStatus(event.target.value)} className="h-10 rounded-lg border border-slate-200 px-3 text-sm"><option value="">All statuses</option><option value="active">Active</option><option value="invited">Invited</option><option value="suspended">Suspended</option><option value="disabled">Disabled</option></select><label className="text-xs text-slate-500">Created from<input aria-label="Created from" type="date" value={createdFrom} onChange={(event) => setCreatedFrom(event.target.value)} className="ml-2 h-10 rounded-lg border border-slate-200 px-2 text-sm" /></label><label className="text-xs text-slate-500">to<input aria-label="Created to" type="date" value={createdTo} onChange={(event) => setCreatedTo(event.target.value)} className="ml-2 h-10 rounded-lg border border-slate-200 px-2 text-sm" /></label><button onClick={() => void load()} className="h-10 rounded-lg border border-slate-200 px-3 text-sm font-medium">Apply filters</button></div>
      <div className="overflow-x-auto"><table className="w-full min-w-[960px] text-left"><thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">{table.getHeaderGroups().map((group) => <tr key={group.id}>{group.headers.map((header) => <th key={header.id} className="px-4 py-3 font-semibold">{header.isPlaceholder ? null : <table.FlexRender header={header} />}</th>)}</tr>)}</thead><tbody className="divide-y divide-slate-100">{table.getRowModel().rows.map((row) => <tr key={row.id} className="align-top hover:bg-slate-50/50">{row.getAllCells().map((cell) => <td key={cell.id} className="px-4 py-4"><table.FlexRender cell={cell} /></td>)}</tr>)}</tbody></table></div>
      {items.length === 0 && <p className="px-6 py-12 text-center text-sm text-slate-500">No administrators match this query.</p>}
      <div className="flex items-center justify-between border-t border-slate-100 px-4 py-3"><p className="text-xs text-slate-500">Showing {items.length} administrator{items.length === 1 ? "" : "s"}</p><button disabled={!nextCursor} onClick={() => void load(nextCursor ?? undefined, true)} className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-medium disabled:opacity-40">Load next page</button></div>
    </section>
    {roleTarget && <div role="dialog" aria-modal="true" aria-labelledby="role-dialog-title" className="fixed inset-0 z-50 grid place-items-center bg-slate-950/40 p-4"><div className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-xl"><h2 id="role-dialog-title" className="text-lg font-semibold">Assign roles</h2><p className="mt-1 text-sm text-slate-500">{roleTarget.email}</p><div className="mt-5 max-h-72 space-y-2 overflow-auto">{roleChoices.map((role) => <label key={role.id} className="flex items-center gap-3 rounded-lg border border-slate-100 p-3 text-sm"><input type="checkbox" checked={selectedRoles.includes(role.id)} disabled={!role.mayAssign} onChange={(event) => setSelectedRoles((current) => event.target.checked ? [...current, role.id] : current.filter((id) => id !== role.id))} />{role.name}{role.isSystemRole && <span className="ml-auto text-xs text-slate-400">Protected system role</span>}</label>)}</div><div className="mt-6 flex justify-end gap-2"><button onClick={() => setRoleTarget(null)} className="rounded-lg border border-slate-200 px-4 py-2 text-sm">Cancel</button><button disabled={busyId === roleTarget.id} onClick={() => void saveRoles()} className="rounded-lg bg-slate-950 px-4 py-2 text-sm font-medium text-white">Save roles</button></div></div></div>}
  </div>;
}
