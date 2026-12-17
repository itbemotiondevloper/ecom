"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { Eye, EyeOff, LoaderCircle, ShieldCheck } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";

const loginSchema = z.object({ email: z.string().trim().email().max(254), password: z.string().min(1).max(256) }).strict();
type LoginFields = z.infer<typeof loginSchema>;

interface Envelope { success: boolean; data?: { csrfToken: string }; error?: { message?: string }; }

export function LoginForm() {
  const router = useRouter();
  const [showPassword, setShowPassword] = useState(false);
  const [message, setMessage] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const { register, handleSubmit, formState: { errors } } = useForm<LoginFields>({ resolver: zodResolver(loginSchema), defaultValues: { email: "", password: "" } });

  const submit = async (values: LoginFields) => {
    setMessage(""); setSubmitting(true);
    try {
      const csrfResponse = await fetch("/api/v1/auth/csrf", { credentials: "same-origin", cache: "no-store" });
      const csrfBody = await csrfResponse.json() as Envelope;
      if (!csrfResponse.ok || !csrfBody.success || !csrfBody.data?.csrfToken) throw new Error("Could not initialize secure sign-in. Try again.");
      const response = await fetch("/api/v1/auth/session", {
        method: "POST", credentials: "same-origin", cache: "no-store",
        headers: { "Content-Type": "application/json", "X-CSRF-Token": csrfBody.data.csrfToken },
        body: JSON.stringify({ email: values.email, password: values.password }),
      });
      const body = await response.json() as Envelope;
      if (!response.ok || !body.success) throw new Error(body.error?.message ?? "Unable to sign in with this administrator account.");
      router.replace("/admin");
      router.refresh();
    } catch (error) {
      setMessage(error instanceof Error && error.message ? error.message : "Sign-in failed. Please try again.");
    } finally { setSubmitting(false); }
  };

  return (
    <form onSubmit={handleSubmit(submit)} className="space-y-5" noValidate>
      <div>
        <label htmlFor="email" className="mb-2 block text-sm font-medium text-slate-800">Email address</label>
        <input id="email" type="email" autoComplete="username" inputMode="email" {...register("email")} aria-invalid={Boolean(errors.email)} aria-describedby={errors.email ? "email-error" : undefined} className="h-12 w-full rounded-xl border border-slate-200 bg-white px-4 text-sm outline-none transition placeholder:text-slate-400 focus:border-indigo-500 focus:ring-4 focus:ring-indigo-100" placeholder="you@company.com" suppressHydrationWarning />
        {errors.email && <p id="email-error" className="mt-1 text-sm text-rose-600">Enter a valid email address.</p>}
      </div>
      <div>
        <div className="mb-2 flex items-center justify-between"><label htmlFor="password" className="text-sm font-medium text-slate-800">Password</label></div>
        <div className="relative">
          <input id="password" type={showPassword ? "text" : "password"} autoComplete="current-password" {...register("password")} aria-invalid={Boolean(errors.password)} aria-describedby={errors.password ? "password-error" : undefined} className="h-12 w-full rounded-xl border border-slate-200 bg-white px-4 pr-12 text-sm outline-none transition placeholder:text-slate-400 focus:border-indigo-500 focus:ring-4 focus:ring-indigo-100" placeholder="Enter your password" suppressHydrationWarning />
          <button type="button" onClick={() => setShowPassword((value) => !value)} aria-label={showPassword ? "Hide password" : "Show password"} className="absolute inset-y-0 right-0 grid w-12 place-items-center text-slate-500 hover:text-slate-900" suppressHydrationWarning>{showPassword ? <EyeOff size={18} /> : <Eye size={18} />}</button>
        </div>
        {errors.password && <p id="password-error" className="mt-1 text-sm text-rose-600">Enter your password.</p>}
      </div>
      {message && <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">{message}</p>}
      <button type="submit" disabled={submitting} className="flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-slate-950 px-4 text-sm font-semibold text-white shadow-sm transition hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-60" suppressHydrationWarning>
        {submitting ? <><LoaderCircle size={17} className="animate-spin" /> Signing in…</> : "Sign in securely"}
      </button>
      <p className="flex items-center justify-center gap-2 text-xs text-slate-500"><ShieldCheck size={14} /> Access is limited to active BeMotion administrators.</p>
    </form>
  );
}
