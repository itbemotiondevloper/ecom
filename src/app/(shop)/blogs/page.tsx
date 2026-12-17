import { PageHeader } from "@/components/ui/page-header";
import { BlogCard } from "@/features/storefront/components";
import { listPublishedBlogs } from "@/server/storefront/data";

export const dynamic = "force-dynamic";

export default async function BlogsPage() {
  const posts = await listPublishedBlogs(24);
  return (
    <div className="space-y-8">
      <PageHeader eyebrow="Journal" title="Stories and guides" description="Notes from the BeMotion team." />
      {posts.length === 0 ? <div className="rounded-2xl border border-dashed border-line bg-surface p-12 text-center text-sm text-muted">No articles published yet.</div> : (
        <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">{posts.map((post) => <BlogCard key={post.slug} post={post} />)}</div>
      )}
    </div>
  );
}
