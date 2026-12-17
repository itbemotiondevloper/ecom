"use client";

import { useState } from "react";
import { CheckCircle2 } from "lucide-react";

export default function ContactPage() {
  const [form, setForm] = useState({ name: "", email: "", phone: "", subject: "", message: "" });
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [sent, setSent] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setSubmitting(true);
    try {
      const res = await fetch("/api/v1/storefront/contact", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      const json = (await res.json()) as { success: boolean; error?: { message?: string } };
      if (!res.ok || !json.success) {
        setError(json.error?.message || "Unable to submit enquiry. Please check your details.");
        return;
      }
      setSent(true);
      setForm({ name: "", email: "", phone: "", subject: "", message: "" });
    } catch {
      setError("Network error while sending enquiry.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto max-w-2xl space-y-8 pb-12">
      <div className="border-b border-[var(--sf-border)] pb-6">
        <p className="text-[11px] uppercase tracking-[0.16em] text-[var(--sf-muted)]">Customer Care</p>
        <h1 className="mt-2 text-3xl font-light tracking-tight text-[var(--sf-ink)]">Contact Us</h1>
        <p className="mt-2 text-xs leading-6 text-[var(--sf-muted)]">
          Send us a message regarding orders, sizing, or general enquiries.
        </p>
      </div>

      {sent ? (
        <div className="border border-[var(--sf-border)] bg-[var(--sf-surface)] p-8">
          <div className="flex items-center gap-2 text-[var(--sf-ink)]">
            <CheckCircle2 size={18} />
            <p className="text-sm font-medium">Enquiry received</p>
          </div>
          <p className="mt-2 text-xs text-[var(--sf-muted)]">
            Thank you for reaching out. Our team will review your message shortly.
          </p>
          <button
            type="button"
            onClick={() => setSent(false)}
            className="mt-6 border border-[var(--sf-ink)] px-5 py-2 text-xs uppercase tracking-[0.12em] text-[var(--sf-ink)]"
          >
            Send Another Message
          </button>
        </div>
      ) : (
        <form onSubmit={submit} className="space-y-4 border border-[var(--sf-border)] bg-[var(--sf-surface)] p-6 sm:p-8">
          <div className="grid gap-4 sm:grid-cols-2">
            <input required placeholder="Your name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className="h-11 border border-[var(--sf-border)] bg-[var(--sf-bg)] px-3 text-xs focus:border-[var(--sf-ink)] focus:outline-none" />
            <input required type="email" placeholder="Email address" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} className="h-11 border border-[var(--sf-border)] bg-[var(--sf-bg)] px-3 text-xs focus:border-[var(--sf-ink)] focus:outline-none" />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <input placeholder="Phone (optional)" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} className="h-11 border border-[var(--sf-border)] bg-[var(--sf-bg)] px-3 text-xs focus:border-[var(--sf-ink)] focus:outline-none" />
            <input required placeholder="Subject" value={form.subject} onChange={(e) => setForm({ ...form, subject: e.target.value })} className="h-11 border border-[var(--sf-border)] bg-[var(--sf-bg)] px-3 text-xs focus:border-[var(--sf-ink)] focus:outline-none" />
          </div>
          <textarea required rows={5} placeholder="Message" value={form.message} onChange={(e) => setForm({ ...form, message: e.target.value })} className="w-full border border-[var(--sf-border)] bg-[var(--sf-bg)] p-3 text-xs focus:border-[var(--sf-ink)] focus:outline-none" />
          {error && <p className="text-xs text-rose-700">{error}</p>}
          <button
            type="submit"
            disabled={submitting}
            className="h-11 bg-[var(--sf-accent)] px-8 text-xs uppercase tracking-[0.14em] text-white transition-colors hover:bg-[var(--sf-accent-hover)] disabled:opacity-60"
          >
            {submitting ? "Sending…" : "Send Message"}
          </button>
        </form>
      )}
    </div>
  );
}
