import { notFound } from "next/navigation";
import { PageHeader } from "@/components/ui/page-header";
import { ProductGrid } from "@/features/storefront/components";
import { getCollectionBySlug } from "@/server/storefront/data";

export const dynamic = "force-dynamic";

export default async function CollectionDetailPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const found = await getCollectionBySlug(slug);
  if (!found) notFound();
  return (
    <div className="space-y-8">
      <PageHeader eyebrow="Collection" title={found.collection.name} description={found.collection.description} />
      <ProductGrid products={found.products} />
    </div>
  );
}
