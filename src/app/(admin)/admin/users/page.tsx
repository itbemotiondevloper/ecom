import Link from "next/link";
import { UserPlus } from "lucide-react";
import { requireAdminPage } from "@/app/(admin)/admin/_lib/page-access";
import { PageHeader } from "@/components/ui/page-header";
import { listAdministrators } from "@/server/services/admin-users";
import { AdminUsersTable } from "@/features/admin/admin-users-table";

export default async function AdminUsersPage() {
  const admin = await requireAdminPage("admin_users.view");
  const initial = await listAdministrators({ limit: 25 });
  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Access control"
        title="Administrators"
        description="Provision accounts and manage access for your team."
        actions={admin.permissions.has("admin_users.create") ? <Link href="/admin/users/new" className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-brand px-3.5 text-sm font-medium text-white shadow-sm hover:bg-brand-strong"><UserPlus className="size-4" /> Invite admin</Link> : undefined}
      />
      <AdminUsersTable initial={initial} canInvite={admin.permissions.has("admin_users.create")} canAssignRoles={admin.permissions.has("admin_users.assign_roles")} canSuspend={admin.permissions.has("admin_users.suspend")} canRevokeSessions={admin.permissions.has("admin_users.revoke_sessions")} />
    </div>
  );
}
