import Link from "next/link";
import { Plus } from "lucide-react";
import { requireAdminPage } from "@/app/(admin)/admin/_lib/page-access";
import { PageHeader } from "@/components/ui/page-header";
import { listRoles } from "@/server/services/admin-roles";
import { AdminRolesTable } from "@/features/admin/admin-roles-ui";

export default async function AdminRolesPage() {
  const admin = await requireAdminPage("roles.view");
  const initial = await listRoles({ limit: 100 }, admin);
  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Access control"
        title="Roles & permissions"
        description="System roles are protected; custom roles can grant only permissions you hold."
        actions={admin.permissions.has("roles.create") ? <Link href="/admin/roles/new" className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-brand px-3.5 text-sm font-medium text-white shadow-sm hover:bg-brand-strong"><Plus className="size-4" /> Create role</Link> : undefined}
      />
      <section className="overflow-hidden rounded-xl border border-line bg-surface"><AdminRolesTable initial={initial} /></section>
    </div>
  );
}
