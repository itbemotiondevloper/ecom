"use client";

import { useState, type FormEvent } from "react";
import { toast } from "sonner";
import { Shield, User } from "lucide-react";
import { apiFetch } from "@/lib/api/client";
import { Button } from "@/components/ui/button";
import { FormField, Input } from "@/components/ui/form";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";

export function ProfileClient({ uid, email, displayName: initialName, roleIds, isSuperAdmin, permissionCount }: {
  uid: string; email: string; displayName: string; roleIds: string[]; isSuperAdmin: boolean; permissionCount: number;
}) {
  const [displayName, setDisplayName] = useState(initialName);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function save(event: FormEvent) {
    event.preventDefault();
    if (!displayName.trim()) { setError("Display name is required."); return; }
    setBusy(true); setError("");
    try {
      await apiFetch(`/api/v1/admin/users/${uid}`, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ displayName: displayName.trim() }),
      });
      toast.success("Profile updated");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not save profile.");
    } finally { setBusy(false); }
  }

  return (
    <div className="grid max-w-3xl gap-5 md:grid-cols-[1fr_280px]">
      <form onSubmit={save} className="space-y-4">
        <Card>
          <CardHeader><div className="flex items-center gap-2"><User className="size-4 text-muted" /><CardTitle>Identity</CardTitle></div></CardHeader>
          <CardContent className="space-y-4">
            {error && <div role="alert" className="rounded-lg border border-danger/20 bg-danger-soft px-3 py-2 text-xs text-danger">{error}</div>}
            <FormField label="Display name" required hint="Shown in the admin shell and audit logs.">
              <Input value={displayName} onChange={(e) => setDisplayName(e.target.value)} required maxLength={120} />
            </FormField>
            <FormField label="Email address" hint="Immutable — contact a Super Admin to change it.">
              <Input value={email} disabled readOnly />
            </FormField>
            <div className="flex justify-end"><Button type="submit" size="sm" disabled={busy}>{busy ? "Saving…" : "Save changes"}</Button></div>
          </CardContent>
        </Card>
      </form>

      <div className="space-y-4">
        <Card>
          <CardHeader><div className="flex items-center gap-2"><Shield className="size-4 text-muted" /><CardTitle>Access</CardTitle></div></CardHeader>
          <CardContent className="space-y-3 text-sm">
            <div>
              <p className="text-[11px] font-medium uppercase tracking-wide text-muted mb-1.5">Roles</p>
              {roleIds.length === 0
                ? <p className="text-muted">No roles assigned</p>
                : <div className="flex flex-wrap gap-1.5">{roleIds.map((r) => <Badge key={r} variant={r === "super-admin" ? "brand" : "neutral"}>{r}</Badge>)}</div>}
            </div>
            <div className="border-t border-line pt-3">
              <p className="text-[11px] font-medium uppercase tracking-wide text-muted">Effective permissions</p>
              <p className="mt-1 text-xl font-semibold text-ink">{permissionCount}</p>
              {isSuperAdmin && <Badge variant="brand" className="mt-1">Super Admin — full access</Badge>}
            </div>
            <div className="border-t border-line pt-3">
              <p className="text-[11px] font-medium uppercase tracking-wide text-muted">User ID</p>
              <p className="mt-1 break-all font-mono text-[11px] text-muted">{uid}</p>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
