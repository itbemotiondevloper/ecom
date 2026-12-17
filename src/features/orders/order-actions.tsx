"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Ban, Check, StickyNote } from "lucide-react";
import { toast } from "sonner";
import { apiFetch } from "@/lib/api/client";
import { Button } from "@/components/ui/button";
import { Label, Select, Textarea } from "@/components/ui/form";
import { Dialog } from "@/components/ui/overlay";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

const transitions: Record<string, string[]> = {
  pending: ["confirmed", "cancelled"],
  confirmed: ["processing", "cancelled"],
  processing: ["partially_fulfilled", "fulfilled", "cancelled"],
  partially_fulfilled: ["fulfilled", "cancelled"],
  fulfilled: ["completed"],
  completed: [],
  cancelled: [],
};

export function OrderActions({ orderId, status, canUpdate, canCancel }: { orderId: string; status: string; canUpdate: boolean; canCancel: boolean }) {
  const router = useRouter();
  const [nextStatus, setNextStatus] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [cancelOpen, setCancelOpen] = useState(false);
  const [reason, setReason] = useState("");
  const options = (transitions[status] ?? []).filter((value) => value !== "cancelled");

  async function updateStatus() {
    if (!nextStatus) return;
    setBusy(true);
    try {
      await apiFetch(`/api/v1/admin/orders/${orderId}/status`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ status: nextStatus, note }) });
      toast.success("Order status updated");
      setNextStatus(""); setNote(""); router.refresh();
    } catch (cause) {
      toast.error(cause instanceof Error ? cause.message : "The status could not be updated.");
    } finally { setBusy(false); }
  }

  async function cancelOrder() {
    setBusy(true);
    try {
      await apiFetch(`/api/v1/admin/orders/${orderId}/cancel`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ reason }) });
      toast.success("Order cancelled");
      setCancelOpen(false); setReason(""); router.refresh();
    } catch (cause) {
      toast.error(cause instanceof Error ? cause.message : "The order could not be cancelled.");
    } finally { setBusy(false); }
  }

  async function addNote() {
    if (!note.trim()) return;
    setBusy(true);
    try {
      await apiFetch(`/api/v1/admin/orders/${orderId}/notes`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ note }) });
      toast.success("Internal note added");
      setNote(""); router.refresh();
    } catch (cause) {
      toast.error(cause instanceof Error ? cause.message : "The note could not be saved.");
    } finally { setBusy(false); }
  }

  if (!canUpdate && !canCancel) return <Card><CardHeader><CardTitle>Order actions</CardTitle></CardHeader><CardContent><p className="text-sm text-muted">You have read-only access to orders.</p></CardContent></Card>;

  return (
    <Card>
      <CardHeader><div><CardTitle>Order actions</CardTitle><p className="text-xs text-muted">Status changes are recorded in the order timeline.</p></div></CardHeader>
      <CardContent className="space-y-4">
        {canUpdate && options.length > 0 && (
          <div className="space-y-2">
            <Label htmlFor="next-status">Move to next status</Label>
            <Select id="next-status" value={nextStatus} onChange={(event) => setNextStatus(event.target.value)}>
              <option value="">Select a status…</option>
              {options.map((value) => <option key={value} value={value}>{value.replaceAll("_", " ")}</option>)}
            </Select>
            <Textarea value={note} onChange={(event) => setNote(event.target.value)} placeholder="Optional note for this status change" rows={2} />
            <Button size="sm" onClick={() => void updateStatus()} disabled={!nextStatus || busy}><Check /> Update status</Button>
          </div>
        )}
        {canUpdate && (
          <div className="space-y-2 border-t border-line pt-4">
            <Label htmlFor="order-note">Internal note</Label>
            <Textarea id="order-note" value={note} onChange={(event) => setNote(event.target.value)} placeholder="Add context for other administrators" rows={2} />
            <Button size="sm" variant="secondary" onClick={() => void addNote()} disabled={!note.trim() || busy}><StickyNote /> Add note</Button>
          </div>
        )}
        {canCancel && transitions[status]?.includes("cancelled") && (
          <div className="border-t border-line pt-4">
            <Button size="sm" variant="danger-ghost" onClick={() => setCancelOpen(true)}><Ban /> Cancel order</Button>
          </div>
        )}
      </CardContent>

      <Dialog open={cancelOpen} onClose={() => setCancelOpen(false)} title="Cancel this order?" description="Cancelling is permanent and recorded in the order timeline." size="sm"
        footer={<><Button variant="secondary" size="sm" onClick={() => setCancelOpen(false)} disabled={busy}>Keep order</Button><Button variant="danger" size="sm" onClick={() => void cancelOrder()} disabled={busy || reason.trim().length < 3}>{busy ? "Cancelling…" : "Cancel order"}</Button></>}>
        <div className="space-y-2">
          <Label htmlFor="cancel-reason">Reason</Label>
          <Textarea id="cancel-reason" value={reason} onChange={(event) => setReason(event.target.value)} placeholder="Why is this order being cancelled?" rows={3} />
          <p className="text-xs text-muted">A reason of at least 3 characters is required.</p>
        </div>
      </Dialog>
    </Card>
  );
}
