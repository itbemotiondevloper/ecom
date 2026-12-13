import { Activity, ArrowUpRight, Boxes, ShieldCheck } from "lucide-react";
import Link from "next/link";

const foundation = [
  { icon: ShieldCheck, title: "Server-first security", description: "Authentication, permissions, and privileged data access belong on the server." },
  { icon: Boxes, title: "Modular monolith", description: "Features remain cohesive while sharing clear application boundaries." },
  { icon: Activity, title: "Observable APIs", description: "Versioned endpoints use request IDs and predictable response envelopes." },
];

export default function Home() {
  return (
    <main className="min-h-screen bg-[#f7f8fa] text-slate-950">
      <div className="mx-auto flex min-h-screen max-w-6xl flex-col px-6 py-8 sm:px-10">
        <header className="flex items-center justify-between border-b border-slate-200 pb-6">
          <Link className="text-lg font-semibold tracking-tight" href="/">BeMotion <span className="font-normal text-slate-500">Commerce</span></Link>
          <span className="rounded-full border border-slate-200 bg-white px-3 py-1 text-xs font-medium text-slate-600">Platform foundation</span>
        </header>
        <section className="grid flex-1 items-center gap-12 py-16 lg:grid-cols-[1.2fr_0.8fr]">
          <div>
            <p className="mb-5 text-sm font-semibold uppercase tracking-[0.18em] text-indigo-700">Operations workspace · Phase 1</p>
            <h1 className="max-w-2xl text-4xl font-semibold leading-tight tracking-tight sm:text-6xl">A dependable foundation for commerce operations.</h1>
            <p className="mt-6 max-w-xl text-lg leading-8 text-slate-600">The platform shell and server architecture are ready to grow into a secure administration system. Business modules will be introduced in later phases.</p>
            <Link href="/api/v1/health" className="mt-9 inline-flex items-center gap-2 rounded-lg bg-slate-950 px-5 py-3 text-sm font-medium text-white transition hover:bg-indigo-700">Check API health <ArrowUpRight size={16} /></Link>
          </div>
          <div className="space-y-3">
            {foundation.map(({ icon: Icon, title, description }) => <article key={title} className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm shadow-slate-200/40"><Icon className="mb-4 text-indigo-700" size={20} /><h2 className="font-semibold">{title}</h2><p className="mt-2 text-sm leading-6 text-slate-600">{description}</p></article>)}
          </div>
        </section>
        <footer className="border-t border-slate-200 py-5 text-xs text-slate-500">BeMotion Commerce · Internal administration platform</footer>
      </div>
    </main>
  );
}
