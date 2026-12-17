"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { ChevronLeft, ChevronRight, ImageIcon, Plus, RefreshCw, Search } from "lucide-react";
import { apiFetch } from "@/lib/api/client";
import { formatCurrency, formatDate } from "@/lib/format";
import { StatusBadge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/form";
import { type CategoryOption } from "@/features/admin/category-tree-picker";
import { type EntityOption } from "@/features/admin/entity-multi-select";
import { ProductEditor, type AttributeEditorOption } from "@/features/admin/product-editor";
import { Card } from "@/components/ui/card";
import { Table, TableWrapper, TBody, TD, TH, THead, TR } from "@/components/ui/table";
import { EmptyState, ErrorState, TableSkeleton } from "@/components/ui/feedback";

type ProductRow = { id: string; name: string; sku: string; slug: string; publicationStatus: string; featured: boolean; sellingPriceMinor: number | null; currency: string | null; createdAt: string };

export function ProductsClient({ canCreate }: { canCreate: boolean }) {
  const [items, setItems] = useState<ProductRow[]>([]);
  const [nextCursor, setNextCursor] = useState<string | undefined>();
  const [history, setHistory] = useState<(string | undefined)[]>([undefined]);
  const [pageIndex, setPageIndex] = useState(0);
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [reloadKey, setReloadKey] = useState(0);

  const load = useCallback(async (cursor?: string) => {
    if (!cursor) { setHistory([undefined]); setPageIndex(0); }
    setLoading(true); setError("");
    try {
      const params = new URLSearchParams({ limit: "25" });
      if (cursor) params.set("cursor", cursor);
      if (search.trim()) params.set("search", search.trim());
      if (status) params.set("status", status);
      const result = await apiFetch<{ items: ProductRow[]; nextCursor?: string | null }>(`/api/v1/admin/products?${params.toString()}`);
      setItems(result.items); setNextCursor(result.nextCursor ?? undefined);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not load products.");
    } finally { setLoading(false); }
  }, [search, status]);

  useEffect(() => {
    const timer = setTimeout(() => { void load(undefined); }, 300);
    return () => clearTimeout(timer);
  }, [load, reloadKey]);

  return (
    <Card>
      <div className="flex flex-col gap-2 border-b border-line p-3 sm:flex-row sm:items-center">
        <div className="flex flex-1 items-center gap-2">
          <div className="relative flex-1 sm:max-w-xs">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted" />
            <Input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search products…" className="h-8 pl-8 text-xs" />
          </div>
          <Select value={status} onChange={(event) => setStatus(event.target.value)} className="h-8 w-auto text-xs">
            <option value="">All statuses</option>
            {["draft", "published", "archived"].map((value) => <option key={value} value={value}>{value}</option>)}
          </Select>
          <Button variant="ghost" size="icon-sm" aria-label="Refresh" onClick={() => setReloadKey((value) => value + 1)} disabled={loading}><RefreshCw className={loading ? "animate-spin" : undefined} /></Button>
        </div>
        <div className="flex items-center gap-2">
          <span className="text-[11px] text-muted">{items.length} on this page</span>
          {canCreate && <Link href="/admin/products/new" className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-brand px-2.5 text-xs font-medium text-white shadow-sm hover:bg-brand-strong"><Plus className="size-3.5" /> Add product</Link>}
        </div>
      </div>

      {loading ? <TableSkeleton rows={6} columns={5} /> : error ? <ErrorState description={error} onRetry={() => setReloadKey((value) => value + 1)} /> : items.length === 0 ? (
        <EmptyState
          icon={<ImageIcon className="size-5" />}
          title="No products yet"
          description="Add your first product to begin building the catalog."
          action={canCreate ? <Link href="/admin/products/new" className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-brand px-2.5 text-xs font-medium text-white"><Plus className="size-3.5" /> Add product</Link> : undefined}
        />
      ) : (
        <>
          <TableWrapper>
            <Table className="min-w-[720px]">
              <THead><TR><TH>Product</TH><TH>SKU</TH><TH className="text-right">Selling price</TH><TH>Status</TH><TH>Created</TH></TR></THead>
              <TBody>
                {items.map((item) => (
                  <TR key={item.id}>
                    <TD>
                      <Link href={`/admin/products/${item.id}`} className="font-medium text-ink hover:text-brand">{item.name}</Link>
                      <p className="text-[11px] text-muted">/{item.slug}{item.featured ? " · featured" : ""}</p>
                    </TD>
                    <TD className="text-xs text-ink-soft">{item.sku || "—"}</TD>
                    <TD className="text-right font-medium text-ink tabular-nums">{item.sellingPriceMinor === null || !item.currency ? "—" : formatCurrency(item.sellingPriceMinor, item.currency, { maximumFractionDigits: 2 })}</TD>
                    <TD><StatusBadge status={item.publicationStatus} /></TD>
                    <TD className="whitespace-nowrap text-xs text-muted">{formatDate(item.createdAt)}</TD>
                  </TR>
                ))}
              </TBody>
            </Table>
          </TableWrapper>
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line px-4 py-3">
            <p className="text-xs text-muted">Page {pageIndex + 1} · {items.length} shown</p>
            <div className="flex items-center gap-2">
              <Button variant="secondary" size="sm" disabled={pageIndex === 0 || loading} onClick={() => { const next = pageIndex - 1; setPageIndex(next); void load(history[next]); }}><ChevronLeft /> Previous</Button>
              <Button variant="secondary" size="sm" disabled={!nextCursor || loading} onClick={() => { const cursor = nextCursor; setHistory((current) => [...current.slice(0, pageIndex + 1), cursor]); setPageIndex((value) => value + 1); void load(cursor); }}>Next <ChevronRight /></Button>
            </div>
          </div>
        </>
      )}
    </Card>
  );
}

export function ProductCreateForm({ categories, brands, collections, attributes, relatedProducts, canPublish }: {
  categories: CategoryOption[];
  brands: EntityOption[];
  collections: EntityOption[];
  attributes: AttributeEditorOption[];
  relatedProducts: EntityOption[];
  canPublish: boolean;
}) {
  return (
    <ProductEditor
      categories={categories}
      brands={brands}
      collections={collections}
      attributes={attributes}
      relatedProducts={relatedProducts}
      canEdit
      canPublish={canPublish}
      canArchive={false}
      canAdjustInventory={false}
      canViewMovements={false}
    />
  );
}
