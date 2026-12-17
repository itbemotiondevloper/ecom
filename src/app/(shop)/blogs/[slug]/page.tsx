import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { PageHeader } from "@/components/ui/page-header";
import { getBlogBySlug } from "@/server/storefront/data";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const post = await getBlogBySlug(slug);
  return post ? { title: post.title, description: post.excerpt } : { title: "Article" };
}

export default async function BlogDetailPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const post = await getBlogBySlug(slug);
  if (!post) notFound();
  return (
    <article className="mx-auto max-w-3xl space-y-8">
      <PageHeader eyebrow={`${post.category || "Journal"} · ${new Date(post.publishedAt).toLocaleDateString(undefined, { day: "2-digit", month: "long", year: "numeric" })}`} title={post.title} description={post.excerpt} />
      {post.coverImageUrl && (
        <div className="aspect-[16/9] overflow-hidden rounded-2xl border border-line bg-surface-3">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={post.coverImageUrl} alt={post.title} className="h-full w-full object-cover" />
        </div>
      )}
      <div className="whitespace-pre-wrap text-sm leading-7 text-ink-soft">{post.body}</div>
      <p className="border-t border-line pt-4 text-xs text-muted">Written by {post.author || "BeMotion team"}</p>
    </article>
  );
}
