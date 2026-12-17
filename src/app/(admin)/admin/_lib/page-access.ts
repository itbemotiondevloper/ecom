import "server-only";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { sessionCookieName, getCurrentAdminFromCookie, type CurrentAdmin } from "@/server/services/admin-auth";
import type { PermissionKey } from "@/server/security/permissions";

export async function requireAdminPage(permission?: PermissionKey): Promise<CurrentAdmin> {
  const cookieStore = await cookies();
  const admin = await getCurrentAdminFromCookie(cookieStore.get(sessionCookieName())?.value);
  if (!admin) redirect("/admin/login");
  if (permission && !admin.permissions.has(permission)) redirect("/admin/access-denied");
  return admin;
}
