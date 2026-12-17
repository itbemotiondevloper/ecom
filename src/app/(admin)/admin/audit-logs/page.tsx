import { requireAdminPage } from "@/app/(admin)/admin/_lib/page-access";
import { PageHeader } from "@/components/ui/page-header";
import { listAuditLogs } from "@/server/services/audit-queries";
import { AdminAuditTable } from "@/features/admin/admin-audit-table";

export default async function AuditLogsPage() {
  await requireAdminPage("audit_logs.view");
  const initial = await listAuditLogs({ limit: 25 });
  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Security"
        title="Audit logs"
        description="Append-only security and administrator activity. Events cannot be edited or deleted."
      />
      <AdminAuditTable initial={initial} />
    </div>
  );
}
