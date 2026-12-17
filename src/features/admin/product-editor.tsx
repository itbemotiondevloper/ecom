"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useState, type DragEvent, type FormEvent } from "react";
import { Archive, ExternalLink, GripVertical, ImagePlus, LoaderCircle, Plus, RotateCcw, Save, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { apiFetch } from "@/lib/api/client";
import { formatCurrency, formatDate } from "@/lib/format";
import { cn } from "@/lib/utils";
import { Badge, StatusBadge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { FormField, Input, Select, Switch, Textarea } from "@/components/ui/form";
import { Dialog, Sheet } from "@/components/ui/overlay";
import { Spinner } from "@/components/ui/feedback";
import { CategoryTreePicker, type CategoryOption } from "@/features/admin/category-tree-picker";
import { EntityMultiSelect, type EntityOption } from "@/features/admin/entity-multi-select";
import { MediaPicker, type MediaAsset } from "@/features/admin/media-picker";
import { RichTextEditor } from "@/features/admin/rich-text-editor";

type MediaRef = { assetId: string; role: "image" | "video"; altText: string; url?: string | null };
type Dimensions = { length: number; width: number; height: number };
type AttributeValue = string | number | boolean | string[];
type VariantAttribute = { attributeId: string; valueKey: string; label: string };
type InventoryRow = { id: string; warehouseId: string; variantId: string; onHandQuantity: number; reservedQuantity: number; availableQuantity: number; lowStockThreshold: number; updatedAt: string | null };
type Variant = {
  id: string; sku: string; barcode: string | null; attributes: VariantAttribute[]; mrpMinor: number; sellingPriceMinor: number;
  costPriceMinor: number | null; currency: string; media: MediaRef[]; imageUrl: string | null; weightGrams: number | null;
  dimensionsMm: Dimensions | null; status: string; inventory: InventoryRow[]; createdAt: string | null; updatedAt: string | null;
};
type ProductDetail = {
  id: string; name: string; slug: string; shortDescription: string; description: string; categoryIds: string[];
  brandId: string | null; collectionIds: string[]; tags: string[]; specifications: Record<string, AttributeValue>;
  attributes: Record<string, AttributeValue>; media: MediaRef[]; thumbnailAssetId: string | null; seo: { title?: string; description?: string; canonicalUrl?: string; ogImageUrl?: string; noIndex: boolean };
  featured: boolean; publicationStatus: string; relatedProductIds: string[]; requiresShipping: boolean; weightGrams: number | null;
  dimensionsMm: Dimensions | null; taxCode: string | null; variants: Variant[]; defaultVariant: Variant | null; inventory: InventoryRow[];
  createdAt: string | null; updatedAt: string | null;
};
export type AttributeEditorOption = { id: string; label: string; key: string; valueType: string; options: { valueKey: string; label: string }[]; variantAxis: boolean; status: string };

type KeyValueRow = { key: string; value: string };
type Draft = {
  name: string; slug: string; shortDescription: string; description: string; categoryIds: string[]; brandId: string; collectionIds: string[];
  tags: string[]; specifications: KeyValueRow[]; attributes: KeyValueRow[]; media: MediaRef[]; thumbnailAssetId: string;
  seo: { title: string; description: string; canonicalUrl: string; ogImageUrl: string; noIndex: boolean }; featured: boolean;
  publicationStatus: string; relatedProductIds: string[]; requiresShipping: boolean; weight: string; length: string; width: string; height: string; taxCode: string;
};
type PricingDraft = { sku: string; barcode: string; mrp: string; selling: string; cost: string; currency: string; weight: string; length: string; width: string; height: string };

const tabs = [
  { id: "general", label: "General" }, { id: "media", label: "Media" }, { id: "attributes", label: "Specifications" },
  { id: "pricing", label: "Pricing" }, { id: "variants", label: "Variants" }, { id: "inventory", label: "Inventory" },
  { id: "seo", label: "SEO" }, { id: "publish", label: "Publishing" },
] as const;
type TabId = typeof tabs[number]["id"];

function minor(value: string): number { return Math.round((Number(value) || 0) * 100); }
function major(value: number | null | undefined): string { return value == null ? "" : (value / 100).toFixed(2); }
function parseValue(value: string): AttributeValue {
  const trimmed = value.trim();
  if (trimmed === "true") return true;
  if (trimmed === "false") return false;
  if (/^-?\d+(\.\d+)?$/.test(trimmed)) return Number(trimmed);
  if (trimmed.startsWith("[") && trimmed.endsWith("]")) return trimmed.slice(1, -1).split(",").map((item) => item.trim()).filter(Boolean);
  return trimmed;
}
function fromRows(rows: KeyValueRow[]): Record<string, AttributeValue> {
  return Object.fromEntries(rows.filter((row) => row.key.trim()).map((row) => [row.key.trim(), parseValue(row.value)]));
}
function toRows(record: Record<string, AttributeValue> | undefined): KeyValueRow[] {
  return Object.entries(record ?? {}).map(([key, value]) => ({ key, value: Array.isArray(value) ? value.join(", ") : String(value) }));
}
function dimensions(draft: { length: string; width: string; height: string }): Dimensions | null {
  const values = { length: Number(draft.length) || 0, width: Number(draft.width) || 0, height: Number(draft.height) || 0 };
  return values.length + values.width + values.height === 0 ? null : values;
}
function cleanRef(reference: MediaRef) { return { assetId: reference.assetId, role: reference.role, altText: reference.altText }; }
function canonicalCombination(attributes: readonly VariantAttribute[]) { return attributes.map((attribute) => `${attribute.attributeId}:${attribute.valueKey}`).sort().join("|"); }

function initialDraft(product?: ProductDetail): Draft {
  return {
    name: product?.name ?? "", slug: product?.slug ?? "", shortDescription: product?.shortDescription ?? "",
    description: product?.description ?? "", categoryIds: product?.categoryIds ?? [], brandId: product?.brandId ?? "",
    collectionIds: product?.collectionIds ?? [], tags: product?.tags ?? [], specifications: toRows(product?.specifications),
    attributes: toRows(product?.attributes), media: product?.media ?? [], thumbnailAssetId: product?.thumbnailAssetId ?? "",
    seo: {
      title: product?.seo?.title ?? "", description: product?.seo?.description ?? "", canonicalUrl: product?.seo?.canonicalUrl ?? "",
      ogImageUrl: product?.seo?.ogImageUrl ?? "", noIndex: product?.seo?.noIndex ?? false,
    },
    featured: product?.featured ?? false, publicationStatus: product?.publicationStatus ?? "draft",
    relatedProductIds: product?.relatedProductIds ?? [], requiresShipping: product?.requiresShipping ?? true,
    weight: String(product?.weightGrams ?? ""), length: String(product?.dimensionsMm?.length ?? ""),
    width: String(product?.dimensionsMm?.width ?? ""), height: String(product?.dimensionsMm?.height ?? ""), taxCode: product?.taxCode ?? "",
  };
}
function initialPricing(product?: ProductDetail): PricingDraft {
  const variant = product?.defaultVariant;
  return {
    sku: variant?.sku ?? "", barcode: variant?.barcode ?? "", mrp: major(variant?.mrpMinor), selling: major(variant?.sellingPriceMinor),
    cost: major(variant?.costPriceMinor), currency: variant?.currency ?? "INR", weight: String(variant?.weightGrams ?? ""),
    length: String(variant?.dimensionsMm?.length ?? ""), width: String(variant?.dimensionsMm?.width ?? ""), height: String(variant?.dimensionsMm?.height ?? ""),
  };
}

export function ProductEditor({
  product, categories, brands, collections, attributes, relatedProducts,
  canEdit, canPublish, canArchive, canAdjustInventory, canViewMovements,
}: {
  product?: ProductDetail;
  categories: CategoryOption[];
  brands: EntityOption[];
  collections: EntityOption[];
  attributes: AttributeEditorOption[];
  relatedProducts: EntityOption[];
  canEdit: boolean;
  canPublish: boolean;
  canArchive: boolean;
  canAdjustInventory: boolean;
  canViewMovements: boolean;
}) {
  const router = useRouter();
  const isCreate = !product;
  const [record, setRecord] = useState<ProductDetail | undefined>(product);
  const [draft, setDraft] = useState<Draft>(() => initialDraft(product));
  const [pricing, setPricing] = useState<PricingDraft>(() => initialPricing(product));
  const [variants, setVariants] = useState<Variant[]>(product?.variants ?? []);
  const [tab, setTab] = useState<TabId>("general");
  const [productType, setProductType] = useState<"simple" | "variable">(product && product.variants.length > 1 ? "variable" : "simple");
  const [applyPricing, setApplyPricing] = useState(false);
  const [axisSelection, setAxisSelection] = useState<Record<string, string[]>>(() => Object.fromEntries((product?.variants ?? []).flatMap((variant) => variant.attributes).map((attribute) => [attribute.attributeId, [attribute.valueKey]])));
  const [skuPrefix, setSkuPrefix] = useState(product?.slug?.toUpperCase().slice(0, 24) ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [mediaTarget, setMediaTarget] = useState<"product" | "variant" | "og" | null>(null);
  const [editingVariant, setEditingVariant] = useState<Variant | null>(null);
  const [newVariant, setNewVariant] = useState(false);
  const [variantError, setVariantError] = useState("");
  const [archiveOpen, setArchiveOpen] = useState(false);
  const [restoreOpen, setRestoreOpen] = useState(false);
  const [warehouses, setWarehouses] = useState<EntityOption[]>([]);
  const [stockForm, setStockForm] = useState({ variantId: "", warehouseId: "", onHand: "0", threshold: "5", reason: "Initial stock" });
  const [adjustments, setAdjustments] = useState<Record<string, { delta: string; reason: string }>>({});
  const [movements, setMovements] = useState<{ id: string; items: { id: string; movementType: string; quantityDelta: number; reason: string; movedAt: string | null }[] } | null>(null);

  const activeAttributes = useMemo(() => attributes.filter((attribute) => attribute.status !== "archived" && attribute.variantAxis), [attributes]);
  const inventory = record?.inventory ?? [];
  const disabled = !canEdit || busy || record?.publicationStatus === "archived";

  const applyProduct = useCallback((next: ProductDetail) => {
    setRecord(next);
    setDraft(initialDraft(next));
    setPricing(initialPricing(next));
    setVariants(next.variants);
  }, []);

  useEffect(() => {
    if (isCreate) return;
    void apiFetch<{ warehouses: { id: string; name: string; code: string }[] }>("/api/v1/admin/inventory/options")
      .then((options) => setWarehouses(options.warehouses.map((warehouse) => ({ id: warehouse.id, label: warehouse.name, sublabel: warehouse.code }))))
      .catch(() => setWarehouses([]));
  }, [isCreate]);

  function update(patch: Partial<Draft>) { setDraft((current) => ({ ...current, ...patch })); }

  function buildPayload() {
    const refs = draft.media.map(cleanRef);
    const seo: Record<string, string | boolean> = { noIndex: draft.seo.noIndex };
    if (draft.seo.title.trim()) seo.title = draft.seo.title.trim();
    if (draft.seo.description.trim()) seo.description = draft.seo.description.trim();
    if (draft.seo.canonicalUrl.trim()) seo.canonicalUrl = draft.seo.canonicalUrl.trim();
    if (draft.seo.ogImageUrl.trim()) seo.ogImageUrl = draft.seo.ogImageUrl.trim();
    return {
      name: draft.name.trim(), slug: draft.slug.trim(), shortDescription: draft.shortDescription.trim(), description: draft.description,
      categoryIds: draft.categoryIds, brandId: draft.brandId || null, collectionIds: draft.collectionIds, tags: draft.tags,
      specifications: fromRows(draft.specifications), attributes: fromRows(draft.attributes), media: refs,
      thumbnailAssetId: refs.some((ref) => ref.assetId === draft.thumbnailAssetId) ? draft.thumbnailAssetId : null,
      seo, featured: draft.featured, publicationStatus: draft.publicationStatus, relatedProductIds: draft.relatedProductIds,
      requiresShipping: draft.requiresShipping, weightGrams: draft.weight ? Number(draft.weight) : null, dimensionsMm: dimensions(draft),
      taxCode: draft.taxCode.trim() || null,
    };
  }

  function buildVariantPayload(v: { sku: string; barcode: string | null; attributes: VariantAttribute[]; mrpMinor: number; sellingPriceMinor: number; costPriceMinor: number | null; currency: string; media: MediaRef[]; weightGrams: number | null; dimensionsMm: Dimensions | null; status: string }) {
    return {
      sku: v.sku.trim().toUpperCase(), barcode: v.barcode?.trim() || null, attributes: v.attributes,
      mrpMinor: v.mrpMinor, sellingPriceMinor: v.sellingPriceMinor, costPriceMinor: v.costPriceMinor,
      currency: v.currency, media: v.media.map(cleanRef), weightGrams: v.weightGrams, dimensionsMm: v.dimensionsMm, status: v.status,
    };
  }

  async function save(event?: FormEvent, status?: string) {
    event?.preventDefault();
    setError("");
    if (!draft.name.trim() || !draft.slug.trim()) { setError("Name and slug are required."); return; }
    if (isCreate && minor(pricing.selling) <= 0) { setError("Enter a selling price for the initial variant."); return; }
    if (!draft.media.some((ref) => ref.assetId === draft.thumbnailAssetId) && draft.media.length > 0) { setError("Choose a thumbnail from the product media."); return; }
    if (pricing.mrp && minor(pricing.mrp) < minor(pricing.selling)) { setError("MRP cannot be lower than the selling price."); return; }
    const payload = { ...buildPayload(), publicationStatus: status ?? draft.publicationStatus };
    setBusy(true);
    try {
      if (isCreate) {
        const created = await apiFetch<{ id: string }>("/api/v1/admin/products", {
          method: "POST", headers: { "content-type": "application/json" },
          body: JSON.stringify({
            product: { ...payload, publicationStatus: status ?? draft.publicationStatus },
            variant: buildVariantPayload({
              sku: pricing.sku.trim() || `${(draft.slug || draft.name || "PROD").toUpperCase().replace(/[^A-Z0-9._-]+/g, "-").replace(/^-|-$/g, "").slice(0, 72) || "PROD"}-01`, barcode: pricing.barcode, attributes: [], mrpMinor: minor(pricing.mrp || pricing.selling),
              sellingPriceMinor: minor(pricing.selling), costPriceMinor: pricing.cost ? minor(pricing.cost) : null, currency: pricing.currency,
              media: [], weightGrams: pricing.weight ? Number(pricing.weight) : null, dimensionsMm: dimensions(pricing), status: "active",
            }),
          }),
        });
        toast.success("Product created");
        router.push(`/admin/products/${created.id}`);
        router.refresh();
        return;
      }
      const updated = await apiFetch<ProductDetail>(`/api/v1/admin/products/${record!.id}`, {
        method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify(payload),
      });
      if (applyPricing) {
        for (const variant of updated.variants.filter((item) => item.status === "published" || item.status === "active")) {
          await apiFetch(`/api/v1/admin/products/${record!.id}/variants/${variant.id}`, {
            method: "PATCH", headers: { "content-type": "application/json" },
            body: JSON.stringify({
              mrpMinor: minor(pricing.mrp || pricing.selling), sellingPriceMinor: minor(pricing.selling),
              costPriceMinor: pricing.cost ? minor(pricing.cost) : null, currency: pricing.currency,
            }),
          });
        }
      }
      applyProduct(await apiFetch<ProductDetail>(`/api/v1/admin/products/${record!.id}`));
      setApplyPricing(false);
      toast.success("Product saved");
      router.refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "The product could not be saved.");
    } finally {
      setBusy(false);
    }
  }

  async function archiveOrRestore(action: "archive" | "restore") {
    if (!record) return;
    setBusy(true); setError("");
    try {
      await apiFetch(`/api/v1/admin/products/${record.id}/${action}`, { method: "POST" });
      toast.success(action === "archive" ? "Product archived" : "Product restored as draft");
      setArchiveOpen(false); setRestoreOpen(false);
      router.push(action === "archive" ? "/admin/products" : `/admin/products/${record.id}`);
      router.refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : `Could not ${action} the product.`);
    } finally { setBusy(false); }
  }

  function addMedia(assets: MediaAsset[]) {
    const additions: MediaRef[] = assets.filter((asset) => !draft.media.some((ref) => ref.assetId === asset.id)).map((asset) => ({
      assetId: asset.id, role: asset.resourceType === "video" ? "video" : "image", altText: asset.altText || asset.originalFilename, url: asset.secureUrl,
    }));
    const next = [...draft.media, ...additions];
    if (mediaTarget === "og" && assets[0]) update({ seo: { ...draft.seo, ogImageUrl: assets[0].secureUrl } });
    else if (mediaTarget === "variant" && editingVariant) setEditingVariant({ ...editingVariant, media: [...editingVariant.media, ...additions] });
    else update({ media: next, thumbnailAssetId: draft.thumbnailAssetId || next[0]?.assetId || "" });
    setMediaTarget(null);
  }

  function reorderMedia(from: number, to: number) {
    if (from === to) return;
    const next = [...draft.media];
    const [moved] = next.splice(from, 1);
    next.splice(to, 0, moved);
    update({ media: next });
  }

  function renderMediaGrid(value: MediaRef[], onChange: (refs: MediaRef[]) => void, canReorder = true) {
    return (
      <div className="space-y-3">
        {value.length === 0 ? <p className="rounded-lg border border-dashed border-line py-8 text-center text-xs text-muted">No media selected.</p> : (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {value.map((ref, index) => (
              <div key={ref.assetId} draggable={canReorder} onDragStart={(event: DragEvent) => { if (canReorder) event.dataTransfer.setData("text/plain", String(index)); }}
                onDragOver={(event: DragEvent) => { if (canReorder) event.preventDefault(); }}
                onDrop={(event: DragEvent) => { if (!canReorder) return; event.preventDefault(); const from = Number(event.dataTransfer.getData("text/plain")); if (Number.isInteger(from)) reorderMedia(from, index); }}
                className="overflow-hidden rounded-lg border border-line bg-surface-2">
                <div className="relative aspect-square bg-surface-3">
                  {ref.role === "video" ? <video src={ref.url ?? undefined} muted preload="metadata" className="size-full object-cover" /> : ref.url ? <img src={ref.url} alt={ref.altText} className="size-full object-cover" /> : <div className="grid size-full place-items-center text-xs text-muted">Media asset</div>}
                  {canReorder && <GripVertical className="absolute left-1 top-1 size-4 text-white drop-shadow" />}
                </div>
                <div className="space-y-1.5 p-2">
                  <div className="flex items-center justify-between gap-1">
                    <Select value={ref.role} disabled={disabled} onChange={(event) => onChange(value.map((item, i) => i === index ? { ...item, role: event.target.value as "image" | "video" } : item))} className="h-7 text-[11px]">
                      <option value="image">Image</option><option value="video">Video</option>
                    </Select>
                    <button type="button" disabled={disabled} onClick={() => { const next = value.filter((_, i) => i !== index); onChange(next); if (draft.thumbnailAssetId === ref.assetId) update({ thumbnailAssetId: next[0]?.assetId ?? "" }); }} aria-label="Remove media" className="text-muted hover:text-danger"><Trash2 className="size-3.5" /></button>
                  </div>
                  <Input value={ref.altText} disabled={disabled} placeholder="Alt text" onChange={(event) => onChange(value.map((item, i) => i === index ? { ...item, altText: event.target.value } : item))} className="h-7 text-[11px]" />
                </div>
              </div>
            ))}
          </div>
        )}
        <div className="flex items-center gap-2">
          <Button size="sm" variant="secondary" disabled={disabled} onClick={() => setMediaTarget(canReorder ? "product" : "variant")}><ImagePlus /> Add from media library</Button>
          {canReorder && value.length > 0 && <span className="text-[11px] text-muted">Drag tiles to reorder. The first image is the default thumbnail.</span>}
        </div>
      </div>
    );
  }

  function renderKeyValue(title: string, rows: KeyValueRow[], setter: (rows: KeyValueRow[]) => void, hint: string) {
    return (
      <div className="space-y-2">
        <div className="flex items-center justify-between"><p className="text-xs font-semibold text-ink">{title}</p><Button size="sm" variant="ghost" disabled={disabled} onClick={() => setter([...rows, { key: "", value: "" }])}><Plus /> Add</Button></div>
        <p className="text-[11px] text-muted">{hint}</p>
        {rows.map((row, index) => (
          <div key={index} className="grid gap-2 sm:grid-cols-[1fr_1fr_auto]">
            <Input value={row.key} disabled={disabled} placeholder="key" onChange={(event) => setter(rows.map((item, i) => i === index ? { ...item, key: event.target.value.toLowerCase().replace(/[^a-z0-9_]+/g, "_") } : item))} />
            <Input value={row.value} disabled={disabled} placeholder="value" onChange={(event) => setter(rows.map((item, i) => i === index ? { ...item, value: event.target.value } : item))} />
            <Button size="icon-sm" variant="ghost" disabled={disabled} aria-label="Remove" onClick={() => setter(rows.filter((_, i) => i !== index))}><Trash2 /></Button>
          </div>
        ))}
        {rows.length === 0 && <p className="text-xs text-muted">None added.</p>}
      </div>
    );
  }

  function toggleAxis(attributeId: string, valueKey: string, checked: boolean) {
    setAxisSelection((current) => {
      const values = current[attributeId] ?? [];
      return { ...current, [attributeId]: checked ? [...values, valueKey] : values.filter((value) => value !== valueKey) };
    });
  }

  async function generateVariants() {
    setError("");
    const axes = activeAttributes.flatMap((attribute) => {
      const values = axisSelection[attribute.id] ?? [];
      return values.length > 0 ? [{ attribute, values }] : [];
    });
    if (axes.length === 0) { setError("Select at least one attribute value to generate variants."); return; }
    if (minor(pricing.selling) <= 0) { setError("Enter a selling price before generating variants."); return; }
    let combinations: VariantAttribute[][] = [[]];
    for (const axis of axes) {
      combinations = combinations.flatMap((combination) => axis.values.map((valueKey) => [...combination, {
        attributeId: axis.attribute.id, valueKey, label: axis.attribute.options.find((option) => option.valueKey === valueKey)?.label ?? valueKey,
      }]));
    }
    if (combinations.length > 200) { setError(`${combinations.length} combinations exceed the 200-variant safety limit.`); return; }
    setBusy(true);
    try {
      const existing = new Set(variants.map((variant) => canonicalCombination(variant.attributes)));
      const skus = new Set(variants.map((variant) => variant.sku.toUpperCase()));
      let created = 0;
      for (const combination of combinations) {
        if (existing.has(canonicalCombination(combination))) continue;
        const suffix = combination.map((item) => item.valueKey).join("-").toUpperCase();
        let sku = `${skuPrefix.trim().toUpperCase() || "VAR"}-${suffix}`.slice(0, 80);
        let counter = 2;
        while (skus.has(sku)) sku = `${`${skuPrefix.trim().toUpperCase() || "VAR"}-${suffix}`.slice(0, 76)}-${counter++}`;
        const result = await apiFetch<ProductDetail>(`/api/v1/admin/products/${record!.id}/variants`, {
          method: "POST", headers: { "content-type": "application/json" },
          body: JSON.stringify(buildVariantPayload({
            sku, barcode: null, attributes: combination, mrpMinor: minor(pricing.mrp || pricing.selling), sellingPriceMinor: minor(pricing.selling),
            costPriceMinor: pricing.cost ? minor(pricing.cost) : null, currency: pricing.currency, media: [], weightGrams: pricing.weight ? Number(pricing.weight) : null,
            dimensionsMm: dimensions(pricing), status: "active",
          })),
        });
        applyProduct(result);
        skus.add(sku);
        existing.add(canonicalCombination(combination));
        created += 1;
      }
      toast.success(created > 0 ? `${created} variants generated` : "All combinations already exist");
      setProductType("variable");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Variant generation failed. Check duplicate SKUs and attribute values.");
    } finally { setBusy(false); }
  }

  function openVariant(variant?: Variant) {
    setVariantError("");
    setNewVariant(!variant);
    setEditingVariant(variant ? structuredClone(variant) : {
      id: "", sku: "", barcode: null, attributes: [], mrpMinor: minor(pricing.mrp || pricing.selling), sellingPriceMinor: minor(pricing.selling),
      costPriceMinor: pricing.cost ? minor(pricing.cost) : null, currency: pricing.currency, media: [], imageUrl: null,
      weightGrams: null, dimensionsMm: null, status: "active", inventory: [], createdAt: null, updatedAt: null,
    });
  }

  async function saveVariant() {
    if (!editingVariant || !record) return;
    setVariantError("");
    if (!editingVariant.sku.trim()) { setVariantError("SKU is required."); return; }
    if (editingVariant.sellingPriceMinor > editingVariant.mrpMinor) { setVariantError("Selling price cannot exceed MRP."); return; }
    setBusy(true);
    try {
      const url = newVariant ? `/api/v1/admin/products/${record.id}/variants` : `/api/v1/admin/products/${record.id}/variants/${editingVariant.id}`;
      const result = await apiFetch<ProductDetail>(url, {
        method: newVariant ? "POST" : "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify(buildVariantPayload(editingVariant)),
      });
      applyProduct(result);
      setEditingVariant(null);
      setProductType("variable");
      toast.success(newVariant ? "Variant created" : "Variant saved");
    } catch (cause) {
      setVariantError(cause instanceof Error ? cause.message : "The variant could not be saved.");
    } finally { setBusy(false); }
  }

  async function archiveVariant(variant: Variant) {
    if (!record) return;
    setBusy(true); setError("");
    try {
      applyProduct(await apiFetch<ProductDetail>(`/api/v1/admin/products/${record.id}/variants/${variant.id}/archive`, { method: "POST" }));
      toast.success("Variant archived");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "The variant could not be archived.");
    } finally { setBusy(false); }
  }

  async function createInventory() {
    setBusy(true); setError("");
    try {
      await apiFetch("/api/v1/admin/inventory", {
        method: "POST", headers: { "content-type": "application/json" },
        body: JSON.stringify({
          warehouseId: stockForm.warehouseId, variantId: stockForm.variantId, productId: record!.id,
          onHandQuantity: Number(stockForm.onHand) || 0, lowStockThreshold: Number(stockForm.threshold) || 0, reason: stockForm.reason,
        }),
      });
      applyProduct(await apiFetch<ProductDetail>(`/api/v1/admin/products/${record!.id}`));
      toast.success("Inventory created");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Inventory could not be created.");
    } finally { setBusy(false); }
  }

  async function adjustStock(row: InventoryRow) {
    const adjustment = adjustments[row.id];
    setBusy(true); setError("");
    try {
      await apiFetch(`/api/v1/admin/inventory/${row.id}/adjust`, {
        method: "POST", headers: { "content-type": "application/json" },
        body: JSON.stringify({ quantityDelta: Number(adjustment?.delta) || 0, reason: adjustment?.reason ?? "Stock adjustment" }),
      });
      applyProduct(await apiFetch<ProductDetail>(`/api/v1/admin/products/${record!.id}`));
      setAdjustments((current) => ({ ...current, [row.id]: { delta: "", reason: "" } }));
      toast.success("Stock adjusted");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Stock could not be adjusted.");
    } finally { setBusy(false); }
  }

  async function openMovements(row: InventoryRow) {
    setBusy(true); setError("");
    try {
      const result = await apiFetch<{ items: { id: string; movementType: string; quantityDelta: number; reason: string; movedAt: string | null }[] }>(`/api/v1/admin/inventory/${row.id}/movements?limit=25`);
      setMovements({ id: row.id, items: result.items });
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Movement history could not be loaded.");
    } finally { setBusy(false); }
  }

  return (
    <form onSubmit={(event) => void save(event)} className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_280px]">
      <div className="space-y-4">
        {error && <div role="alert" className="rounded-lg border border-danger/20 bg-danger-soft px-3 py-2 text-xs text-danger">{error}</div>}
        <div className="flex flex-wrap gap-1 rounded-xl border border-line bg-surface p-1 shadow-card">
          {tabs.map((item) => (
            <button key={item.id} type="button" onClick={() => setTab(item.id)}
              className={cn("rounded-lg px-3 py-2 text-xs font-medium transition", tab === item.id ? "bg-brand text-white shadow-sm" : "text-ink-soft hover:bg-surface-2")}>
              {item.label}
            </button>
          ))}
        </div>

        {tab === "general" && (
          <>
            <Card>
              <CardHeader><div><CardTitle>General information</CardTitle><p className="text-xs text-muted">Names, descriptions and discoverability.</p></div><StatusBadge status={draft.publicationStatus} /></CardHeader>
              <CardContent className="space-y-4">
                <FormField label="Product name" required><Input value={draft.name} disabled={disabled} onChange={(event) => {
                  const name = event.target.value;
                  update({ name, slug: isCreate && !draft.slug ? name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") : draft.slug });
                }} /></FormField>
                <div className="grid gap-4 sm:grid-cols-2">
                  <FormField label="Slug" required hint={isCreate ? "Generated from the name; editable." : "Changing the slug updates the public URL."}>
                    <Input value={draft.slug} disabled={disabled} onChange={(event) => update({ slug: event.target.value.toLowerCase().replace(/[^a-z0-9-]+/g, "-").replace(/^-|-$/g, "") })} />
                  </FormField>
                  <FormField label="Brand"><Select value={draft.brandId} disabled={disabled} onChange={(event) => update({ brandId: event.target.value })}><option value="">No brand</option>{brands.map((brand) => <option key={brand.id} value={brand.id}>{brand.label}</option>)}</Select></FormField>
                </div>
                <FormField label="Short description"><Input value={draft.shortDescription} disabled={disabled} maxLength={500} onChange={(event) => update({ shortDescription: event.target.value })} /></FormField>
                <FormField label="Full description"><RichTextEditor value={draft.description} disabled={disabled} onChange={(value) => update({ description: value })} /></FormField>
                {categories.length > 0 && <CategoryTreePicker categories={categories} selected={draft.categoryIds} onChange={(ids) => update({ categoryIds: ids })} disabled={disabled} />}
                <FormField label="Collections"><EntityMultiSelect options={collections} value={draft.collectionIds} onChange={(ids) => update({ collectionIds: ids })} disabled={disabled} placeholder="Search collections…" emptyLabel="No collections found" /></FormField>
                <FormField label="Tags"><Input value={draft.tags.join(", ")} disabled={disabled} onChange={(event) => update({ tags: event.target.value.split(",").map((tag) => tag.trim()).filter(Boolean) })} placeholder="cotton, essentials" /></FormField>
                <FormField label="Related products"><EntityMultiSelect options={relatedProducts.filter((option) => option.id !== record?.id)} value={draft.relatedProductIds} onChange={(ids) => update({ relatedProductIds: ids })} disabled={disabled} placeholder="Search products…" emptyLabel="No products found" /></FormField>
                <div className="rounded-lg border border-line px-3 py-2"><Switch checked={draft.featured} disabled={disabled} onChange={(checked) => update({ featured: checked })} label="Feature this product" /></div>
              </CardContent>
            </Card>
          </>
        )}

        {tab === "media" && (
          <Card>
            <CardHeader><div><CardTitle>Product media</CardTitle><p className="text-xs text-muted">Upload, reorder, caption and choose a thumbnail. Detaching never deletes the shared Cloudinary asset.</p></div><Badge variant="neutral">{draft.media.length} assets</Badge></CardHeader>
            <CardContent className="space-y-4">
              {renderMediaGrid(draft.media, (media) => update({ media }))}
              <FormField label="Thumbnail"><Select value={draft.thumbnailAssetId} disabled={disabled || draft.media.length === 0} onChange={(event) => update({ thumbnailAssetId: event.target.value })}><option value="">Select thumbnail</option>{draft.media.map((ref) => <option key={ref.assetId} value={ref.assetId}>{ref.altText || ref.assetId}</option>)}</Select></FormField>
            </CardContent>
          </Card>
        )}

        {tab === "attributes" && (
          <>
            <Card>
              <CardHeader><CardTitle>Specifications</CardTitle></CardHeader>
              <CardContent>{renderKeyValue("Key-value specifications", draft.specifications, (specifications) => update({ specifications }), "Use type=weight, boolean=true/false or arrays=[a, b].")}</CardContent>
            </Card>
            <Card>
              <CardHeader><CardTitle>Catalog attributes</CardTitle></CardHeader>
              <CardContent className="space-y-4">
                {renderKeyValue("Product attributes", draft.attributes, (attributeRows) => update({ attributes: attributeRows }), "Attributes not used as variant axes.")}
                <div className="space-y-2 rounded-lg border border-line bg-surface-2 p-3">
                  <p className="text-xs font-semibold text-ink">Add a catalog attribute</p>
                  <div className="grid gap-2 sm:grid-cols-[1fr_1fr_auto]">
                    <Select id="attribute-picker" defaultValue="" disabled={disabled}>
                      <option value="">Choose attribute</option>
                      {attributes.filter((attribute) => attribute.status !== "archived").map((attribute) => <option key={attribute.id} value={attribute.id}>{attribute.label}</option>)}
                    </Select>
                    <Input id="attribute-value" placeholder="Value or option key" disabled={disabled} />
                    <Button size="sm" variant="secondary" disabled={disabled} onClick={() => {
                      const select = document.getElementById("attribute-picker") as HTMLSelectElement | null;
                      const input = document.getElementById("attribute-value") as HTMLInputElement | null;
                      const attribute = attributes.find((item) => item.id === select?.value);
                      if (!attribute || !input?.value.trim()) { setError("Choose an attribute and enter a value."); return; }
                      const valueKey = input.value.trim();
                      const label = attribute.options.find((option) => option.valueKey === valueKey)?.label ?? valueKey;
                      update({ attributes: [...draft.attributes.filter((row) => row.key !== attribute.key), { key: attribute.key, value: valueKey }] });
                      setAxisSelection((current) => ({ ...current, [attribute.id]: [...new Set([...(current[attribute.id] ?? []), valueKey])] }));
                      void label;
                      if (select) select.value = "";
                      if (input) input.value = "";
                    }}>Add</Button>
                  </div>
                </div>
              </CardContent>
            </Card>
          </>
        )}

        {tab === "pricing" && (
          <Card>
            <CardHeader><div><CardTitle>Pricing &amp; shipping</CardTitle><p className="text-xs text-muted">These values seed new variants. Edit each variant directly for individual prices.</p></div></CardHeader>
            <CardContent className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <FormField label="Default SKU" required><Input value={pricing.sku} disabled={disabled} onChange={(event) => setPricing({ ...pricing, sku: event.target.value.toUpperCase() })} placeholder="PROD-001" /></FormField>
                <FormField label="Barcode"><Input value={pricing.barcode} disabled={disabled} onChange={(event) => setPricing({ ...pricing, barcode: event.target.value })} placeholder="Optional" /></FormField>
                <FormField label="Selling price" required><Input type="number" min={0} step="0.01" value={pricing.selling} disabled={disabled} onChange={(event) => setPricing({ ...pricing, selling: event.target.value })} /></FormField>
                <FormField label="MRP"><Input type="number" min={0} step="0.01" value={pricing.mrp} disabled={disabled} onChange={(event) => setPricing({ ...pricing, mrp: event.target.value })} /></FormField>
                <FormField label="Cost price"><Input type="number" min={0} step="0.01" value={pricing.cost} disabled={disabled} onChange={(event) => setPricing({ ...pricing, cost: event.target.value })} /></FormField>
                <FormField label="Currency"><Select value={pricing.currency} disabled={disabled} onChange={(event) => setPricing({ ...pricing, currency: event.target.value })}><option value="INR">INR</option><option value="USD">USD</option><option value="EUR">EUR</option><option value="GBP">GBP</option></Select></FormField>
              </div>
              <div className="grid gap-4 sm:grid-cols-4">
                <FormField label="Weight (g)"><Input type="number" min={0} value={pricing.weight} disabled={disabled} onChange={(event) => setPricing({ ...pricing, weight: event.target.value })} /></FormField>
                <FormField label="Length (mm)"><Input type="number" min={0} value={pricing.length} disabled={disabled} onChange={(event) => setPricing({ ...pricing, length: event.target.value })} /></FormField>
                <FormField label="Width (mm)"><Input type="number" min={0} value={pricing.width} disabled={disabled} onChange={(event) => setPricing({ ...pricing, width: event.target.value })} /></FormField>
                <FormField label="Height (mm)"><Input type="number" min={0} value={pricing.height} disabled={disabled} onChange={(event) => setPricing({ ...pricing, height: event.target.value })} /></FormField>
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <FormField label="Tax code"><Input value={draft.taxCode} disabled={disabled} onChange={(event) => update({ taxCode: event.target.value })} placeholder="e.g. GST-5" /></FormField>
                <div className="rounded-lg border border-line px-3 py-2"><Switch checked={draft.requiresShipping} disabled={disabled} onChange={(checked) => update({ requiresShipping: checked })} label="Requires shipping" /></div>
              </div>
              {!isCreate && <div className="rounded-lg border border-line bg-surface-2 p-3"><Switch checked={applyPricing} onChange={setApplyPricing} disabled={disabled} label="Apply these prices, cost, currency and dimensions to every active variant on save" /></div>}
            </CardContent>
          </Card>
        )}

        {tab === "variants" && (
          <>
            <Card>
              <CardHeader><div><CardTitle>Variant setup</CardTitle><p className="text-xs text-muted">Generate combinations from option attributes or add variants manually.</p></div></CardHeader>
              <CardContent className="space-y-4">
                <div className="flex flex-wrap gap-2">
                  {(["simple", "variable"] as const).map((value) => (
                    <button key={value} type="button" disabled={disabled} onClick={() => setProductType(value)} className={cn("rounded-lg border px-3.5 py-1.5 text-xs font-medium capitalize", productType === value ? "border-brand bg-brand-soft text-brand-ink" : "border-line text-ink-soft hover:border-brand")}>{value}</button>
                  ))}
                </div>
                {productType === "variable" && (
                  <div className="space-y-3 rounded-lg border border-line bg-surface-2 p-3">
                    <div className="grid gap-4 sm:grid-cols-2">
                      {activeAttributes.length === 0 && <p className="text-xs text-muted">No variant-axis attributes yet. Create attributes with “Use for variants” enabled.</p>}
                      {activeAttributes.map((attribute) => (
                        <div key={attribute.id} className="space-y-1.5">
                          <p className="text-xs font-semibold text-ink">{attribute.label} <span className="font-normal text-muted">({attribute.key})</span></p>
                          {attribute.valueType === "option" ? (
                            <div className="flex flex-wrap gap-1.5">{attribute.options.map((option) => (
                              <label key={option.valueKey} className="flex cursor-pointer items-center gap-1 rounded-md border border-line bg-surface px-2 py-1 text-[11px]">
                                <input type="checkbox" checked={(axisSelection[attribute.id] ?? []).includes(option.valueKey)} onChange={(event) => toggleAxis(attribute.id, option.valueKey, event.target.checked)} />
                                {option.label}
                              </label>
                            ))}</div>
                          ) : (
                            <Input placeholder="Comma-separated values" disabled={disabled} value={(axisSelection[attribute.id] ?? []).join(", ")} onChange={(event) => setAxisSelection((current) => ({ ...current, [attribute.id]: event.target.value.split(",").map((value) => value.trim()).filter(Boolean) }))} />
                          )}
                        </div>
                      ))}
                    </div>
                    <div className="flex flex-wrap items-end gap-2">
                      <FormField label="SKU prefix" className="w-48"><Input value={skuPrefix} disabled={disabled} onChange={(event) => setSkuPrefix(event.target.value.toUpperCase())} placeholder="SHIRT" /></FormField>
                      <Button size="sm" disabled={disabled || isCreate} onClick={() => void generateVariants()}>{busy ? <LoaderCircle className="animate-spin" /> : <Plus />} Generate combinations</Button>
                      <Button size="sm" variant="secondary" disabled={disabled || isCreate} onClick={() => openVariant()}><Plus /> Add variant manually</Button>
                    </div>
                    <p className="text-[11px] text-muted">Existing combinations and historical variants are preserved. A generation pass skips combinations that already exist.</p>
                  </div>
                )}
                {isCreate && <p className="text-xs text-muted">Save the product first, then generate or add variants from its edit page.</p>}
              </CardContent>
            </Card>

            <Card>
              <CardHeader><div><CardTitle>Variants</CardTitle><p className="text-xs text-muted">{variants.length} variants · prices are stored per variant.</p></div></CardHeader>
              {variants.length === 0 ? <p className="px-5 py-8 text-center text-xs text-muted">No variants yet.</p> : (
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[860px] text-left text-xs">
                    <thead className="border-b border-line bg-surface-2 text-muted"><tr><th className="px-4 py-2 font-medium">Variant</th><th className="px-4 py-2 font-medium">SKU</th><th className="px-4 py-2 text-right font-medium">Price</th><th className="px-4 py-2 font-medium">Stock</th><th className="px-4 py-2 font-medium">Status</th><th className="px-4 py-2 text-right font-medium">Actions</th></tr></thead>
                    <tbody className="divide-y divide-line">
                      {variants.map((variant) => {
                        const stock = variant.inventory.reduce((sum, item) => sum + item.availableQuantity, 0);
                        return (
                          <tr key={variant.id}>
                            <td className="px-4 py-2.5"><div className="flex items-center gap-2">{variant.imageUrl && <img src={variant.imageUrl} alt="" className="size-9 rounded object-cover" />}<div><p className="font-medium text-ink">{variant.attributes.map((attribute) => attribute.label).join(" / ") || "Default"}</p>{variant.barcode && <p className="text-[10px] text-muted">{variant.barcode}</p>}</div></div></td>
                            <td className="px-4 py-2.5 font-mono text-[11px] text-muted">{variant.sku}</td>
                            <td className="px-4 py-2.5 text-right font-medium tabular-nums">{formatCurrency(variant.sellingPriceMinor, variant.currency, { maximumFractionDigits: 2 })}</td>
                            <td className="px-4 py-2.5">{stock} available</td>
                            <td className="px-4 py-2.5"><StatusBadge status={variant.status} /></td>
                            <td className="px-4 py-2.5 text-right"><Button size="sm" variant="ghost" disabled={disabled} onClick={() => openVariant(variant)}>Edit</Button><Button size="sm" variant="ghost" disabled={disabled || variant.status === "archived"} onClick={() => void archiveVariant(variant)}>Archive</Button></td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </Card>
          </>
        )}

        {tab === "inventory" && (
          <Card>
            <CardHeader><div><CardTitle>Inventory</CardTitle><p className="text-xs text-muted">Stock is shared with the Inventory admin page. Adjustments are transactional and append movement history.</p></div></CardHeader>
            <CardContent className="space-y-5">
              {!isCreate && (
                <div className="space-y-3 rounded-lg border border-line bg-surface-2 p-3">
                  <p className="text-xs font-semibold text-ink">Create initial stock</p>
                  <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-5">
                    <Select value={stockForm.variantId} onChange={(event) => setStockForm({ ...stockForm, variantId: event.target.value })}><option value="">Variant</option>{variants.map((variant) => <option key={variant.id} value={variant.id}>{variant.sku}</option>)}</Select>
                    <Select value={stockForm.warehouseId} onChange={(event) => setStockForm({ ...stockForm, warehouseId: event.target.value })}><option value="">Warehouse</option>{warehouses.map((warehouse) => <option key={warehouse.id} value={warehouse.id}>{warehouse.label}</option>)}</Select>
                    <Input type="number" min={0} value={stockForm.onHand} onChange={(event) => setStockForm({ ...stockForm, onHand: event.target.value })} placeholder="On hand" />
                    <Input type="number" min={0} value={stockForm.threshold} onChange={(event) => setStockForm({ ...stockForm, threshold: event.target.value })} placeholder="Low stock" />
                    <Button size="sm" disabled={busy || !canAdjustInventory || !stockForm.variantId || !stockForm.warehouseId} onClick={() => void createInventory()}>Add stock</Button>
                  </div>
                  <Input value={stockForm.reason} onChange={(event) => setStockForm({ ...stockForm, reason: event.target.value })} placeholder="Reason" />
                </div>
              )}
              {inventory.length === 0 ? <p className="py-8 text-center text-xs text-muted">No inventory records for this product.</p> : (
                <div className="space-y-3">
                  {inventory.map((row) => {
                    const variant = variants.find((item) => item.id === row.variantId);
                    return (
                      <div key={row.id} className="rounded-lg border border-line p-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div><p className="text-sm font-medium text-ink">{variant?.sku ?? row.variantId}</p><p className="text-[11px] text-muted">{warehouses.find((warehouse) => warehouse.id === row.warehouseId)?.label ?? "Warehouse"} · updated {formatDate(row.updatedAt, true)}</p></div>
                          <div className="flex gap-4 text-xs"><span>On hand <b className="text-ink">{row.onHandQuantity}</b></span><span>Reserved <b className="text-ink">{row.reservedQuantity}</b></span><span>Available <b className="text-ink">{row.availableQuantity}</b></span><span>Threshold <b className="text-ink">{row.lowStockThreshold}</b></span></div>
                        </div>
                        <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-line pt-3">
                          <Input type="number" value={adjustments[row.id]?.delta ?? ""} onChange={(event) => setAdjustments((current) => ({ ...current, [row.id]: { delta: event.target.value, reason: current[row.id]?.reason ?? "Stock adjustment" } }))} placeholder="+/- quantity" className="h-8 w-32 text-xs" />
                          <Input value={adjustments[row.id]?.reason ?? "Stock adjustment"} onChange={(event) => setAdjustments((current) => ({ ...current, [row.id]: { delta: current[row.id]?.delta ?? "", reason: event.target.value } }))} placeholder="Adjustment reason" className="h-8 flex-1 text-xs" />
                          <Button size="sm" variant="secondary" disabled={busy || !canAdjustInventory} onClick={() => void adjustStock(row)}>Adjust</Button>
                          {canViewMovements && <Button size="sm" variant="ghost" onClick={() => void openMovements(row)}>History</Button>}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </CardContent>
          </Card>
        )}

        {tab === "seo" && (
          <Card>
            <CardHeader><CardTitle>Search engine optimization</CardTitle></CardHeader>
            <CardContent className="space-y-4">
              <FormField label="Meta title" hint="Up to 70 characters."><Input value={draft.seo.title} maxLength={70} disabled={disabled} onChange={(event) => update({ seo: { ...draft.seo, title: event.target.value } })} /></FormField>
              <FormField label="Meta description" hint="Up to 180 characters."><Textarea rows={3} value={draft.seo.description} maxLength={180} disabled={disabled} onChange={(event) => update({ seo: { ...draft.seo, description: event.target.value } })} /></FormField>
              <FormField label="Canonical URL"><Input type="url" value={draft.seo.canonicalUrl} disabled={disabled} onChange={(event) => update({ seo: { ...draft.seo, canonicalUrl: event.target.value } })} placeholder="https://…" /></FormField>
              <FormField label="Open Graph image"><div className="flex items-center gap-2"><Input value={draft.seo.ogImageUrl} disabled={disabled} onChange={(event) => update({ seo: { ...draft.seo, ogImageUrl: event.target.value } })} placeholder="https://…" /><Button size="sm" variant="secondary" disabled={disabled} onClick={() => setMediaTarget("og")}>Choose</Button></div></FormField>
              {draft.seo.ogImageUrl && <img src={draft.seo.ogImageUrl} alt="Open Graph preview" className="h-32 w-full rounded-lg border border-line object-cover" />}
              <div className="rounded-lg border border-line px-3 py-2"><Switch checked={draft.seo.noIndex} disabled={disabled} onChange={(checked) => update({ seo: { ...draft.seo, noIndex: checked } })} label="Hide from search engines (noindex)" /></div>
              <div className="rounded-lg border border-line bg-surface-2 p-3"><p className="text-[11px] text-muted">Storefront URL preview</p><p className="mt-1 truncate text-xs font-medium text-ink">/products/{draft.slug || "product-slug"}</p></div>
            </CardContent>
          </Card>
        )}

        {tab === "publish" && (
          <Card>
            <CardHeader><div><CardTitle>Publishing</CardTitle><p className="text-xs text-muted">Drafts are hidden from the storefront. Archived products keep historical order snapshots.</p></div><StatusBadge status={draft.publicationStatus} /></CardHeader>
            <CardContent className="space-y-4">
              <FormField label="Status"><Select value={draft.publicationStatus} disabled={disabled || !canPublish} onChange={(event) => update({ publicationStatus: event.target.value })}><option value="draft">Draft</option><option value="published">Published</option><option value="scheduled">Scheduled</option></Select></FormField>
              <div className="flex flex-wrap gap-2">
                <Button type="submit" variant="secondary" disabled={disabled}><Save /> Save changes</Button>
                <Button size="default" variant="secondary" disabled={disabled || !canPublish} onClick={() => void save(undefined, "draft")}>Save as draft</Button>
                <Button disabled={disabled || !canPublish} onClick={() => void save(undefined, "published")}>Publish</Button>
                {draft.publicationStatus === "published" && <Button variant="secondary" disabled={disabled || !canPublish} onClick={() => void save(undefined, "draft")}>Unpublish</Button>}
              </div>
              {draft.publicationStatus === "archived" ? (
                <Button variant="secondary" disabled={!canArchive || busy} onClick={() => setRestoreOpen(true)}><RotateCcw /> Restore product</Button>
              ) : (
                !isCreate && <div className="rounded-lg border border-danger/20 bg-danger-soft p-3"><p className="mb-2 text-xs text-danger">Archiving hides the product but keeps order history intact.</p><Button variant="danger-ghost" size="sm" disabled={!canArchive || busy} onClick={() => setArchiveOpen(true)}><Archive /> Archive product</Button></div>
              )}
            </CardContent>
          </Card>
        )}
      </div>

      <aside className="space-y-4 xl:sticky xl:top-4 xl:self-start">
        <Card>
          <CardHeader><CardTitle>Summary</CardTitle></CardHeader>
          <CardContent className="space-y-2 text-xs">
            <Row label="Status" value={draft.publicationStatus} />
            <Row label="Type" value={productType} />
            <Row label="Variants" value={String(variants.length)} />
            <Row label="Media" value={String(draft.media.length)} />
            <Row label="Stock" value={String(inventory.reduce((sum, item) => sum + item.availableQuantity, 0))} />
            {record && <Row label="Product ID" value={record.id} mono />}
            {record && <Link href={`/products/${record.slug}`} target="_blank" className="inline-flex items-center gap-1.5 pt-1 text-xs text-brand hover:underline">View on storefront <ExternalLink className="size-3" /></Link>}
          </CardContent>
        </Card>
        {canEdit && draft.publicationStatus !== "archived" && (
          <div className="flex flex-col gap-2">
            <Button type="submit" disabled={disabled}>{busy ? <Spinner /> : <Save />} {busy ? "Saving…" : "Save product"}</Button>
            <Link href="/admin/products" className="inline-flex h-9 items-center justify-center rounded-lg border border-line bg-surface text-sm font-medium text-ink hover:bg-surface-2">Back to products</Link>
          </div>
        )}
      </aside>

      {mediaTarget && <MediaPicker open onClose={() => setMediaTarget(null)} onConfirm={addMedia} multiple={mediaTarget !== "og"} kind={mediaTarget === "og" ? "image" : "any"} selectedIds={mediaTarget === "og" ? [] : mediaTarget === "variant" ? editingVariant?.media.map((ref) => ref.assetId) : draft.media.map((ref) => ref.assetId)} />}

      <Sheet open={Boolean(editingVariant)} onClose={() => setEditingVariant(null)} title={newVariant ? "New variant" : "Edit variant"} description={editingVariant?.sku} width="lg"
        footer={<><Button variant="secondary" size="sm" onClick={() => setEditingVariant(null)}>Cancel</Button><Button size="sm" disabled={busy} onClick={() => void saveVariant()}>{busy ? "Saving…" : "Save variant"}</Button></>}>
        {editingVariant && (
          <div className="space-y-4">
            {variantError && <p role="alert" className="rounded-lg border border-danger/20 bg-danger-soft px-3 py-2 text-xs text-danger">{variantError}</p>}
            <div className="grid gap-4 sm:grid-cols-2">
              <FormField label="SKU" required><Input value={editingVariant.sku} onChange={(event) => setEditingVariant({ ...editingVariant, sku: event.target.value.toUpperCase() })} /></FormField>
              <FormField label="Barcode"><Input value={editingVariant.barcode ?? ""} onChange={(event) => setEditingVariant({ ...editingVariant, barcode: event.target.value })} /></FormField>
              <FormField label="Selling price" required><Input type="number" min={0} step="0.01" value={major(editingVariant.sellingPriceMinor)} onChange={(event) => setEditingVariant({ ...editingVariant, sellingPriceMinor: minor(event.target.value) })} /></FormField>
              <FormField label="MRP"><Input type="number" min={0} step="0.01" value={major(editingVariant.mrpMinor)} onChange={(event) => setEditingVariant({ ...editingVariant, mrpMinor: minor(event.target.value) })} /></FormField>
              <FormField label="Cost price"><Input type="number" min={0} step="0.01" value={major(editingVariant.costPriceMinor)} onChange={(event) => setEditingVariant({ ...editingVariant, costPriceMinor: event.target.value ? minor(event.target.value) : null })} /></FormField>
              <FormField label="Currency"><Select value={editingVariant.currency} onChange={(event) => setEditingVariant({ ...editingVariant, currency: event.target.value })}><option value="INR">INR</option><option value="USD">USD</option><option value="EUR">EUR</option><option value="GBP">GBP</option></Select></FormField>
              <FormField label="Weight (g)"><Input type="number" min={0} value={editingVariant.weightGrams ?? ""} onChange={(event) => setEditingVariant({ ...editingVariant, weightGrams: event.target.value ? Number(event.target.value) : null })} /></FormField>
              <FormField label="Status"><Select value={editingVariant.status} onChange={(event) => setEditingVariant({ ...editingVariant, status: event.target.value })}><option value="active">Active</option><option value="inactive">Inactive</option><option value="archived">Archived</option></Select></FormField>
            </div>
            <div className="grid gap-4 sm:grid-cols-3">
              {(["length", "width", "height"] as const).map((dimension) => (
                <FormField key={dimension} label={`${dimension} (mm)`}><Input type="number" min={0} value={editingVariant.dimensionsMm?.[dimension] ?? ""} onChange={(event) => setEditingVariant({ ...editingVariant, dimensionsMm: { length: 0, width: 0, height: 0, ...editingVariant.dimensionsMm, [dimension]: Number(event.target.value) } })} /></FormField>
              ))}
            </div>
            <div className="space-y-2">
              <p className="text-xs font-semibold text-ink">Attribute combination</p>
              <div className="flex flex-wrap gap-1.5">{editingVariant.attributes.map((attribute) => <span key={`${attribute.attributeId}:${attribute.valueKey}`} className="inline-flex items-center gap-1 rounded-md bg-brand-soft px-2 py-1 text-[11px] text-brand-ink">{attribute.label}<button type="button" onClick={() => setEditingVariant({ ...editingVariant, attributes: editingVariant.attributes.filter((item) => item !== attribute) })}>×</button></span>)}{editingVariant.attributes.length === 0 && <span className="text-xs text-muted">No attributes (simple variant)</span>}</div>
              <div className="grid gap-2 sm:grid-cols-[1fr_1fr_auto]">
                <Select id="variant-attribute" defaultValue=""><option value="">Attribute</option>{activeAttributes.map((attribute) => <option key={attribute.id} value={attribute.id}>{attribute.label}</option>)}</Select>
                <Input id="variant-value" placeholder="Value key" />
                <Button size="sm" variant="secondary" onClick={() => {
                  const select = document.getElementById("variant-attribute") as HTMLSelectElement | null;
                  const input = document.getElementById("variant-value") as HTMLInputElement | null;
                  const attribute = attributes.find((item) => item.id === select?.value);
                  const valueKey = input?.value.trim();
                  if (!attribute || !valueKey || editingVariant.attributes.some((item) => item.attributeId === attribute.id)) { setVariantError("Choose a new attribute and enter a valid value."); return; }
                  setVariantError("");
                  setEditingVariant({ ...editingVariant, attributes: [...editingVariant.attributes, { attributeId: attribute.id, valueKey, label: attribute.options.find((option) => option.valueKey === valueKey)?.label ?? valueKey }] });
                  if (select) select.value = "";
                  if (input) input.value = "";
                }}>Add</Button>
              </div>
            </div>
            <div className="space-y-2"><p className="text-xs font-semibold text-ink">Variant media</p>{renderMediaGrid(editingVariant.media, (media) => setEditingVariant({ ...editingVariant, media }), false)}</div>
            {editingVariant.inventory.length > 0 && <div className="rounded-lg border border-line bg-surface-2 p-3"><p className="text-xs font-semibold text-ink">Stock</p>{editingVariant.inventory.map((item) => <p key={item.id} className="mt-1 text-xs text-muted">On hand {item.onHandQuantity} · reserved {item.reservedQuantity} · available {item.availableQuantity}</p>)}</div>}
          </div>
        )}
      </Sheet>

      <Dialog open={archiveOpen} onClose={() => setArchiveOpen(false)} title="Archive product?" description="The product is hidden from the catalog. Historical orders are unaffected." size="sm" footer={<><Button variant="secondary" size="sm" onClick={() => setArchiveOpen(false)}>Cancel</Button><Button variant="danger" size="sm" disabled={busy} onClick={() => void archiveOrRestore("archive")}>Archive</Button></>}><p className="text-sm text-ink">{draft.name}</p></Dialog>
      <Dialog open={restoreOpen} onClose={() => setRestoreOpen(false)} title="Restore product?" description="The product returns as a draft so you can review it before publishing." size="sm" footer={<><Button variant="secondary" size="sm" onClick={() => setRestoreOpen(false)}>Cancel</Button><Button size="sm" disabled={busy} onClick={() => void archiveOrRestore("restore")}>Restore</Button></>}><p className="text-sm text-ink">{draft.name}</p></Dialog>
      <Dialog open={Boolean(movements)} onClose={() => setMovements(null)} title="Stock movements" size="lg" footer={<Button variant="secondary" size="sm" onClick={() => setMovements(null)}>Close</Button>}>
        {movements?.items.length === 0 ? <p className="py-6 text-center text-xs text-muted">No movements recorded.</p> : (
          <div className="divide-y divide-line">{movements?.items.map((item) => <div key={item.id} className="flex items-center justify-between gap-3 py-2 text-xs"><div><p className="font-medium text-ink">{item.movementType.replaceAll("_", " ")}</p><p className="text-muted">{item.reason} · {formatDate(item.movedAt, true)}</p></div><Badge variant={item.quantityDelta > 0 ? "success" : "neutral"}>{item.quantityDelta > 0 ? "+" : ""}{item.quantityDelta}</Badge></div>)}</div>
        )}
      </Dialog>
    </form>
  );
}

function Row({ label, value, mono }: { label: string; value: string; mono?: boolean }) {
  return <div className="flex items-center justify-between gap-3 border-b border-line pb-1.5 last:border-0 last:pb-0"><span className="text-muted">{label}</span><Badge variant="neutral" className={cn("truncate", mono && "font-mono text-[10px]")}>{value}</Badge></div>;
}
