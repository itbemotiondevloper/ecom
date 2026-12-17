import { requireAdminPage } from "@/app/(admin)/admin/_lib/page-access";
import { PageHeader } from "@/components/ui/page-header";
import { AdminRoleEditor } from "@/features/admin/admin-roles-ui";

export default async function NewRolePage() {
  const admin = await requireAdminPage("roles.create");
  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Access control"
        title="Create a role"
        description="Grant only permissions you are authorized to delegate."
        breadcrumbs={[{ label: "Roles", href: "/admin/roles" }, { label: "New role" }]}
      />
      <AdminRoleEditor canEdit={admin.permissions.has("roles.create")} canArchive={false} />
    </div>
  );
}
