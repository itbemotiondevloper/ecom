"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { apiFetch } from "@/lib/api/client";

interface RoleChoice { id: string; name: string; status: string; isSystemRole: boolean; mayAssign?: boolean; }
interface InviteResult { user: { email: string; displayName: string }; invitation: { emailVerificationLink: string; passwordResetLink: string }; }

export function AdminInviteForm({ canAssignRoles }: { canAssignRoles: boolean }) {
  const router = useRouter();
  const [roles, setRoles] = useState<RoleChoice[]>([]);
  const [error, setError] = useState("");
  const [result, setResult] = useState<InviteResult | null>(null);
  const [saving, setSaving] = useState(false);
  useEffect(() => { if (canAssignRoles) void apiFetch<{ items: RoleChoice[] }>("/api/v1/admin/roles?limit=100").then((page) => setRoles(page.items.filter((role) => role.status === "active" && role.mayAssign))).catch((cause: unknown) => setError(cause instanceof Error ? cause.message : "Could not load available roles.")); }, [canAssignRoles]);
  const submit = async (form: HTMLFormElement) => {
    const data = new FormData(form); setSaving(true); setError(""); setResult(null);
    try {
      const response = await apiFetch<InviteResult>("/api/v1/admin/users", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email: data.get("email"), displayName: data.get("displayName"), roleIds: data.getAll("roleIds") }) });
      setResult(response); form.reset();
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Could not create this invitation."); }
    finally { setSaving(false); }
  };
  return <div className="max-w-3xl space-y-5">
    {error && <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800">{error}</p>}
    <form onSubmit={(event) => { event.preventDefault(); void submit(event.currentTarget); }} className="space-y-5 rounded-2xl border border-slate-200 bg-white p-6">
      <div><label htmlFor="displayName" className="text-sm font-medium">Full name</label><input id="displayName" name="displayName" required maxLength={120} className="mt-2 h-11 w-full rounded-xl border border-slate-200 px-3 text-sm" /></div>
      <div><label htmlFor="email" className="text-sm font-medium">Work email</label><input id="email" name="email" type="email" required maxLength={254} className="mt-2 h-11 w-full rounded-xl border border-slate-200 px-3 text-sm" /><p className="mt-1 text-xs text-slate-500">The email must be verified before this administrator can be activated.</p></div>
      {canAssignRoles && <fieldset><legend className="text-sm font-medium">Initial roles</legend><div className="mt-2 grid gap-2 sm:grid-cols-2">{roles.map((role) => <label key={role.id} className="flex items-center gap-3 rounded-xl border border-slate-200 p-3 text-sm"><input name="roleIds" type="checkbox" value={role.id} disabled={!role.mayAssign} />{role.name}{role.isSystemRole && <span className="ml-auto text-xs text-slate-400">Protected</span>}</label>)}</div></fieldset>}
      <button disabled={saving} className="rounded-xl bg-slate-950 px-4 py-2.5 text-sm font-medium text-white disabled:opacity-50">{saving ? "Creating invitation…" : "Create invitation"}</button>
    </form>
    {result && <section role="status" className="rounded-2xl border border-amber-200 bg-amber-50 p-5"><h2 className="font-semibold text-amber-950">Invitation created for {result.user.email}</h2><p className="mt-1 text-sm text-amber-900">Email delivery is not configured. Send both links through a secure channel. The administrator must verify their email and set a password, then you can activate their account.</p><label className="mt-4 block text-xs font-medium text-amber-950">Email verification link<input readOnly value={result.invitation.emailVerificationLink} onFocus={(event) => event.currentTarget.select()} className="mt-1 w-full rounded-lg border border-amber-200 bg-white p-2 text-xs" /></label><label className="mt-3 block text-xs font-medium text-amber-950">Password setup link<input readOnly value={result.invitation.passwordResetLink} onFocus={(event) => event.currentTarget.select()} className="mt-1 w-full rounded-lg border border-amber-200 bg-white p-2 text-xs" /></label><button onClick={() => router.push("/admin/users")} className="mt-4 rounded-lg bg-slate-950 px-3 py-2 text-xs font-medium text-white">Return to administrators</button></section>}
  </div>;
}
