"use client";

import { Suspense, useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";

type Mode = "focus" | "break";

function FocusTimerContent() {
  const searchParams = useSearchParams();
  const goalId = searchParams.get("goalId");
  const goalTitle = searchParams.get("title");
  const rawMinutes = Number.parseInt(searchParams.get("minutes") || "25", 10);
  const focusDurationMinutes =
    !Number.isNaN(rawMinutes) && rawMinutes > 0 && rawMinutes <= 300
      ? rawMinutes
      : 25;

  const [mode, setMode] = useState<Mode>("focus");
  const [secondsLeft, setSecondsLeft] = useState(focusDurationMinutes * 60);
  const [isRunning, setIsRunning] = useState(false);
  const [sessions, setSessions] = useState(0);
  const [proofSaved, setProofSaved] = useState(false);
  const [tabWarning, setTabWarning] = useState(false);

  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const duration = mode === "focus" ? focusDurationMinutes * 60 : 5 * 60;

  useEffect(() => {
    setMode("focus");
    setSecondsLeft(focusDurationMinutes * 60);
    setIsRunning(false);
    setProofSaved(false);
    setTabWarning(false);
  }, [focusDurationMinutes, goalId]);

  useEffect(() => {
    const saved = localStorage.getItem("highfive_focus_sessions");
    if (saved) {
      const parsed = Number.parseInt(saved, 10);
      if (!Number.isNaN(parsed) && parsed >= 0) {
        setSessions(parsed);
      }
    }
  }, []);

  useEffect(() => {
    function handleVisibilityChange() {
      if (document.hidden && isRunning && mode === "focus") {
        setIsRunning(false);
        setTabWarning(true);
      }
    }

    document.addEventListener("visibilitychange", handleVisibilityChange);
    return () => {
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, [isRunning, mode]);

  useEffect(() => {
    if (!isRunning) return;

    intervalRef.current = setInterval(() => {
      setSecondsLeft((previous) => {
        if (previous <= 1) {
          setIsRunning(false);

          if (intervalRef.current) {
            clearInterval(intervalRef.current);
            intervalRef.current = null;
          }

          if (mode === "focus") {
            setSessions((count) => {
              const next = count + 1;
              localStorage.setItem("highfive_focus_sessions", String(next));
              return next;
            });

            if (goalId) {
              try {
                const raw = localStorage.getItem("highfive_focus_proofs");
                const existing = raw ? JSON.parse(raw) : {};
                existing[goalId] = {
                  minutes: focusDurationMinutes,
                  completedAt: new Date().toISOString(),
                };
                localStorage.setItem(
                  "highfive_focus_proofs",
                  JSON.stringify(existing)
                );
                setProofSaved(true);
              } catch {
                // ignore storage errors
              }
            }
          }

          return 0;
        }

        return previous - 1;
      });
    }, 1000);

    return () => {
      if (intervalRef.current) {
        clearInterval(intervalRef.current);
        intervalRef.current = null;
      }
    };
  }, [isRunning, mode, goalId, focusDurationMinutes]);

  function resetTimer() {
    setIsRunning(false);
    setTabWarning(false);
    setSecondsLeft(duration);
  }

  function changeMode(newMode: Mode) {
    setIsRunning(false);
    setTabWarning(false);
    setMode(newMode);
    setSecondsLeft(newMode === "focus" ? focusDurationMinutes * 60 : 5 * 60);
  }

  function formatTime(totalSeconds: number) {
    const minutes = Math.floor(totalSeconds / 60);
    const seconds = totalSeconds % 60;
    return `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
  }

  const progress = ((duration - secondsLeft) / duration) * 100;

  return (
    <main className="min-h-screen bg-hf-bg px-5 py-8 pb-24 text-hf-text">
      <div className="mx-auto max-w-xl">
        <header className="mb-10 flex items-center justify-between">
          <a
            href="/"
            className="text-sm font-semibold text-hf-secondary hover:text-[#5d7862]"
          >
            ← Back to dashboard
          </a>

          <span className="text-xl font-bold">
            highfive <span className="text-hf-primary">✳</span>
          </span>
        </header>

        <section className="text-center">
          <p className="text-sm font-semibold uppercase tracking-widest text-[#91ad96]">
            {goalTitle ? "Focusing on goal" : "Your focus space"}
          </p>

          <h1 className="mt-3 text-3xl font-bold">
            {goalTitle || "One thing at a time."}
          </h1>

          <p className="mt-2 text-sm text-hf-secondary">
            {goalTitle
              ? `Finish this ${focusDurationMinutes}-minute session to record focus proof.`
              : "Give yourself time to concentrate and make progress."}
          </p>
        </section>

        <section className="mt-9 rounded-[2rem] bg-hf-surface p-7 text-center sm:p-10">
          <div className="mb-8 flex justify-center gap-2">
            <button
              onClick={() => changeMode("focus")}
              className={`rounded-full px-5 py-2 text-sm font-semibold transition ${
                mode === "focus"
                  ? "bg-hf-primary text-white"
                  : "bg-hf-card/70 text-hf-secondary"
              }`}
            >
              Focus
            </button>

            <button
              onClick={() => changeMode("break")}
              className={`rounded-full px-5 py-2 text-sm font-semibold transition ${
                mode === "break"
                  ? "bg-hf-primary text-white"
                  : "bg-hf-card/70 text-hf-secondary"
              }`}
            >
              Break
            </button>
          </div>

          <div className="relative mx-auto flex h-64 w-64 items-center justify-center">
            <svg
              viewBox="0 0 240 240"
              className="absolute inset-0 h-full w-full -rotate-90"
            >
              <circle
                cx="120"
                cy="120"
                r="106"
                fill="none"
                stroke="#ffffff"
                strokeWidth="9"
              />

              <circle
                cx="120"
                cy="120"
                r="106"
                fill="none"
                stroke="#91ad96"
                strokeWidth="9"
                strokeLinecap="round"
                strokeDasharray={2 * Math.PI * 106}
                strokeDashoffset={2 * Math.PI * 106 * (1 - progress / 100)}
                className="transition-all duration-500"
              />
            </svg>

            <div>
              <p className="text-xs font-semibold uppercase tracking-widest text-hf-secondary">
                {mode === "focus" ? "Time to focus" : "Take a breath"}
              </p>

              <p className="mt-2 text-5xl font-bold tabular-nums">
                {formatTime(secondsLeft)}
              </p>

              <p className="mt-2 text-xs text-hf-secondary">
                {mode === "focus"
                  ? "You've got this 🌱"
                  : "You've earned a break"}
              </p>
            </div>
          </div>

          {tabWarning && !isRunning && secondsLeft > 0 && (
            <div className="mt-5 rounded-2xl bg-hf-surface px-4 py-2.5 text-xs font-semibold text-[#92794e]">
              Timer paused because you left the tab. Ready to jump back in?
            </div>
          )}

          {secondsLeft === 0 && (
            <div className="mt-5 rounded-2xl bg-hf-card/80 p-4 text-sm font-semibold text-hf-secondary">
              <p>
                {mode === "focus"
                  ? proofSaved
                    ? "Focus proof saved for your goal!"
                    : "Focus session complete! Great work."
                  : "Break finished! Ready to focus again?"}
              </p>
              {mode === "focus" && (
                <div className="mt-3 flex flex-wrap justify-center gap-2">
                  <a
                    href="/"
                    className="rounded-full bg-hf-primary px-4 py-1.5 text-xs font-semibold text-white hover:bg-hf-primary-hover"
                  >
                    Upload proof & complete goal →
                  </a>
                  <a
                    href="/feed"
                    className="rounded-full bg-hf-surface px-4 py-1.5 text-xs font-semibold text-[#64836a]"
                  >
                    View feed
                  </a>
                </div>
              )}
            </div>
          )}

          <div className="mt-8 flex justify-center gap-3">
            <button
              onClick={() => {
                setTabWarning(false);
                setIsRunning(!isRunning);
              }}
              disabled={secondsLeft === 0}
              className="min-w-32 rounded-full bg-hf-primary px-8 py-3 font-semibold text-white transition hover:bg-[#607d66] disabled:opacity-50"
            >
              {isRunning ? "Pause" : "Start"}
            </button>

            <button
              onClick={resetTimer}
              className="rounded-full bg-hf-card px-6 py-3 font-semibold text-hf-secondary transition hover:bg-[#f6f5f0]"
            >
              Reset
            </button>
          </div>
        </section>

        <section className="mt-5 grid grid-cols-2 gap-4">
          <div className="rounded-3xl bg-hf-surface p-5">
            <p className="text-sm text-hf-secondary">Focus duration</p>
            <p className="mt-2 text-2xl font-bold">
              {focusDurationMinutes} min
            </p>
          </div>

          <div className="rounded-3xl bg-hf-surface p-5">
            <p className="text-sm text-hf-secondary">Completed sessions</p>
            <p className="mt-2 text-2xl font-bold">{sessions}</p>
          </div>
        </section>

        <footer className="mt-8 text-center text-xs text-[#a4aaa3]">
          Made for progress, not perfection.
        </footer>
      </div>
    </main>
  );
}

export default function FocusPage() {
  return (
    <Suspense
      fallback={
        <main className="min-h-screen bg-hf-bg px-5 py-8 text-center text-sm text-hf-secondary">
          Loading focus timer...
        </main>
      }
    >
      <FocusTimerContent />
    </Suspense>
  );
}
