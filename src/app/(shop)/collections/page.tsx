import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { PageHeader } from "@/components/ui/page-header";
import { listCollections } from "@/server/storefront/data";
import { Badge } from "@/components/ui/badge";

export const dynamic = "force-dynamic";

export default async function CollectionsPage() {
  const collections = await listCollections();
  return (
    <div className="space-y-8">
      <PageHeader eyebrow="Merchandising" title="Collections" description="Curated edits from the BeMotion catalogue." />
      {collections.length === 0 ? <div className="rounded-2xl border border-dashed border-line bg-surface p-12 text-center text-sm text-muted">No collections published yet.</div> : (
        <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
          {collections.map((collection) => (
            <Link key={collection.slug} href={`/collections/${collection.slug}`} className="group flex min-h-48 flex-col justify-between rounded-2xl border border-line bg-surface p-6 transition hover:-translate-y-0.5 hover:border-brand hover:shadow-pop">
              <div>
                {collection.featured && <Badge variant="brand">Featured</Badge>}
                <h2 className="mt-2 text-lg font-semibold text-ink">{collection.name}</h2>
                <p className="mt-2 line-clamp-3 text-sm leading-6 text-muted">{collection.description || "A hand-picked selection of products."}</p>
              </div>
              <span className="mt-6 inline-flex items-center gap-1 text-xs font-medium text-brand">Browse collection <ArrowRight className="size-3.5 transition group-hover:translate-x-0.5" /></span>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
