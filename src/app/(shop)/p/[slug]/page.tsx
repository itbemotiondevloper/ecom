import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { PageHeader } from "@/components/ui/page-header";
import { getPageBySlug } from "@/server/storefront/data";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const page = await getPageBySlug(slug);
  return page ? { title: page.seoTitle || page.title, description: page.seoDescription } : { title: "Page" };
}

export default async function StorefrontContentPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const page = await getPageBySlug(slug);
  if (!page) notFound();
  return (
    <article className="mx-auto max-w-3xl space-y-8">
      <PageHeader eyebrow="BeMotion" title={page.title} />
      <div className="whitespace-pre-wrap text-sm leading-7 text-ink-soft">{page.body}</div>
    </article>
  );
}
