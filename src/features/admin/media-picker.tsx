"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type ChangeEvent } from "react";
import { Check, FileVideo, ImageIcon, LoaderCircle, Search, Upload } from "lucide-react";
import { apiFetch, apiUpload } from "@/lib/api/client";
import { formatBytes } from "@/lib/format";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/overlay";
import { Input } from "@/components/ui/form";
import { Skeleton } from "@/components/ui/feedback";

/* eslint-disable react-hooks/set-state-in-effect */

export type MediaAsset = {
  id: string;
  secureUrl: string;
  originalFilename: string;
  resourceType: "image" | "video" | "raw";
  bytes: number;
  altText: string;
  tags: string[];
  uploadStatus: string;
  deletedAt: string | null;
  createdAt: string;
};

type MediaPickerProps = {
  open: boolean;
  onClose: () => void;
  onConfirm: (assets: MediaAsset[]) => void;
  selectedIds?: readonly string[];
  multiple?: boolean;
  kind?: "image" | "video" | "any";
};

export function MediaPicker({ open, onClose, onConfirm, selectedIds = [], multiple = true, kind = "any" }: MediaPickerProps) {
  const [assets, setAssets] = useState<MediaAsset[]>([]);
  const [selected, setSelected] = useState<string[]>([]);
  const [search, setSearch] = useState("");
  const [typeFilter, setTypeFilter] = useState<"any" | "image" | "video">(kind);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [uploading, setUploading] = useState(0);
  const [uploadError, setUploadError] = useState("");
  const fileRef = useRef<HTMLInputElement>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const result = await apiFetch<{ items: MediaAsset[] }>("/api/v1/admin/media?limit=100");
      setAssets(result.items.filter((item) => !item.deletedAt && item.uploadStatus !== "archived"));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not load the media library.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!open) return;
    setSelected([...selectedIds]);
    setSearch("");
    setTypeFilter(kind);
    setUploadError("");
    void load();
  }, [open, load, selectedIds, kind]);

  const visible = useMemo(() => assets.filter((asset) => {
    if (typeFilter !== "any" && asset.resourceType !== typeFilter) return false;
    const query = search.trim().toLowerCase();
    return !query || `${asset.originalFilename} ${asset.altText} ${asset.tags.join(" ")}`.toLowerCase().includes(query);
  }), [assets, typeFilter, search]);

  const chosen = useMemo(() => assets.filter((asset) => selected.includes(asset.id)), [assets, selected]);

  function toggle(id: string) {
    setSelected((current) => {
      if (multiple) return current.includes(id) ? current.filter((value) => value !== id) : [...current, id];
      return current[0] === id ? [] : [id];
    });
  }

  async function upload(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    setUploading(1);
    setUploadError("");
    try {
      const created = await apiUpload<MediaAsset>("/api/v1/admin/media", file, setUploading);
      setAssets((current) => [created, ...current]);
      setSelected((current) => multiple ? [...current, created.id] : [created.id]);
    } catch (cause) {
      setUploadError(cause instanceof Error ? cause.message : "Upload failed.");
    } finally {
      setUploading(0);
    }
  }

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title="Media library"
      description={multiple ? "Choose one or more assets. Uploads are stored in Cloudinary." : "Choose one asset. Uploads are stored in Cloudinary."}
      size="xl"
      footer={
        <>
          <span className="mr-auto text-xs text-muted">{selected.length} selected</span>
          <Button variant="secondary" size="sm" onClick={onClose}>Cancel</Button>
          <Button size="sm" disabled={selected.length === 0} onClick={() => onConfirm(chosen)}>Use selected</Button>
        </>
      }
    >
      <div className="space-y-4">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted" />
            <Input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search by filename, alt text or tag" className="h-9 pl-8" />
          </div>
          <div className="flex items-center gap-1 rounded-lg border border-line bg-surface-2 p-0.5">
            {(["any", "image", "video"] as const).map((value) => (
              <button key={value} type="button" onClick={() => setTypeFilter(value)}
                className={cn("rounded-md px-2.5 py-1.5 text-xs font-medium capitalize", typeFilter === value ? "bg-surface text-ink shadow-sm" : "text-muted hover:text-ink")}>
                {value}
              </button>
            ))}
          </div>
          <input ref={fileRef} type="file" accept={kind === "image" ? "image/jpeg,image/png,image/webp" : kind === "video" ? "video/mp4" : "image/jpeg,image/png,image/webp,video/mp4"} hidden onChange={(event) => void upload(event)} />
          <Button size="sm" onClick={() => fileRef.current?.click()} disabled={uploading > 0}>
            {uploading > 0 ? <LoaderCircle className="animate-spin" /> : <Upload />} {uploading > 0 ? `${uploading}%` : "Upload"}
          </Button>
        </div>

        {uploadError && <p role="alert" className="rounded-lg border border-danger/20 bg-danger-soft px-3 py-2 text-xs text-danger">{uploadError}</p>}
        {error && <p role="alert" className="rounded-lg border border-danger/20 bg-danger-soft px-3 py-2 text-xs text-danger">{error}</p>}

        {chosen.length > 0 && (
          <div className="flex flex-wrap gap-2 rounded-lg border border-brand/20 bg-brand-soft p-2">
            {chosen.map((asset) => (
              <div key={asset.id} className="flex items-center gap-2 rounded-md border border-line bg-surface px-2 py-1 text-xs">
                {asset.resourceType === "video" ? <FileVideo className="size-3.5 text-muted" /> : <img src={asset.secureUrl} alt="" className="size-6 rounded object-cover" />}
                <span className="max-w-40 truncate">{asset.originalFilename}</span>
                <button type="button" onClick={() => toggle(asset.id)} className="text-muted hover:text-danger" aria-label={`Remove ${asset.originalFilename}`}>×</button>
              </div>
            ))}
          </div>
        )}

        {loading && assets.length === 0 ? (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">{Array.from({ length: 8 }).map((_, index) => <Skeleton key={index} className="aspect-square" />)}</div>
        ) : visible.length === 0 ? (
          <div className="flex flex-col items-center gap-2 py-12 text-center text-sm text-muted"><ImageIcon className="size-7" /><p>No matching assets. Upload one to get started.</p></div>
        ) : (
          <div className="grid max-h-[48vh] grid-cols-2 gap-3 overflow-y-auto p-0.5 sm:grid-cols-4">
            {visible.map((asset) => {
              const isSelected = selected.includes(asset.id);
              return (
                <button key={asset.id} type="button" onClick={() => toggle(asset.id)} aria-pressed={isSelected}
                  className={cn("group relative overflow-hidden rounded-lg border text-left transition", isSelected ? "border-brand ring-2 ring-brand/20" : "border-line hover:border-brand")}>
                  <div className="relative aspect-square bg-surface-2">
                    {asset.resourceType === "video" ? <video src={asset.secureUrl} muted preload="metadata" className="size-full object-cover" /> : <img src={asset.secureUrl} alt={asset.altText || asset.originalFilename} className="size-full object-cover" />}
                    <span className="absolute left-1.5 top-1.5 rounded bg-slate-950/65 px-1.5 py-0.5 text-[10px] font-medium capitalize text-white">{asset.resourceType}</span>
                    {isSelected && <span className="absolute right-1.5 top-1.5 grid size-5 place-items-center rounded-full bg-brand text-white"><Check className="size-3" /></span>}
                  </div>
                  <div className="space-y-0.5 p-2">
                    <p className="truncate text-xs font-medium text-ink">{asset.originalFilename}</p>
                    <p className="text-[10px] text-muted">{formatBytes(asset.bytes)}</p>
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </div>
    </Dialog>
  );
}
