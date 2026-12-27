"use client";

import { FormEvent, useMemo, useState } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase";

export default function SignupPage() {
  const supabase = useMemo(() => createClient(), []);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  async function handleSignup(event: FormEvent) {
    event.preventDefault();
    setLoading(true);
    setError("");
    setMessage("");

    const { error: signUpError } = await supabase.auth.signUp({
      email: email.trim(),
      password,
    });

    if (signUpError) {
      setError(signUpError.message);
      setLoading(false);
      return;
    }

    setMessage("Account created! Check your email to confirm, or sign in now.");
    setLoading(false);
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-[#f8f6ef] px-5 py-10 text-[#373b35]">
      <div className="w-full max-w-md rounded-3xl bg-[#fffefa] p-8 shadow-sm">
        <div className="mb-6 text-center">
          <h1 className="text-3xl font-bold tracking-tight text-[#8276c9]">
            highfive <span className="text-[#9bb89e]">✳</span>
          </h1>
          <p className="mt-1 text-sm text-[#89938b]">
            Progress is better together. Create your free account.
          </p>
        </div>

        <form onSubmit={handleSignup} className="space-y-4">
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
              className="w-full rounded-xl border border-[#e8e5dc] bg-[#faf9f4] px-4 py-3 text-sm outline-none focus:border-[#91ad96]"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-bold text-[#64695e]">
              Password
            </label>
            <input
              type="password"
              required
              minLength={6}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="At least 6 characters"
              className="w-full rounded-xl border border-[#e8e5dc] bg-[#faf9f4] px-4 py-3 text-sm outline-none focus:border-[#91ad96]"
            />
          </div>

          {error && (
            <p className="rounded-xl bg-[#fceeee] p-3 text-xs text-[#b94c4c]">
              {error}
            </p>
          )}

          {message && (
            <p className="rounded-xl bg-[#eaf4eb] p-3 text-xs text-[#43835e]">
              {message}
            </p>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full rounded-full bg-[#91ad96] py-3 text-sm font-bold text-white hover:bg-[#7e9c83] disabled:opacity-50"
          >
            {loading ? "Creating account..." : "Create account"}
          </button>
        </form>

        <p className="mt-6 text-center text-sm text-[#85877d]">
          Already have an account?{" "}
          <Link href="/login" className="font-semibold text-[#7165b5] underline">
            Sign in
          </Link>
        </p>

        <p className="mt-4 text-center text-xs text-[#a4aaa3]">
          By signing up, you agree to our{" "}
          <Link href="/privacy" className="underline hover:text-[#373b35]">
            Privacy Policy
          </Link>
          .
        </p>
      </div>
    </main>
  );
}
