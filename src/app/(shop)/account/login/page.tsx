"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";

export default function CustomerLoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setSubmitting(true);
    try {
      const res = await fetch("/api/v1/storefront/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });
      const json = (await res.json()) as { success: boolean; error?: { message?: string } };
      if (!res.ok || !json.success) {
        setError(json.error?.message || "Invalid email or password.");
        return;
      }
      router.push("/account");
      router.refresh();
    } catch {
      setError("Unable to sign in right now. Please try again.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto max-w-md border border-[var(--sf-border)] bg-[var(--sf-surface)] p-8 sm:p-10">
      <p className="text-[11px] uppercase tracking-[0.16em] text-[var(--sf-muted)]">Customer Account</p>
      <h1 className="mt-2 text-2xl font-light tracking-tight text-[var(--sf-ink)]">Sign in</h1>
      <p className="mt-2 text-xs text-[var(--sf-muted)]">Access your orders, saved addresses, and wishlist.</p>

      <form onSubmit={submit} className="mt-6 space-y-4">
        <div>
          <label className="mb-1.5 block text-[11px] uppercase tracking-[0.12em] text-[var(--sf-ink-soft)]">Email</label>
          <input
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="h-11 w-full border border-[var(--sf-border)] bg-[var(--sf-bg)] px-3 text-sm focus:border-[var(--sf-ink)] focus:outline-none"
          />
        </div>
        <div>
          <label className="mb-1.5 block text-[11px] uppercase tracking-[0.12em] text-[var(--sf-ink-soft)]">Password</label>
          <input
            type="password"
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="h-11 w-full border border-[var(--sf-border)] bg-[var(--sf-bg)] px-3 text-sm focus:border-[var(--sf-ink)] focus:outline-none"
          />
        </div>
        {error && <p className="text-xs text-rose-700">{error}</p>}
        <button
          type="submit"
          disabled={submitting}
          className="flex h-11 w-full items-center justify-center bg-[var(--sf-accent)] text-xs uppercase tracking-[0.14em] text-white transition-colors hover:bg-[var(--sf-accent-hover)] disabled:opacity-60"
        >
          {submitting ? "Signing in…" : "Sign In"}
        </button>
      </form>

      <p className="mt-6 border-t border-[var(--sf-border)] pt-5 text-center text-xs text-[var(--sf-muted)]">
        New to BeMotion?{" "}
        <Link href="/account/register" className="text-[var(--sf-ink)] underline underline-offset-4">
          Create an account
        </Link>
      </p>
    </div>
  );
}
