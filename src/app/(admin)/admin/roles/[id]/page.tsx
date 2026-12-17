import { notFound } from "next/navigation";
import { requireAdminPage } from "@/app/(admin)/admin/_lib/page-access";
import { PageHeader } from "@/components/ui/page-header";
import { getRole } from "@/server/services/admin-roles";
import { AdminRoleEditor } from "@/features/admin/admin-roles-ui";

type Context = { params: Promise<{ id: string }> };
export default async function RoleDetailPage(context: Context) {
  const admin = await requireAdminPage("roles.view");
  const { id } = await context.params;
  let initial;
  try { initial = await getRole(id); }
  catch { notFound(); }
  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Access control"
        title={initial.name}
        description={`${initial.isSystemRole ? "Protected system role" : "Custom role"} · ${initial.assignedAdminCount} assigned administrators`}
        breadcrumbs={[{ label: "Roles", href: "/admin/roles" }, { label: initial.name }]}
      />
      <AdminRoleEditor initial={initial} canEdit={admin.permissions.has("roles.update")} canArchive={admin.permissions.has("roles.archive")} />
    </div>
  );
}
