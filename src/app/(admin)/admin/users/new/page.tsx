import { requireAdminPage } from "@/app/(admin)/admin/_lib/page-access";
import { PageHeader } from "@/components/ui/page-header";
import { AdminInviteForm } from "@/features/admin/admin-invite-form";

export default async function InviteAdminPage() {
  const admin = await requireAdminPage("admin_users.create");
  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Access control"
        title="Invite administrator"
        description="Create an identity and grant only the access this person needs."
        breadcrumbs={[{ label: "Administrators", href: "/admin/users" }, { label: "Invite" }]}
      />
      <AdminInviteForm canAssignRoles={admin.permissions.has("admin_users.assign_roles")} />
    </div>
  );
}
