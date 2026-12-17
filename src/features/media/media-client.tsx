"use client";

import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { ChevronLeft, ChevronRight, Copy, Image as ImageIcon, Pencil, RefreshCw, Trash2, Upload, Video } from "lucide-react";
import { toast } from "sonner";
import { apiFetch } from "@/lib/api/client";
import { formatBytes, formatDate } from "@/lib/format";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { FormField, Input } from "@/components/ui/form";
import { Card } from "@/components/ui/card";
import { Dialog, DropdownMenu, MenuItem, Sheet } from "@/components/ui/overlay";
import { EmptyState, ErrorState, Skeleton } from "@/components/ui/feedback";

type Asset = { id: string; secureUrl: string; originalFilename: string; resourceType: string; bytes: number; altText: string; tags: string[]; uploadStatus: string; deletedAt: string | null; createdAt: string };

export function MediaClient({ canUpload, canUpdate, canDelete }: { canUpload: boolean; canUpdate: boolean; canDelete: boolean }) {
  const [items, setItems] = useState<Asset[]>([]);
  const [nextCursor, setNextCursor] = useState<string | undefined>();
  const [history, setHistory] = useState<(string | undefined)[]>([undefined]);
  const [pageIndex, setPageIndex] = useState(0);
  const [configured, setConfigured] = useState(true);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [reloadKey, setReloadKey] = useState(0);
  const [uploading, setUploading] = useState(false);
  const [editing, setEditing] = useState<Asset | null>(null);
  const [archiving, setArchiving] = useState<Asset | null>(null);
  const [form, setForm] = useState({ altText: "", tags: "" });
  const [busy, setBusy] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const load = useCallback(async (cursor?: string) => {
    if (!cursor) { setHistory([undefined]); setPageIndex(0); }
    setLoading(true); setError("");
    try {
      const params = new URLSearchParams({ limit: "24" });
      if (cursor) params.set("cursor", cursor);
      const result = await apiFetch<{ items: Asset[]; nextCursor: string | null; configuration: { configured: boolean } }>(`/api/v1/admin/media?${params.toString()}`);
      setItems(result.items); setNextCursor(result.nextCursor ?? undefined); setConfigured(result.configuration.configured);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not load media.");
    } finally { setLoading(false); }
  }, []);

  // Fetching a page is an external-system subscription, so state updates happen in the async callback.
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { void load(undefined); }, [load, reloadKey]);

  async function upload(file: File) {
    setUploading(true);
    try {
      const body = new FormData();
      body.append("file", file);
      await apiFetch("/api/v1/admin/media", { method: "POST", body });
      toast.success("Media uploaded");
      setReloadKey((value) => value + 1);
    } catch (cause) {
      toast.error(cause instanceof Error ? cause.message : "Upload failed.");
    } finally {
      setUploading(false);
      if (inputRef.current) inputRef.current.value = "";
    }
  }

  async function copy(url: string) {
    try { await navigator.clipboard.writeText(url); toast.success("URL copied"); }
    catch { toast.error("Could not copy the URL."); }
  }

  const openEdit = (asset: Asset) => { setForm({ altText: asset.altText, tags: asset.tags.join(", ") }); setEditing(asset); };

  async function save(event: FormEvent) {
    event.preventDefault();
    if (!editing) return;
    setBusy(true);
    try {
      await apiFetch(`/api/v1/admin/media/${editing.id}`, { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify({ altText: form.altText, tags: form.tags.split(",").map((value) => value.trim()).filter(Boolean) }) });
      toast.success("Media updated"); setEditing(null); setReloadKey((value) => value + 1);
    } catch (cause) {
      toast.error(cause instanceof Error ? cause.message : "The asset could not be updated.");
    } finally { setBusy(false); }
  }

  async function archive() {
    if (!archiving) return;
    setBusy(true);
    try {
      await apiFetch(`/api/v1/admin/media/${archiving.id}`, { method: "DELETE" });
      toast.success("Media archived"); setArchiving(null); setReloadKey((value) => value + 1);
    } catch (cause) {
      toast.error(cause instanceof Error ? cause.message : "The asset could not be archived.");
    } finally { setBusy(false); }
  }

  return (
    <>
      <Card>
        <div className="flex flex-col gap-2 border-b border-line p-3 sm:flex-row sm:items-center">
          <div className="flex-1">
            <p className="text-xs text-muted">{items.filter((item) => !item.deletedAt).length} assets on this page · signed server-side uploads</p>
          </div>
          <div className="flex items-center gap-2">
            <Button variant="ghost" size="icon-sm" aria-label="Refresh" onClick={() => setReloadKey((value) => value + 1)} disabled={loading}><RefreshCw className={loading ? "animate-spin" : undefined} /></Button>
            {canUpload && (
              <>
                <input ref={inputRef} type="file" accept="image/jpeg,image/png,image/webp,video/mp4" className="hidden" onChange={(event) => { const file = event.target.files?.[0]; if (file) void upload(file); }} />
                <Button size="sm" onClick={() => inputRef.current?.click()} disabled={uploading || !configured}><Upload /> {uploading ? "Uploading…" : "Upload media"}</Button>
              </>
            )}
          </div>
        </div>

        {!configured && (
          <div className="border-b border-warning/20 bg-warning-soft px-4 py-3 text-sm text-warning">
            Cloudinary is not configured. Add <code className="rounded bg-surface px-1 text-xs">CLOUDINARY_CLOUD_NAME</code>, <code className="rounded bg-surface px-1 text-xs">CLOUDINARY_API_KEY</code> and <code className="rounded bg-surface px-1 text-xs">CLOUDINARY_API_SECRET</code> to enable uploads.
          </div>
        )}

        {loading ? (
          <div className="grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">{Array.from({ length: 8 }).map((_, index) => <Skeleton key={index} className="h-48" />)}</div>
        ) : error ? <ErrorState description={error} onRetry={() => setReloadKey((value) => value + 1)} /> : items.length === 0 ? (
          <EmptyState icon={<ImageIcon className="size-5" />} title="No media yet" description="Upload JPG, PNG, WebP images or MP4 video up to 10 MB. Assets are stored in Cloudinary and catalogued here." action={canUpload && configured ? <Button size="sm" onClick={() => inputRef.current?.click()}><Upload /> Upload media</Button> : undefined} />
        ) : (
          <>
            <div className="grid gap-3 p-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
              {items.map((asset) => (
                <div key={asset.id} className="group overflow-hidden rounded-lg border border-line bg-surface">
                  <div className="relative aspect-[4/3] bg-surface-2">
                    {asset.resourceType === "video" ? (
                      <div className="grid h-full place-items-center text-muted"><Video className="size-8" /></div>
                    ) : (
                      // eslint-disable-next-line @next/next/no-img-element -- signed Cloudinary preview
                      <img src={asset.secureUrl} alt={asset.altText || asset.originalFilename} loading="lazy" className="h-full w-full object-cover" />
                    )}
                    {asset.deletedAt && <div className="absolute inset-0 grid place-items-center bg-slate-950/55 text-xs font-medium uppercase tracking-wide text-white">Archived</div>}
                    <div className="absolute right-1.5 top-1.5 opacity-0 transition-opacity group-hover:opacity-100">
                      <DropdownMenu trigger={<span className="grid size-7 place-items-center rounded-md bg-surface/95 text-ink shadow-sm">⋯</span>}>
                        {(close) => (
                          <>
                            <MenuItem onSelect={() => { close(); void copy(asset.secureUrl); }}><Copy className="size-4" /> Copy URL</MenuItem>
                            {canUpdate && <MenuItem onSelect={() => { close(); openEdit(asset); }} disabled={Boolean(asset.deletedAt)}><Pencil className="size-4" /> Edit details</MenuItem>}
                            {canDelete && <MenuItem variant="danger" onSelect={() => { close(); setArchiving(asset); }} disabled={Boolean(asset.deletedAt)}><Trash2 className="size-4" /> Archive</MenuItem>}
                          </>
                        )}
                      </DropdownMenu>
                    </div>
                  </div>
                  <div className="space-y-1 p-2.5">
                    <p className="truncate text-xs font-medium text-ink" title={asset.originalFilename}>{asset.originalFilename}</p>
                    <p className="truncate text-[11px] text-muted">{asset.altText || "No alt text"}</p>
                    <div className="flex items-center justify-between pt-0.5">
                      <span className="text-[11px] text-muted">{formatBytes(asset.bytes)}</span>
                      <Badge variant={asset.resourceType === "video" ? "info" : "neutral"}>{asset.resourceType}</Badge>
                    </div>
                    <p className="text-[10px] text-muted">{formatDate(asset.createdAt)}</p>
                  </div>
                </div>
              ))}
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line px-4 py-3">
              <p className="text-xs text-muted">Page {pageIndex + 1}</p>
              <div className="flex items-center gap-2">
                <Button variant="secondary" size="sm" disabled={pageIndex === 0 || loading} onClick={() => { const next = pageIndex - 1; setPageIndex(next); void load(history[next]); }}><ChevronLeft /> Previous</Button>
                <Button variant="secondary" size="sm" disabled={!nextCursor || loading} onClick={() => { const cursor = nextCursor; setHistory((current) => [...current.slice(0, pageIndex + 1), cursor]); setPageIndex((value) => value + 1); void load(cursor); }}>Next <ChevronRight /></Button>
              </div>
            </div>
          </>
        )}
      </Card>

      <Sheet open={Boolean(editing)} onClose={() => setEditing(null)} title="Edit media details" description={editing?.originalFilename} width="sm"
        footer={<><Button variant="secondary" size="sm" onClick={() => setEditing(null)} disabled={busy}>Cancel</Button><Button size="sm" onClick={(event) => void save(event)} disabled={busy}>{busy ? "Saving…" : "Save changes"}</Button></>}>
        <form onSubmit={save} className="space-y-4">
          <FormField label="Alt text" hint="Describe the image for accessibility and SEO."><Input value={form.altText} onChange={(event) => setForm((current) => ({ ...current, altText: event.target.value }))} /></FormField>
          <FormField label="Tags" hint="Comma separated."><Input value={form.tags} onChange={(event) => setForm((current) => ({ ...current, tags: event.target.value }))} /></FormField>
          {editing && (
            <div className="rounded-lg border border-line bg-surface-2 p-2">
              {/* eslint-disable-next-line @next/next/no-img-element -- signed Cloudinary preview */}
              <img src={editing.secureUrl} alt={editing.altText} className="max-h-48 w-full rounded object-contain" />
            </div>
          )}
        </form>
      </Sheet>

      <Dialog open={Boolean(archiving)} onClose={() => setArchiving(null)} title="Archive media asset?" description="The asset stays in Cloudinary for existing references but is hidden from the library." size="sm"
        footer={<><Button variant="secondary" size="sm" onClick={() => setArchiving(null)} disabled={busy}>Cancel</Button><Button variant="danger" size="sm" onClick={() => void archive()} disabled={busy}>{busy ? "Archiving…" : "Archive"}</Button></>}>
        <p className="text-sm text-ink-soft">{archiving?.originalFilename}</p>
      </Dialog>
    </>
  );
}
