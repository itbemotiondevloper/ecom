import { notFound } from "next/navigation";
import { requireAdminPage } from "@/app/(admin)/admin/_lib/page-access";
import { PageHeader } from "@/components/ui/page-header";
import { getAdministrator } from "@/server/services/admin-users";
import { AdminUserDetails } from "@/features/admin/admin-user-details";

type Context = { params: Promise<{ id: string }> };
export default async function AdministratorDetailPage(context: Context) {
  const actor = await requireAdminPage("admin_users.view");
  const { id } = await context.params;
  let initial;
  try { initial = await getAdministrator(id); }
  catch { notFound(); }
  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Access control"
        title="Administrator details"
        description="Review profile information and control account access."
        breadcrumbs={[{ label: "Administrators", href: "/admin/users" }, { label: initial.email }]}
      />
      <AdminUserDetails initial={initial} canUpdate={actor.permissions.has("admin_users.update")} canSuspend={actor.permissions.has("admin_users.suspend")} canRevoke={actor.permissions.has("admin_users.revoke_sessions")} />
    </div>
  );
}
