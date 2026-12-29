"use client";

import { useMemo, useState } from "react";
import { createClient } from "@/lib/supabase";
import { ensureStarterFollows } from "@/lib/autoFollow";

export default function LoginPage() {
  const supabase = useMemo(() => createClient(), []);

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setLoading(true);

    const { data, error: signInError } = await supabase.auth.signInWithPassword({
          email: email.trim(),
          password,
        });

        if (signInError) {
          setError(signInError.message);
          setLoading(false);
          return;
        }

        if (data.user?.id) {
          await ensureStarterFollows(supabase, data.user.id);
        }

        window.location.href = location.protocol === "capacitor:" ? "#/today" : "/";
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-hf-bg px-5 py-10 text-hf-text">
      <div className="w-full max-w-md rounded-3xl border border-hf-border bg-hf-card p-6 shadow-sm sm:p-8">
        <div className="mb-6">
          <a
            href="/"
            className="inline-flex items-center gap-2 text-2xl font-bold tracking-tight text-hf-primary"
          >
            highfive
            <span className="inline-block h-2 w-2 rounded-full bg-hf-primary" />
          </a>
          <h1 className="mt-4 text-2xl font-bold tracking-tight text-hf-text">
            Welcome back
          </h1>
          <p className="mt-1 text-sm text-hf-secondary">
            Sign in to continue your goals and check-ins.
          </p>
        </div>

        <form onSubmit={handleLogin} className="space-y-4">
          <div>
            <label
              htmlFor="login-email"
              className="mb-1.5 block text-xs font-semibold text-hf-secondary"
            >
              Email
            </label>
            <input
              id="login-email"
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              className="w-full rounded-xl border border-hf-border bg-hf-surface px-4 py-3 text-sm text-hf-text placeholder:text-hf-secondary/70 outline-none focus:border-hf-primary"
            />
          </div>

          <div>
            <label
              htmlFor="login-password"
              className="mb-1.5 block text-xs font-semibold text-hf-secondary"
            >
              Password
            </label>
            <input
              id="login-password"
              type="password"
              required
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Enter your password"
              className="w-full rounded-xl border border-hf-border bg-hf-surface px-4 py-3 text-sm text-hf-text placeholder:text-hf-secondary/70 outline-none focus:border-hf-primary"
            />
          </div>

          {error && (
            <p className="rounded-xl bg-[var(--hf-danger-bg)] px-3.5 py-2.5 text-xs font-medium text-[var(--hf-danger)]">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full rounded-xl bg-hf-primary px-4 py-3 text-sm font-semibold text-white transition hover:bg-hf-primary-hover disabled:opacity-60"
          >
            {loading ? "Signing in..." : "Sign in"}
          </button>
        </form>

        <div className="mt-6 flex items-center justify-between border-t border-hf-border pt-4 text-xs text-hf-secondary">
          <span>
            New here?{" "}
            <a
              href="/signup"
              className="font-semibold text-hf-primary hover:underline"
            >
              Create an account
            </a>
          </span>
          <a href="/privacy" className="underline hover:text-hf-text">
            Privacy Policy
          </a>
        </div>
      </div>
    </main>
  );
}
