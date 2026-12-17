import { ShieldAlert } from "lucide-react";
import Link from "next/link";
import { requireAdminPage } from "@/app/(admin)/admin/_lib/page-access";

export default async function AccessDeniedPage() {
  await requireAdminPage();
  return <div className="mx-auto max-w-xl rounded-2xl border border-slate-200 bg-white p-8 text-center"><ShieldAlert className="mx-auto text-amber-600" size={32} /><h1 className="mt-4 text-2xl font-semibold text-slate-950">You don’t have access to this page</h1><p className="mt-2 text-sm text-slate-500">Ask a Super Admin to review your administrator role and permissions.</p><Link href="/admin" className="mt-6 inline-flex rounded-xl bg-slate-950 px-4 py-2.5 text-sm font-medium text-white">Back to dashboard</Link></div>;
}
