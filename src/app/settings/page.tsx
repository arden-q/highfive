"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Moon, Sun, UserRound, Shield } from "lucide-react";

export default function SettingsPage() {
  const [isLight, setIsLight] = useState(false);

  useEffect(() => {
    setIsLight(localStorage.getItem("hf_theme") !== "dark");
  }, []);

  function setTheme(theme: "dark" | "light") {
    if (theme === "light") {
      document.documentElement.classList.add("light");
      localStorage.setItem("hf_theme", "light");
      setIsLight(true);
    } else {
      document.documentElement.classList.remove("light");
      localStorage.setItem("hf_theme", "dark");
      setIsLight(false);
    }
  }

  return (
    <main className="min-h-screen bg-hf-bg px-5 py-8 pb-24 text-hf-text">
      <div className="mx-auto max-w-2xl">
        <header className="mb-8 flex items-center justify-between">
          <div>
            <h1 className="text-3xl font-bold tracking-tight">Settings</h1>
            <p className="mt-1 text-sm text-hf-secondary">Highfive 2.3</p>
          </div>
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 rounded-full border border-hf-border bg-hf-card px-4 py-2 text-sm font-semibold text-hf-text hover:bg-hf-surface"
          >
            <ArrowLeft className="h-4 w-4" />
            Dashboard
          </Link>
        </header>

        <Link
          href="/today?reminders=1"
          className="mb-5 block rounded-3xl border border-hf-border bg-hf-card p-5"
        >
          <b>Reminders &amp; Lock Screen</b>
          <p className="mt-1 text-sm text-hf-secondary">
            Choose alert times and what to show on your iPhone.
          </p>
        </Link>
        <details className="mb-5 rounded-3xl border border-hf-border bg-hf-card p-5">
          <summary className="cursor-pointer font-semibold">
            What’s new in Highfive 2.3
          </summary>
          <div className="mt-4 space-y-4 text-sm leading-6 text-hf-secondary">
            <p>
              Customize Today with habits, a timeline, progress rings and a
              garden preview. Use the profile icon for Focus, Friends, Activity,
              Profile and Settings.
            </p>
            <p>
              <b className="text-hf-text">Goals.</b> Choose a template in
              Discover, plan your first week, invite a partner and unlock a
              private letter when you finish.
            </p>
            <p>
              <b className="text-hf-text">Today.</b> Star your priorities,
              schedule time and move unfinished tasks to another day.
            </p>
            <p>
              <b className="text-hf-text">Journal.</b> Write a private note or
              reflect on completed goals during your daily review.
            </p>
            <p>
              <b className="text-hf-text">Compete.</b> Pick a date range, lock
              in several goals and submit proof for each one before voting.
            </p>
            <p>
              <b className="text-hf-text">On iPhone.</b> Tap the bell in Today
              to set reminders and choose which details appear on your Lock
              Screen. These features require the native app.
            </p>
          </div>
        </details>
        {/* Appearance Section */}
        <section className="mb-5 rounded-3xl border border-hf-border bg-hf-card p-6">
          <h2 className="text-base font-bold text-hf-text">Appearance</h2>
          <p className="mt-1 text-sm text-hf-secondary">
            Choose a white or graphite background with sky blue accents.
          </p>

          <div className="mt-4 grid grid-cols-2 gap-3">
            <button
              onClick={() => setTheme("dark")}
              className={`flex items-center justify-center gap-2 rounded-2xl border p-4 text-sm font-semibold transition ${
                !isLight
                  ? "border-hf-primary bg-hf-surface text-hf-primary"
                  : "border-hf-border bg-hf-bg text-hf-secondary hover:bg-hf-surface"
              }`}
            >
              <Moon className="h-4 w-4" />
              Dark Mode
            </button>

            <button
              onClick={() => setTheme("light")}
              className={`flex items-center justify-center gap-2 rounded-2xl border p-4 text-sm font-semibold transition ${
                isLight
                  ? "border-hf-primary bg-hf-surface text-hf-primary"
                  : "border-hf-border bg-hf-bg text-hf-secondary hover:bg-hf-surface"
              }`}
            >
              <Sun className="h-4 w-4" />
              Light Mode
            </button>
          </div>
        </section>

        {/* Account Links */}
        <section className="rounded-3xl border border-hf-border bg-hf-card p-3">
          <Link
            href="/profile"
            className="flex items-center justify-between rounded-2xl p-4 transition hover:bg-hf-surface"
          >
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-hf-surface text-hf-primary">
                <UserRound className="h-5 w-5" />
              </div>
              <div>
                <p className="text-sm font-semibold text-hf-text">
                  Profile & Picture
                </p>
                <p className="text-xs text-hf-secondary">
                  Update your avatar, display name, and bio
                </p>
              </div>
            </div>
            <span className="text-sm text-hf-secondary">→</span>
          </Link>

          <Link
            href="/privacy"
            className="flex items-center justify-between rounded-2xl p-4 transition hover:bg-hf-surface"
          >
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-hf-surface text-hf-primary">
                <Shield className="h-5 w-5" />
              </div>
              <div>
                <p className="text-sm font-semibold text-hf-text">
                  Privacy Policy
                </p>
                <p className="text-xs text-hf-secondary">
                  How Highfive handles your data
                </p>
              </div>
            </div>
            <span className="text-sm text-hf-secondary">→</span>
          </Link>
        </section>
      </div>
    </main>
  );
}
