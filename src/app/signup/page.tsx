"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Sparkles } from "lucide-react";
import { createClient } from "@/lib/supabase";
import { ensureStarterFollows } from "@/lib/autoFollow";

function buildUsername(raw: string, email: string) {
  const base = (raw.trim() || email.split("@")[0] || "member")
    .toLowerCase()
    .replace(/^@/, "")
    .replace(/[^a-z0-9_]/g, "");
  const suffix = Math.floor(1000 + Math.random() * 9000);
  return raw.trim() ? base || `member${suffix}` : `${base || "member"}${suffix}`;
}

export default function SignupPage() {
  const supabase = useMemo(() => createClient(), []);
  const router = useRouter();

  const [username, setUsername] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  async function handleSignup(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setMessage("");

    if (!email.trim() || !password) {
      setError("Please enter both an email and password.");
      return;
    }

    setLoading(true);

    const cleanUsername = buildUsername(username, email);

    const { data, error: signupError } = await supabase.auth.signUp({
          email: email.trim(),
          password,
          options: {
            data: {
              username: cleanUsername,
              display_name: cleanUsername,
            },
          },
        });

        if (signupError) {
          setError(signupError.message);
          setLoading(false);
          return;
        }

        if (data.user?.id) {
          await ensureStarterFollows(supabase, data.user.id);
        }

    if (signupError) {
      setError(signupError.message);
      setLoading(false);
      return;
    }

    // If email confirmation is off and the user is signed in immediately:
    if (data.user && data.session) {
      const { error: profileError } = await supabase.from("profiles").upsert({
        id: data.user.id,
        username: cleanUsername,
        display_name: cleanUsername,
      });

      if (profileError) {
        setError(profileError.message);
        setLoading(false);
        return;
      }

      router.push("/");
      router.refresh();
      return;
    }

    setMessage(
      `Account created! Check your email to confirm your account. Your username will be @${cleanUsername}.`
    );
    setLoading(false);
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-hf-bg px-5 py-10 text-hf-text">
      <div className="w-full max-w-md rounded-3xl border border-hf-border bg-hf-card p-8 shadow-sm">
        <div className="mb-6 text-center">
          <div className="inline-flex items-center gap-1.5">
            <h1 className="text-3xl font-bold tracking-tight text-hf-text">
              highfive
            </h1>
            <Sparkles className="h-5 w-5 text-hf-primary" aria-hidden="true" />
          </div>
          <p className="mt-1.5 text-sm text-hf-secondary">
            Create your account to start building momentum.
          </p>
        </div>

        <form onSubmit={handleSignup} className="space-y-4">
          <div>
            <label
              htmlFor="username"
              className="mb-1.5 block text-xs font-semibold text-hf-secondary"
            >
              Username (optional — we&apos;ll make one if blank)
            </label>
            <input
              id="username"
              type="text"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="e.g. alex_goals"
              autoComplete="username"
              className="w-full rounded-xl border border-hf-border bg-hf-bg px-4 py-3 text-sm text-hf-text outline-none transition-colors focus:border-hf-primary"
            />
          </div>

          <div>
            <label
              htmlFor="email"
              className="mb-1.5 block text-xs font-semibold text-hf-secondary"
            >
              Email
            </label>
            <input
              id="email"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              autoComplete="email"
              className="w-full rounded-xl border border-hf-border bg-hf-bg px-4 py-3 text-sm text-hf-text outline-none transition-colors focus:border-hf-primary"
            />
          </div>

          <div>
            <label
              htmlFor="password"
              className="mb-1.5 block text-xs font-semibold text-hf-secondary"
            >
              Password
            </label>
            <input
              id="password"
              type="password"
              required
              minLength={6}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="At least 6 characters"
              autoComplete="new-password"
              className="w-full rounded-xl border border-hf-border bg-hf-bg px-4 py-3 text-sm text-hf-text outline-none transition-colors focus:border-hf-primary"
            />
          </div>

          {error && (
            <p className="rounded-xl bg-[var(--hf-danger-bg)] p-3 text-xs font-medium text-[var(--hf-danger)]">
              {error}
            </p>
          )}

          {message && (
            <p className="rounded-xl border border-hf-border bg-hf-surface p-3 text-xs font-medium text-hf-deep">
              {message}
            </p>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full rounded-full bg-hf-primary px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-hf-primary-hover disabled:opacity-60"
          >
            {loading ? "Creating account..." : "Create account"}
          </button>
        </form>

        <p className="mt-6 text-center text-sm text-hf-secondary">
          Already have an account?{" "}
          <Link
            href="/login"
            className="font-semibold text-hf-primary hover:underline"
          >
            Log in
          </Link>
        </p>
      </div>
    </main>
  );
}
