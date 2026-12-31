"use client";

import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { createClient } from "@/lib/supabase";

type Mode = "focus" | "break";

const FOCUS_PRESETS = [10, 15, 25, 45, 60] as const;
const BREAK_PRESETS = [3, 5, 10, 15] as const;

function FocusTimerContent() {
  const supabase = useMemo(() => createClient(), []);
  const searchParams = useSearchParams();
  const goalId = searchParams.get("goalId");
  const goalTitle = searchParams.get("title");
  const rawMinutes = Number.parseInt(searchParams.get("minutes") || "25", 10);
  const initialMinutes =
    !Number.isNaN(rawMinutes) && rawMinutes > 0 && rawMinutes <= 300
      ? rawMinutes
      : 25;

  const [mode, setMode] = useState<Mode>("focus");
  const [customMinutes, setCustomMinutes] = useState(initialMinutes);
  const [breakMinutes, setBreakMinutes] = useState(5);
  const [secondsLeft, setSecondsLeft] = useState(initialMinutes * 60);
  const [isRunning, setIsRunning] = useState(false);
  const [sessions, setSessions] = useState(0);
  const [proofSaved, setProofSaved] = useState(false);
  const [tabWarning, setTabWarning] = useState(false);

  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const activeMinutes = mode === "focus" ? customMinutes : breakMinutes;
  const duration = Math.max(1, activeMinutes * 60);

  const setLiveFocusStatus = useCallback(
    async (untilIso: string | null, label: string | null) => {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) return;

      await supabase
        .from("profiles")
        .update({
          focusing_until: untilIso,
          focusing_label: label,
        })
        .eq("id", user.id);
    },
    [supabase]
  );

  useEffect(() => {
    setMode("focus");
    setCustomMinutes(initialMinutes);
    setBreakMinutes(5);
    setSecondsLeft(initialMinutes * 60);
    let auto=false;
    try{
      const when=Number(sessionStorage.getItem("hf_start_focus"));
      sessionStorage.removeItem("hf_start_focus");
      auto=Date.now()-when>=0&&Date.now()-when<15000;
    }catch{ /* Timer remains available for manual starts. */ }
    setIsRunning(auto);
    if(auto)void setLiveFocusStatus(new Date(Date.now()+initialMinutes*60000).toISOString(),"Deep focus");
    setProofSaved(false);
    setTabWarning(false);
  }, [initialMinutes, goalId,setLiveFocusStatus]);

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
        setLiveFocusStatus(null, null);
      }
    }

    document.addEventListener("visibilitychange", handleVisibilityChange);
    return () => {
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, [isRunning, mode, setLiveFocusStatus]);

  useEffect(() => {
    if (!isRunning) return;

    intervalRef.current = setInterval(() => {
      setSecondsLeft((previous) => {
        if (previous <= 1) {
          setIsRunning(false);
          setLiveFocusStatus(null, null);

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
                  minutes: customMinutes,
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
  }, [isRunning, mode, goalId, customMinutes, setLiveFocusStatus]);

  function toggleStartPause() {
    setTabWarning(false);

    if (!isRunning) {
      if (mode === "focus" && secondsLeft > 0) {
        const until = new Date(Date.now() + secondsLeft * 1000).toISOString();
        setLiveFocusStatus(until, goalTitle || "Deep focus");
      }
      setIsRunning(true);
    } else {
      setIsRunning(false);
      setLiveFocusStatus(null, null);
    }
  }

  function resetTimer() {
    setIsRunning(false);
    setTabWarning(false);
    setSecondsLeft(duration);
    setLiveFocusStatus(null, null);
  }

  function changeMode(newMode: Mode) {
    setIsRunning(false);
    setTabWarning(false);
    setMode(newMode);
    setSecondsLeft((newMode === "focus" ? customMinutes : breakMinutes) * 60);
    setLiveFocusStatus(null, null);
  }

  function applyFocusMinutes(minutes: number) {
    const safe = Math.max(1, Math.min(300, minutes || 1));
    setIsRunning(false);
    setTabWarning(false);
    setMode("focus");
    setCustomMinutes(safe);
    setSecondsLeft(safe * 60);
    setLiveFocusStatus(null, null);
  }

  function applyBreakMinutes(minutes: number) {
    const safe = Math.max(1, Math.min(120, minutes || 1));
    setIsRunning(false);
    setTabWarning(false);
    setMode("break");
    setBreakMinutes(safe);
    setSecondsLeft(safe * 60);
    setLiveFocusStatus(null, null);
  }

  function formatTime(totalSeconds: number) {
    const minutes = Math.floor(totalSeconds / 60);
    const seconds = totalSeconds % 60;
    return `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
  }

  const progress = duration > 0 ? ((duration - secondsLeft) / duration) * 100 : 0;
  const presets = mode === "focus" ? FOCUS_PRESETS : BREAK_PRESETS;
  const currentMinutesForMode = mode === "focus" ? customMinutes : breakMinutes;

  return (
    <main className="min-h-screen bg-hf-bg px-5 py-8 pb-24 text-hf-text">
      <div className="mx-auto max-w-xl">
        <header className="mb-8 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2">
            <h1 className="text-3xl font-bold tracking-tight text-hf-text">
              Focus
            </h1>
            <span
              aria-hidden="true"
              className="inline-block h-2.5 w-2.5 rounded-full bg-hf-primary"
            />
          </div>
        </header>

        <section className="rounded-3xl border border-hf-border bg-hf-card p-7 text-center sm:p-10">
          {/* Custom duration selector for active mode */}
          <div className="mb-5 flex flex-wrap items-center justify-center gap-2">
            {presets.map((min) => (
              <button
                key={min}
                type="button"
                onClick={() =>
                  mode === "focus" ? applyFocusMinutes(min) : applyBreakMinutes(min)
                }
                className={`rounded-full px-3 py-1 text-xs font-semibold transition ${
                  currentMinutesForMode === min
                    ? "bg-hf-primary text-white"
                    : "bg-hf-surface text-hf-secondary hover:text-hf-text"
                }`}
              >
                {min}m
              </button>
            ))}

            <div className="inline-flex items-center gap-1 rounded-full border border-hf-border bg-hf-surface px-2.5 py-1">
              <input
                type="number"
                min={1}
                max={mode === "focus" ? 300 : 120}
                value={currentMinutesForMode}
                onChange={(e) => {
                  const val = Number(e.target.value);
                  if (mode === "focus") {
                    applyFocusMinutes(val);
                  } else {
                    applyBreakMinutes(val);
                  }
                }}
                aria-label={
                  mode === "focus" ? "Custom focus minutes" : "Custom break minutes"
                }
                className="w-11 bg-transparent text-center text-xs font-semibold text-hf-text outline-none"
              />
              <span className="text-xs text-hf-secondary">min</span>
            </div>
          </div>

          <div className="mb-8 flex justify-center gap-2">
            <button
              type="button"
              onClick={() => changeMode("focus")}
              className={`rounded-full px-5 py-2 text-sm font-semibold transition ${
                mode === "focus"
                  ? "bg-hf-primary text-white"
                  : "bg-hf-surface text-hf-secondary hover:text-hf-text"
              }`}
            >
              Focus
            </button>

            <button
              type="button"
              onClick={() => changeMode("break")}
              className={`rounded-full px-5 py-2 text-sm font-semibold transition ${
                mode === "break"
                  ? "bg-hf-primary text-white"
                  : "bg-hf-surface text-hf-secondary hover:text-hf-text"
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
                stroke="currentColor"
                strokeWidth="9"
                className="text-hf-surface"
              />

              <circle
                cx="120"
                cy="120"
                r="106"
                fill="none"
                stroke="currentColor"
                strokeWidth="9"
                strokeLinecap="round"
                strokeDasharray={2 * Math.PI * 106}
                strokeDashoffset={2 * Math.PI * 106 * (1 - progress / 100)}
                className="text-hf-primary transition-all duration-500"
              />
            </svg>

            <div>
              <p className="text-xs font-semibold uppercase tracking-widest text-hf-secondary">
                {mode === "focus" ? "Time to focus" : "Take a breath"}
              </p>

              <p className="mt-2 text-5xl font-bold tabular-nums text-hf-text">
                {formatTime(secondsLeft)}
              </p>

              <p className="mt-2 text-xs text-hf-secondary">
                {mode === "focus" ? "Stay with this session" : "Step back and reset"}
              </p>
            </div>
          </div>

          {tabWarning && !isRunning && secondsLeft > 0 && (
            <div className="mt-5 rounded-2xl border border-hf-border bg-hf-surface px-4 py-2.5 text-xs font-semibold text-hf-deep">
              Timer paused because you left the tab. Ready to jump back in?
            </div>
          )}

          {secondsLeft === 0 && (
            <div className="mt-5 rounded-2xl border border-hf-border bg-hf-surface p-4 text-sm font-semibold text-hf-text">
              <p>
                {mode === "focus"
                  ? proofSaved
                    ? "Focus proof saved for your goal."
                    : "Focus session complete."
                  : "Break finished. Ready to focus again?"}
              </p>
              {mode === "focus" && (
                <div className="mt-3 flex flex-wrap justify-center gap-2">
                  <a
                    href="/goals"
                    className="rounded-full bg-hf-primary px-4 py-1.5 text-xs font-semibold text-white hover:bg-hf-primary-hover"
                  >
                    Back to goals →
                  </a>
                  <a
                    href="/feed"
                    className="rounded-full bg-hf-card px-4 py-1.5 text-xs font-semibold text-hf-deep hover:bg-hf-surface-hover"
                  >
                    View feed
                  </a>
                </div>
              )}
            </div>
          )}

          <div className="mt-8 flex justify-center gap-3">
            <button
              type="button"
              onClick={toggleStartPause}
              disabled={secondsLeft === 0}
              className="min-w-32 rounded-full bg-hf-primary px-8 py-3 font-semibold text-white transition hover:bg-hf-primary-hover disabled:opacity-50"
            >
              {isRunning ? "Pause" : "Start"}
            </button>

            <button
              type="button"
              onClick={resetTimer}
              className="rounded-full border border-hf-border bg-hf-surface px-6 py-3 font-semibold text-hf-deep transition hover:bg-hf-surface-hover"
            >
              Reset
            </button>
          </div>
        </section>

        <section className="mt-5 grid grid-cols-2 gap-4">
          <div className="rounded-3xl border border-hf-border bg-hf-card p-5">
            <p className="text-xs font-semibold text-hf-secondary">
              {mode === "focus" ? "Focus duration" : "Break duration"}
            </p>
            <p className="mt-2 text-2xl font-bold tabular-nums text-hf-text">
              {currentMinutesForMode} min
            </p>
          </div>

          <div className="rounded-3xl border border-hf-border bg-hf-card p-5">
            <p className="text-xs font-semibold text-hf-secondary">
              Completed sessions
            </p>
            <p className="mt-2 text-2xl font-bold tabular-nums text-hf-text">
              {sessions}
            </p>
          </div>
        </section>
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