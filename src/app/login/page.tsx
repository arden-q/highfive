
"use client";

import { useState } from "react";
import { createClient } from "@/lib/supabase";

export default function LoginPage() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(false);

  async function handleLogin(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setLoading(true);
    setMessage("");

    const supabase = createClient();

    const { error } = await supabase.auth.signInWithPassword({
      email,
      password,
    });

    setLoading(false);

    if (error) {
      setMessage(error.message);
      return;
    }

    window.location.href = "/";
  }

  return (
    <main className="min-h-screen bg-[#faf8f2] flex items-center justify-center p-6">
      <form
        onSubmit={handleLogin}
        className="w-full max-w-md rounded-3xl bg-white p-8 shadow-sm space-y-5"
      >
        <div className="text-center">
          <h1 className="text-4xl font-bold text-[#354b3d]">highfive</h1>
          <p className="mt-2 text-gray-500">Welcome back!</p>
        </div>

        <input
          required
          type="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="Email address"
          className="w-full rounded-xl border p-3"
        />

        <input
          required
          type="password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          placeholder="Password"
          className="w-full rounded-xl border p-3"
        />

        <button
          disabled={loading}
          className="w-full rounded-xl bg-[#a8c5a2] p-3 font-semibold text-[#263c2c] disabled:opacity-50"
        >
          {loading ? "Logging in..." : "Log in"}
        </button>

        {message && (
          <p className="text-center text-sm text-red-600">{message}</p>
        )}

        <p className="text-center text-sm text-gray-500">
          New to Highfive? <a href="/signup" className="underline">Sign up</a>
        </p>
      </form>
    </main>
  );
}
