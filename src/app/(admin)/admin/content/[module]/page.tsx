import { notFound } from "next/navigation";
import { requireAdminPage } from "@/app/(admin)/admin/_lib/page-access";
import { getContentModule } from "@/features/content/modules";
import { ContentManager } from "@/features/content/content-manager";
import { PageHeader } from "@/components/ui/page-header";
import { getStoreCurrency } from "@/server/services/store-settings";
import type { PermissionKey } from "@/server/security/permissions";

export const dynamic = "force-dynamic";

export default async function ContentModulePage({ params }: { params: Promise<{ module: string }> }) {
  const contentModule = getContentModule((await params).module);
  if (!contentModule) notFound();
  const admin = await requireAdminPage(contentModule.permissionView as PermissionKey);
  const currency = await getStoreCurrency();
  const canManage = admin.permissions.has(contentModule.permissionManage);
  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow={contentModule.group}
        title={contentModule.label}
        description={contentModule.description}
        actions={canManage ? undefined : <span className="rounded-full border border-line bg-surface-2 px-2.5 py-1 text-[11px] text-muted">Read only</span>}
      />
      <ContentManager module={contentModule} currency={currency} />
    </div>
  );
}
