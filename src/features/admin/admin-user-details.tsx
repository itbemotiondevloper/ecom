"use client";

import Link from "next/link";
import { useState } from "react";
import { apiFetch } from "@/lib/api/client";

interface AdminDetail { id: string; email: string; emailVerified: boolean; displayName: string; phoneNumber: string | null; status: "invited" | "active" | "suspended" | "disabled"; roles: { id: string; name: string }[]; lastLoginAt: string | null; createdAt: string; }

export function AdminUserDetails({ initial, canUpdate, canSuspend, canRevoke }: { initial: AdminDetail; canUpdate: boolean; canSuspend: boolean; canRevoke: boolean }) {
  const [user, setUser] = useState(initial);
  const [displayName, setDisplayName] = useState(initial.displayName);
  const [phoneNumber, setPhoneNumber] = useState(initial.phoneNumber ?? "");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const save = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault(); setSaving(true); setError(""); setMessage("");
    try { const updated = await apiFetch<AdminDetail>(`/api/v1/admin/users/${user.id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ displayName, ...(phoneNumber ? { phoneNumber } : {}) }) }); setUser({ ...user, ...updated }); setMessage("Administrator details saved."); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "Could not save administrator details."); }
    finally { setSaving(false); }
  };
  const setStatus = async (status: AdminDetail["status"]) => {
    if (!window.confirm(`Change this account to ${status}? Existing sessions will be invalidated.`)) return;
    setSaving(true); setError(""); setMessage("");
    try { const updated = await apiFetch<AdminDetail>(`/api/v1/admin/users/${user.id}/status`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ status }) }); setUser({ ...user, ...updated }); setMessage(`Administrator is now ${status}.`); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "Could not change administrator access."); }
    finally { setSaving(false); }
  };
  const revoke = async () => {
    if (!window.confirm("Revoke all active sessions for this administrator?")) return;
    setSaving(true); setError(""); setMessage("");
    try { await apiFetch(`/api/v1/admin/users/${user.id}/revoke-sessions`, { method: "POST" }); setMessage("All active sessions were revoked."); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "Could not revoke sessions."); }
    finally { setSaving(false); }
  };
  return <div className="max-w-3xl space-y-5">
    {error && <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800">{error}</p>}{message && <p role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">{message}</p>}
    <section className="rounded-2xl border border-slate-200 bg-white p-6"><dl className="grid gap-4 sm:grid-cols-2"><div><dt className="text-xs uppercase tracking-wide text-slate-500">Email</dt><dd className="mt-1 text-sm font-medium">{user.email}</dd></div><div><dt className="text-xs uppercase tracking-wide text-slate-500">Email verification</dt><dd className="mt-1 text-sm font-medium">{user.emailVerified ? "Verified" : "Not verified"}</dd></div><div><dt className="text-xs uppercase tracking-wide text-slate-500">Status</dt><dd className="mt-1 text-sm font-medium capitalize">{user.status}</dd></div><div><dt className="text-xs uppercase tracking-wide text-slate-500">Last login</dt><dd className="mt-1 text-sm font-medium">{user.lastLoginAt ? new Date(user.lastLoginAt).toLocaleString() : "Never"}</dd></div><div><dt className="text-xs uppercase tracking-wide text-slate-500">Roles</dt><dd className="mt-1 text-sm font-medium">{user.roles.map((role) => role.name).join(", ") || "No roles"}</dd></div></dl></section>
    {canUpdate && <form onSubmit={save} className="space-y-4 rounded-2xl border border-slate-200 bg-white p-6"><h2 className="font-semibold">Profile details</h2><div><label htmlFor="displayName" className="text-sm font-medium">Display name</label><input id="displayName" required maxLength={120} value={displayName} onChange={(event) => setDisplayName(event.target.value)} className="mt-2 h-11 w-full rounded-xl border border-slate-200 px-3 text-sm" /></div><div><label htmlFor="phone" className="text-sm font-medium">Phone number</label><input id="phone" maxLength={32} value={phoneNumber} onChange={(event) => setPhoneNumber(event.target.value)} className="mt-2 h-11 w-full rounded-xl border border-slate-200 px-3 text-sm" /></div><button disabled={saving} className="rounded-xl bg-slate-950 px-4 py-2.5 text-sm font-medium text-white disabled:opacity-50">Save changes</button></form>}
    <section className="flex flex-wrap gap-3 rounded-2xl border border-slate-200 bg-white p-5"><h2 className="sr-only">Security actions</h2>{canSuspend && user.status === "active" && <button disabled={saving} onClick={() => void setStatus("suspended")} className="rounded-xl border border-rose-200 px-4 py-2.5 text-sm font-medium text-rose-700">Suspend access</button>}{canUpdate && user.status !== "active" && user.status !== "disabled" && <button disabled={saving || !user.emailVerified} onClick={() => void setStatus("active")} className="rounded-xl bg-emerald-700 px-4 py-2.5 text-sm font-medium text-white disabled:opacity-50">Activate account</button>}{canSuspend && user.status !== "disabled" && user.status !== "active" && <button disabled={saving} onClick={() => void setStatus("disabled")} className="rounded-xl border border-rose-200 px-4 py-2.5 text-sm font-medium text-rose-700">Disable access</button>}{canRevoke && <button disabled={saving} onClick={() => void revoke()} className="rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-medium text-slate-700">Revoke all sessions</button>}</section>
    <Link href="/admin/users" className="inline-flex text-sm font-medium text-indigo-700 hover:underline">Back to administrators</Link>
  </div>;
}
