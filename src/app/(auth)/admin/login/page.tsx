import { redirect } from "next/navigation";
import { cookies } from "next/headers";
import { ArrowLeft, ArrowUpRight, ShieldCheck } from "lucide-react";
import Link from "next/link";
import { sessionCookieName, getCurrentAdminFromCookie } from "@/server/services/admin-auth";
import { LoginForm } from "@/features/auth/login-form";

export const dynamic = "force-dynamic";

export default async function AdminLoginPage() {
  const cookieStore = await cookies();
  if (await getCurrentAdminFromCookie(cookieStore.get(sessionCookieName())?.value)) redirect("/admin");
  return (
    <main className="grid min-h-screen bg-[#f7f8fb] lg:grid-cols-[1.1fr_0.9fr]">
      <section className="relative hidden overflow-hidden bg-slate-950 px-12 py-10 text-white lg:flex lg:flex-col lg:justify-between xl:px-20">
        <div className="absolute -right-32 -top-24 h-96 w-96 rounded-full bg-indigo-500/20 blur-3xl" />
        <Link href="/" className="relative inline-flex w-fit items-center gap-3 text-lg font-semibold tracking-tight"><span className="grid h-10 w-10 place-items-center rounded-xl bg-white text-slate-950">B</span> BeMotion <span className="font-normal text-slate-400">Commerce</span></Link>
        <div className="relative max-w-xl pb-10">
          <div className="mb-7 inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/5 px-3 py-1.5 text-xs text-slate-300"><ShieldCheck size={14} className="text-indigo-300" /> Administrator workspace</div>
          <h1 className="text-5xl font-semibold leading-[1.08] tracking-tight xl:text-6xl">A calmer way to run your commerce business.</h1>
          <p className="mt-6 max-w-lg text-base leading-7 text-slate-400">Sign in to manage administrator access, roles and security activity in one protected workspace.</p>
        </div>
        <p className="relative text-xs text-slate-500">BeMotion Commerce · Secure administration</p>
      </section>
      <section className="flex min-h-screen flex-col px-5 py-6 sm:px-10 lg:px-14 xl:px-24">
        <div className="flex items-center justify-between lg:justify-end"><Link href="/" className="flex items-center gap-2 text-sm text-slate-500 hover:text-slate-900 lg:hidden"><ArrowLeft size={16} /> Home</Link><span className="text-xs font-medium uppercase tracking-[0.15em] text-slate-400">Admin portal</span></div>
        <div className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center py-12">
          <div className="mb-8 lg:hidden"><span className="grid h-12 w-12 place-items-center rounded-2xl bg-slate-950 text-lg font-semibold text-white">B</span></div>
          <p className="text-sm font-semibold text-indigo-700">Welcome back</p>
          <h2 className="mt-2 text-3xl font-semibold tracking-tight text-slate-950">Sign in to BeMotion</h2>
          <p className="mt-3 mb-8 text-sm leading-6 text-slate-500">Use your administrator account to continue. Accounts must be invited, verified and activated.</p>
          <LoginForm />
          <p className="mt-8 text-center text-xs leading-5 text-slate-400">Need access? Contact your Super Admin for an invitation.</p>
        </div>
        <div className="flex justify-between border-t border-slate-200 py-5 text-xs text-slate-400"><span>© BeMotion Commerce</span><Link href="/api/v1/health" className="inline-flex items-center gap-1 hover:text-slate-700">Service status <ArrowUpRight size={12} /></Link></div>
      </section>
    </main>
  );
}
