import { requireAdminPage } from "@/app/(admin)/admin/_lib/page-access";
import { PageHeader } from "@/components/ui/page-header";
import { ProfileClient } from "@/features/admin/profile-client";

export const dynamic = "force-dynamic";

export default async function AdminProfilePage() {
  const admin = await requireAdminPage();
  return (
    <div className="space-y-5">
      <PageHeader eyebrow="Account" title="Your profile" description="Update your display name and review your session permissions." />
      <ProfileClient
        uid={admin.uid}
        email={admin.email}
        displayName={admin.displayName}
        roleIds={admin.roleIds}
        isSuperAdmin={admin.isSuperAdmin}
        permissionCount={admin.permissions.size}
      />
    </div>
  );
}
