import { requireAdminPage } from "@/app/(admin)/admin/_lib/page-access";
import { PageHeader } from "@/components/ui/page-header";
import { MediaClient } from "@/features/media/media-client";

export const dynamic = "force-dynamic";

export default async function MediaPage() {
  const admin = await requireAdminPage("media.view");
  return (
    <div className="space-y-5">
      <PageHeader eyebrow="Content" title="Media library" description="Images and video stored in Cloudinary with validated, server-signed uploads." />
      <MediaClient canUpload={admin.permissions.has("media.upload")} canUpdate={admin.permissions.has("media.update")} canDelete={admin.permissions.has("media.delete")} />
    </div>
  );
}
