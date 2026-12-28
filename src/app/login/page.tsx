"use client";

import { FormEvent, useMemo, useState } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase";

export default function LoginPage() {
  const supabase = useMemo(() => createClient(), []);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function handleLogin(event: FormEvent) {
    event.preventDefault();
    setLoading(true);
    setError("");

    const { error: signInError } = await supabase.auth.signInWithPassword({
      email: email.trim(),
      password,
    });

    if (signInError) {
      setError(signInError.message);
      setLoading(false);
      return;
    }

    window.location.href = "/";
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-hf-bg px-5 py-10 text-hf-text">
      <div className="w-full max-w-md rounded-3xl bg-hf-card p-8 shadow-sm">
        <div className="mb-6 text-center">
          <h1 className="text-3xl font-bold tracking-tight text-hf-primary">
            highfive <span className="text-hf-primary">✳</span>
          </h1>
          <p className="mt-1 text-sm text-hf-secondary">
            Welcome back. Sign in to keep your streak going.
          </p>
        </div>

        <form onSubmit={handleLogin} className="space-y-4">
          <div>
            <label className="mb-1 block text-xs font-bold text-[#64695e]">
              Email
            </label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              className="w-full rounded-xl border border-hf-border bg-[#faf9f4] px-4 py-3 text-sm outline-none focus:border-hf-primary"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-bold text-[#64695e]">
              Password
            </label>
            <input
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              className="w-full rounded-xl border border-hf-border bg-[#faf9f4] px-4 py-3 text-sm outline-none focus:border-hf-primary"
            />
          </div>

          {error && (
            <p className="rounded-xl bg-[#fceeee] p-3 text-xs text-[#b94c4c]">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full rounded-full bg-hf-primary py-3 text-sm font-bold text-white hover:bg-hf-primary-hover disabled:opacity-50"
          >
            {loading ? "Signing in..." : "Sign in"}
          </button>
        </form>

        <p className="mt-6 text-center text-sm text-hf-secondary">
          Don&apos;t have an account?{" "}
          <Link href="/signup" className="font-semibold text-hf-primary underline">
            Sign up
          </Link>
        </p>

        <p className="mt-4 text-center text-xs text-[#a4aaa3]">
          <Link href="/privacy" className="underline hover:text-hf-text">
            Privacy Policy
          </Link>
        </p>
      </div>
    </main>
  );
}
