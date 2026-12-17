import type { ReactNode } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { AdminShell, type ShellNotification } from "@/features/admin/admin-shell";
import { getCurrentAdminFromCookie, sessionCookieName } from "@/server/services/admin-auth";
import { listAuditLogs } from "@/server/services/audit-queries";

export const dynamic = "force-dynamic";

export default async function AdminLayout({ children }: Readonly<{ children: ReactNode }>) {
  const cookieStore = await cookies();
  const admin = await getCurrentAdminFromCookie(cookieStore.get(sessionCookieName())?.value);
  if (!admin) redirect("/admin/login");

  let notifications: ShellNotification[] = [];
  if (admin.permissions.has("audit_logs.view")) {
    try {
      const recent = await listAuditLogs({ limit: 8 });
      notifications = recent.items.map((item) => ({ id: item.id, action: item.action, resourceType: item.resourceType, actorId: item.actorId, timestamp: item.timestamp }));
    } catch {
      notifications = [];
    }
  }

  return (
    <AdminShell admin={{ uid: admin.uid, email: admin.email, displayName: admin.displayName, permissions: [...admin.permissions] }} notifications={notifications}>
      {children}
    </AdminShell>
  );
}
