"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { createClient } from "@/lib/supabase";

type Goal = {
  id: string;
  title: string;
  detail: string;
  is_completed: boolean;
  category: string | null;
  target_date: string | null;
  goal_type: "personal" | "competition";
};

type Checkin = {
  id: string;
  goal_id: string;
  checkin_date: string;
};

type Proof = {
  id: string;
  goal_id: string;
  storage_path: string;
  media_type: "image" | "video";
  signedUrl: string;
};

type FocusProof = {
  minutes: number;
  completedAt: string;
};

const DAYS_OF_WEEK = [
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
  "Sunday",
];

function getLocalDate(date: Date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function getPreviousDate(dateString: string) {
  const [year, month, day] = dateString.split("-").map(Number);
  const date = new Date(year, month - 1, day);
  date.setDate(date.getDate() - 1);
  return getLocalDate(date);
}

function calculateStreak(dates: Set<string>, today: string) {
  let current = dates.has(today) ? today : getPreviousDate(today);
  if (!dates.has(current)) return 0;

  let streak = 0;
  while (dates.has(current)) {
    streak++;
    current = getPreviousDate(current);
  }
  return streak;
}

function getRequiredFocusMinutes(detail: string | null | undefined): number | null {
  if (!detail) return null;
  const match = detail.match(/Focus:\s*(\d+)\s*min/i);
  if (!match) return null;
  const mins = Number.parseInt(match[1], 10);
  return !Number.isNaN(mins) && mins > 0 ? mins : null;
}

export default function Home() {
  const supabase = useMemo(() => createClient(), []);

  const [goals, setGoals] = useState<Goal[]>([]);
  const [checkins, setCheckins] = useState<Checkin[]>([]);
  const [proofs, setProofs] = useState<Proof[]>([]);
  const [focusProofs, setFocusProofs] = useState<Record<string, FocusProof>>({});
  const [userId, setUserId] = useState<string | null>(null);
  const [today, setToday] = useState<string | null>(null);

  const [title, setTitle] = useState("");
  const [category, setCategory] = useState("Personal");
  const [goalType, setGoalType] = useState<"personal" | "competition">("personal");
  const [targetDay, setTargetDay] = useState("Monday");
  const [useFocus, setUseFocus] = useState(false);
  const [focusMinutes, setFocusMinutes] = useState("25");
  const [showForm, setShowForm] = useState(false);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [busyGoal, setBusyGoal] = useState<string | null>(null);
  const [error, setError] = useState("");

  const ensureFeedPostForGoal = useCallback(
    async (goalId: string, goalTitle: string, ownerId: string) => {
      const { data: existing, error: fetchError } = await supabase
        .from("feed_posts")
        .select("id")
        .eq("goal_id", goalId)
        .maybeSingle();

      if (fetchError) {
        return fetchError.message;
      }

      if (existing) {
        return null;
      }

      const { error: insertError } = await supabase.from("feed_posts").insert({
        user_id: ownerId,
        goal_id: goalId,
        content: `Completed competition goal: ${goalTitle}`,
      });

      return insertError ? insertError.message : null;
    },
    [supabase]
  );

  const loadDashboard = useCallback(async () => {
    setError("");

    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      setError("Please log in to see your goals.");
      setLoading(false);
      return;
    }

    setUserId(user.id);

    const [goalsResult, checkinsResult, proofsResult] = await Promise.all([
      supabase
        .from("goals")
        .select("*")
        .eq("user_id", user.id)
        .order("created_at", { ascending: false }),

      supabase
        .from("goal_checkins")
        .select("id, goal_id, checkin_date")
        .eq("user_id", user.id),

      supabase
        .from("goal_proofs")
        .select("id, goal_id, storage_path, media_type")
        .eq("user_id", user.id),
    ]);

    if (goalsResult.error) {
      setError(goalsResult.error.message);
    } else {
      setGoals((goalsResult.data || []) as Goal[]);
    }

    if (checkinsResult.error) {
      setError(checkinsResult.error.message);
    } else {
      setCheckins((checkinsResult.data || []) as Checkin[]);
    }

    if (proofsResult.error) {
      setError(proofsResult.error.message);
    } else {
      const loadedProofs = await Promise.all(
        (proofsResult.data || []).map(async (proof) => {
          const { data } = await supabase.storage
            .from("goal-proofs")
            .createSignedUrl(proof.storage_path, 3600);

          return {
            ...proof,
            media_type: proof.media_type as "image" | "video",
            signedUrl: data?.signedUrl || "",
          };
        })
      );

      setProofs(loadedProofs);
    }

    setLoading(false);
  }, [supabase]);

  useEffect(() => {
    const now = new Date();
    setToday(getLocalDate(now));
    setTargetDay(now.toLocaleDateString("en-US", { weekday: "long" }));

    try {
      const raw = localStorage.getItem("highfive_focus_proofs");
      if (raw) setFocusProofs(JSON.parse(raw));
    } catch {
      // ignore storage errors
    }

    loadDashboard();
  }, [loadDashboard]);

  const checkedGoalIds = useMemo(() => {
    const ids = new Set<string>();
    if (!today) return ids;

    checkins.forEach((checkin) => {
      if (checkin.checkin_date === today) {
        ids.add(checkin.goal_id);
      }
    });

    return ids;
  }, [checkins, today]);

  const checkinDates = useMemo(
    () => new Set(checkins.map((checkin) => checkin.checkin_date)),
    [checkins]
  );

  const streak = useMemo(() => {
    if (!today) return 0;
    return calculateStreak(checkinDates, today);
  }, [checkinDates, today]);

  const weeklyActivity = useMemo(() => {
    if (!today) return [];
    const days = [];

    for (let i = 6; i >= 0; i--) {
      let date = today;
      for (let j = 0; j < i; j++) {
        date = getPreviousDate(date);
      }

      const [year, month, day] = date.split("-").map(Number);
      const dateObject = new Date(year, month - 1, day);

      days.push({
        date,
        label: dateObject.toLocaleDateString("en-US", { weekday: "short" }),
        active: checkinDates.has(date),
      });
    }

    return days;
  }, [today, checkinDates]);

  const progress =
    goals.length > 0
      ? Math.round((checkedGoalIds.size / goals.length) * 100)
      : 0;

  async function addGoal() {
    if (!title.trim() || !userId) return;

    const mins = Number.parseInt(focusMinutes, 10);
    const summaryParts = [`Complete on ${targetDay}`];
    if (useFocus && !Number.isNaN(mins) && mins > 0) {
      summaryParts.push(`Focus: ${mins} min`);
    }

    setSaving(true);
    setError("");

    const { data, error } = await supabase
      .from("goals")
      .insert({
        user_id: userId,
        title: title.trim(),
        detail: summaryParts.join(" · "),
        category,
        target_date: null,
        goal_type: goalType,
        is_completed: false,
      })
      .select()
      .single();

    if (error) {
      setError(error.message);
    } else if (data) {
      setGoals((previous) => [data as Goal, ...previous]);
      setTitle("");
      setCategory("Personal");
      setGoalType("personal");
      setUseFocus(false);
      setFocusMinutes("25");
      setShowForm(false);
    }

    setSaving(false);
  }

  async function toggleGoal(goal: Goal) {
    setError("");

    if (
      goal.goal_type === "competition" &&
      !goal.is_completed &&
      !proofs.some((proof) => proof.goal_id === goal.id)
    ) {
      setError("Upload photo or video proof before completing this competition goal.");
      return;
    }

    const requiredFocus = getRequiredFocusMinutes(goal.detail);
    const focusVerified =
      !requiredFocus ||
      (focusProofs[goal.id] && focusProofs[goal.id].minutes >= requiredFocus);

    if (!goal.is_completed && requiredFocus && !focusVerified) {
      setError(
        `Complete your ${requiredFocus}-minute Focus session before marking this goal complete.`
      );
      return;
    }

    setBusyGoal(goal.id);

    const newValue = !goal.is_completed;

    const { error } = await supabase
      .from("goals")
      .update({
        is_completed: newValue,
        completed_at: newValue ? new Date().toISOString() : null,
      })
      .eq("id", goal.id)
      .eq("user_id", userId);

    if (error) {
      setError(error.message);
      setBusyGoal(null);
      return;
    }

    setGoals((previous) =>
      previous.map((item) =>
        item.id === goal.id ? { ...item, is_completed: newValue } : item
      )
    );

    if (goal.goal_type === "competition" && userId) {
      if (newValue) {
        const postError = await ensureFeedPostForGoal(goal.id, goal.title, userId);
        if (postError) setError(postError);
      } else {
        await supabase
          .from("feed_posts")
          .delete()
          .eq("goal_id", goal.id)
          .eq("user_id", userId);
      }
    }

    setBusyGoal(null);
  }

  async function uploadProof(goalId: string, file: File) {
    if (!userId) return;

    if (!file.type.startsWith("image/") && !file.type.startsWith("video/")) {
      setError("Please choose an image or video.");
      return;
    }

    if (file.size > 50 * 1024 * 1024) {
      setError("Files must be smaller than 50 MB.");
      return;
    }

    setError("");
    setBusyGoal(goalId);

    const mediaType = file.type.startsWith("image/") ? "image" : "video";
    const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, "_");
    const storagePath = `${userId}/${goalId}/${Date.now()}-${safeName}`;

    const { error: uploadError } = await supabase.storage
      .from("goal-proofs")
      .upload(storagePath, file);

    if (uploadError) {
      setError(uploadError.message);
      setBusyGoal(null);
      return;
    }

    const { data, error: insertError } = await supabase
      .from("goal_proofs")
      .insert({
        goal_id: goalId,
        user_id: userId,
        storage_path: storagePath,
        media_type: mediaType,
      })
      .select("id, goal_id, storage_path, media_type")
      .single();

    if (insertError || !data) {
      await supabase.storage.from("goal-proofs").remove([storagePath]);
      setError(insertError?.message || "Could not save proof.");
      setBusyGoal(null);
      return;
    }

    const { data: signedData, error: signedError } = await supabase.storage
      .from("goal-proofs")
      .createSignedUrl(storagePath, 3600);

    if (signedError) {
      setError(signedError.message);
    }

    setProofs((previous) => [
      {
        ...data,
        media_type: mediaType,
        signedUrl: signedData?.signedUrl || "",
      },
      ...previous,
    ]);

    const goal = goals.find((g) => g.id === goalId);
    const requiredFocus = goal ? getRequiredFocusMinutes(goal.detail) : null;
    const focusVerified =
      !requiredFocus ||
      (focusProofs[goalId] && focusProofs[goalId].minutes >= requiredFocus);

    if (goal && goal.goal_type === "competition") {
      if (focusVerified) {
        // 1. Auto-complete the competition goal (auto-checks the box)
        const { error: completeError } = await supabase
          .from("goals")
          .update({
            is_completed: true,
            completed_at: new Date().toISOString(),
          })
          .eq("id", goalId)
          .eq("user_id", userId);

        if (completeError) {
          setError(completeError.message);
        } else {
          setGoals((previous) =>
            previous.map((item) =>
              item.id === goalId ? { ...item, is_completed: true } : item
            )
          );
        }

        // 2. Auto-check in for today so streak/weekly dots update
        if (today && !checkedGoalIds.has(goalId)) {
          const { data: checkinData } = await supabase
            .from("goal_checkins")
            .insert({
              user_id: userId,
              goal_id: goalId,
              checkin_date: today,
            })
            .select("id, goal_id, checkin_date")
            .single();

          if (checkinData) {
            setCheckins((previous) => [...previous, checkinData as Checkin]);
          }
        }

        // 3. Auto-post to feed_posts without ON CONFLICT errors
        const postError = await ensureFeedPostForGoal(goalId, goal.title, userId);
        if (postError) {
          setError(postError);
        }
      } else {
        setError(
          `Proof uploaded! Now finish your ${requiredFocus}-minute Focus session to complete and share to your feed.`
        );
      }
    }

    setBusyGoal(null);
  }

  async function checkIn(goalId: string) {
    if (!userId || !today) return;

    setError("");
    setBusyGoal(goalId);

    const { data, error } = await supabase
      .from("goal_checkins")
      .insert({
        user_id: userId,
        goal_id: goalId,
        checkin_date: today,
      })
      .select("id, goal_id, checkin_date")
      .single();

    if (error) {
      if (error.code === "23505") {
        setError("You've already checked in this goal today.");
      } else {
        setError(error.message);
      }
    } else if (data) {
      setCheckins((previous) => [...previous, data as Checkin]);
    }

    setBusyGoal(null);
  }

  async function deleteGoal(goalId: string) {
    if (!userId) return;

    const target = goals.find((g) => g.id === goalId);
    if (target?.goal_type === "competition") {
      setError("Competition goals cannot be deleted. Upload proof to complete it!");
      return;
    }

    setError("");
    setBusyGoal(goalId);

    const { error } = await supabase
      .from("goals")
      .delete()
      .eq("id", goalId)
      .eq("user_id", userId);

    if (error) {
      setError(error.message);
    } else {
      setGoals((previous) => previous.filter((goal) => goal.id !== goalId));
      setCheckins((previous) =>
        previous.filter((checkin) => checkin.goal_id !== goalId)
      );
      setProofs((previous) =>
        previous.filter((proof) => proof.goal_id !== goalId)
      );
    }

    setBusyGoal(null);
  }

  return (
    <main className="min-h-screen bg-[#faf9f6] px-5 py-8 text-[#34433a]">
      <div className="mx-auto max-w-3xl">
        <header className="mb-8 flex items-center justify-between">
          <div>
            <h1 className="text-3xl font-bold tracking-tight">
              highfive <span className="text-[#9bb89e]">✳</span>
            </h1>
            <p className="mt-1 text-sm text-[#89938b]">
              Small steps. Big progress.
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            <a
              href="/friends"
              className="rounded-full bg-[#eee9f7] px-4 py-2 text-sm font-semibold text-[#7468B9]"
            >
              Friends →
            </a>
            <a
              href="/profile"
              className="rounded-full bg-[#e8eee7] px-4 py-2 text-sm font-semibold"
            >
              My profile →
            </a>
          </div>
        </header>

        <a
          href="/focus"
          className="mb-6 flex items-center justify-between rounded-3xl bg-[#eee9f7] p-5 transition hover:bg-[#e5def2]"
        >
          <div>
            <p className="text-sm font-semibold text-[#897ca2]">
              YOUR FOCUS SPACE
            </p>
            <h2 className="mt-1 text-xl font-bold text-[#514765]">
              Ready to concentrate?
            </h2>
            <p className="mt-1 text-sm text-[#897ca2]">
              Start a 25-minute focus session.
            </p>
          </div>
          <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-white text-2xl">
            ⏱️
          </div>
        </a>

        <section className="mb-6 rounded-3xl bg-[#e8eee7] p-6">
          <p className="text-sm font-medium text-[#718477]">
            YOUR DAILY PROGRESS
          </p>
          <div className="mt-3 flex items-end justify-between">
            <div>
              <h2 className="text-4xl font-bold">{progress}%</h2>
              <p className="mt-1 text-sm text-[#718477]">
                {checkedGoalIds.size} of {goals.length} goals checked in
              </p>
            </div>
            <div className="text-4xl">🌱</div>
          </div>
          <div className="mt-5 h-3 overflow-hidden rounded-full bg-white/70">
            <div
              className="h-full rounded-full bg-[#91ad96] transition-all"
              style={{ width: `${progress}%` }}
            />
          </div>
        </section>

        <section className="mb-6 grid grid-cols-2 gap-4">
          <div className="rounded-3xl bg-[#fff0ce] p-5">
            <p className="text-sm text-[#9a8051]">Current streak</p>
            <p className="mt-2 text-3xl font-bold">{streak} 🔥</p>
            <p className="mt-1 text-xs text-[#9a8051]">
              Consecutive active days
            </p>
          </div>
          <div className="rounded-3xl bg-[#eee9f7] p-5">
            <p className="text-sm text-[#897ca2]">Today&apos;s check-ins</p>
            <p className="mt-2 text-3xl font-bold">
              {checkedGoalIds.size}/{goals.length}
            </p>
            <p className="mt-1 text-xs text-[#897ca2]">
              Goals you&apos;ve checked in
            </p>
          </div>
        </section>

        <section className="mb-7 rounded-3xl border border-[#eeeae3] bg-white p-5">
          <h2 className="font-bold">Your week</h2>
          <p className="mt-1 text-sm text-[#929990]">
            Check in at least once a day to build your streak.
          </p>
          <div className="mt-5 grid grid-cols-7 gap-2">
            {weeklyActivity.map((day) => (
              <div key={day.date} className="text-center">
                <p className="mb-2 text-xs text-[#929990]">{day.label}</p>
                <div
                  className={`mx-auto flex h-9 w-9 items-center justify-center rounded-full text-sm ${
                    day.active
                      ? "bg-[#a9c4aa] text-white"
                      : "bg-[#f3f1ed] text-[#aaa]"
                  }`}
                >
                  {day.active ? "✓" : "·"}
                </div>
              </div>
            ))}
          </div>
        </section>

        <section>
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h2 className="text-xl font-bold">Today&apos;s goals</h2>
              <p className="text-sm text-[#929990]">
                Make today count, one step at a time.
              </p>
            </div>
            <button
              onClick={() => setShowForm(!showForm)}
              className="rounded-full bg-[#91ad96] px-4 py-2 text-sm font-semibold text-white hover:bg-[#7e9c83]"
            >
              {showForm ? "Cancel" : "+ Add goal"}
            </button>
          </div>

          {showForm && (
            <div className="mb-5 space-y-3 rounded-3xl border border-[#eeeae3] bg-white p-5">
              <input
                value={title}
                onChange={(event) => setTitle(event.target.value)}
                placeholder="What's your goal?"
                className="w-full rounded-xl border border-[#e9e7e1] bg-[#faf9f6] px-4 py-3 outline-none focus:border-[#91ad96]"
              />

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#89938b]">
                    Type
                  </label>
                  <select
                    value={goalType}
                    onChange={(event) =>
                      setGoalType(
                        event.target.value as "personal" | "competition"
                      )
                    }
                    className="w-full rounded-xl border border-[#e9e7e1] bg-[#faf9f6] px-4 py-3 text-sm outline-none focus:border-[#91ad96]"
                  >
                    <option value="personal">Solo (no proof)</option>
                    <option value="competition">Competition (proof)</option>
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#89938b]">
                    Category
                  </label>
                  <select
                    value={category}
                    onChange={(event) => setCategory(event.target.value)}
                    className="w-full rounded-xl border border-[#e9e7e1] bg-[#faf9f6] px-4 py-3 text-sm outline-none focus:border-[#91ad96]"
                  >
                    <option>Personal</option>
                    <option>School</option>
                    <option>Health</option>
                    <option>Fitness</option>
                    <option>Career</option>
                    <option>Hobbies</option>
                    <option>Other</option>
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#89938b]">
                    Day
                  </label>
                  <select
                    value={targetDay}
                    onChange={(event) => setTargetDay(event.target.value)}
                    className="w-full rounded-xl border border-[#e9e7e1] bg-[#faf9f6] px-4 py-3 text-sm outline-none focus:border-[#91ad96]"
                  >
                    {DAYS_OF_WEEK.map((day) => (
                      <option key={day} value={day}>
                        {day}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-[#faf9f6] px-4 py-3">
                <label className="flex cursor-pointer items-center gap-2 text-sm font-semibold">
                  <input
                    type="checkbox"
                    checked={useFocus}
                    onChange={(event) => setUseFocus(event.target.checked)}
                    className="h-4 w-4 accent-[#91ad96]"
                  />
                  Use Focus Mode
                </label>

                {useFocus && (
                  <div className="flex items-center gap-2 text-sm">
                    <input
                      type="number"
                      min={1}
                      max={300}
                      value={focusMinutes}
                      onChange={(event) => setFocusMinutes(event.target.value)}
                      className="w-20 rounded-lg border border-[#e9e7e1] bg-white px-3 py-1.5 outline-none focus:border-[#91ad96]"
                    />
                    <span className="text-[#89938b]">min</span>
                  </div>
                )}
              </div>

              <button
                onClick={addGoal}
                disabled={saving || !title.trim()}
                className="rounded-full bg-[#91ad96] px-5 py-2.5 text-sm font-semibold text-white disabled:opacity-50"
              >
                {saving ? "Saving..." : "Create goal"}
              </button>
            </div>
          )}

          {error && (
            <div className="mb-4 rounded-2xl bg-red-50 p-4 text-sm text-red-700">
              {error}
            </div>
          )}

          {loading ? (
            <div className="rounded-3xl bg-white p-8 text-center text-[#929990]">
              Loading your goals...
            </div>
          ) : goals.length === 0 ? (
            <div className="rounded-3xl border border-dashed border-[#dcded7] bg-white p-8 text-center">
              <div className="text-4xl">🌷</div>
              <h3 className="mt-3 font-semibold">Your journey starts here</h3>
              <p className="mt-1 text-sm text-[#929990]">
                Add your first goal and start making progress.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {goals.map((goal) => {
                const checkedIn = checkedGoalIds.has(goal.id);
                const busy = busyGoal === goal.id;
                const goalProofs = proofs.filter(
                  (proof) => proof.goal_id === goal.id
                );
                const hasProof = goalProofs.length > 0;

                const requiredFocus = getRequiredFocusMinutes(goal.detail);
                const focusProof = focusProofs[goal.id];
                const focusVerified =
                  !requiredFocus ||
                  (focusProof && focusProof.minutes >= requiredFocus);

                return (
                  <article
                    key={goal.id}
                    className="rounded-3xl border border-[#eeeae3] bg-white p-5"
                  >
                    <div className="flex items-start gap-3">
                      <button
                        onClick={() => toggleGoal(goal)}
                        disabled={busy}
                        aria-label="Toggle goal completion"
                        className={`mt-1 flex h-7 w-7 shrink-0 items-center justify-center rounded-full border-2 ${
                          goal.is_completed
                            ? "border-[#91ad96] bg-[#91ad96] text-white"
                            : "border-[#d8ded6]"
                        }`}
                      >
                        {goal.is_completed ? "✓" : ""}
                      </button>

                      <div className="min-w-0 flex-1">
                        <h3
                          className={`font-semibold ${
                            goal.is_completed
                              ? "text-[#9ba39b] line-through"
                              : ""
                          }`}
                        >
                          {goal.title}
                        </h3>

                        {goal.detail && (
                          <p className="mt-1 text-xs font-medium text-[#89938b]">
                            {goal.detail}
                          </p>
                        )}

                        <div className="mt-2 flex flex-wrap gap-2">
                          <span className="rounded-full bg-[#eee9f7] px-3 py-1 text-xs font-semibold text-[#7468B9]">
                            {goal.category || "Personal"}
                          </span>

                          <span
                            className={`rounded-full px-3 py-1 text-xs font-semibold ${
                              goal.goal_type === "competition"
                                ? "bg-[#fff0ce] text-[#92794e]"
                                : "bg-[#e8eee7] text-[#718477]"
                            }`}
                          >
                            {goal.goal_type === "competition"
                              ? "Competition"
                              : "Personal"}
                          </span>
                        </div>

                        {requiredFocus && (
                          <div className="mt-3 flex flex-wrap items-center gap-2">
                            {focusVerified ? (
                              <span className="rounded-full bg-[#e8eee7] px-3 py-1 text-xs font-semibold text-[#64836a]">
                                ✓ Focus verified ({focusProof.minutes} min)
                              </span>
                            ) : (
                              <>
                                <span className="rounded-full bg-[#fff0ce] px-3 py-1 text-xs font-semibold text-[#92794e]">
                                  Focus required ({requiredFocus} min)
                                </span>
                                <a
                                  href={`/focus?goalId=${goal.id}&minutes=${requiredFocus}&title=${encodeURIComponent(goal.title)}`}
                                  className="rounded-full bg-[#eee9f7] px-3 py-1 text-xs font-semibold text-[#7468B9] hover:bg-[#e5def2]"
                                >
                                  Start {requiredFocus}m Focus →
                                </a>
                              </>
                            )}
                          </div>
                        )}

                        {goal.goal_type === "competition" && (
                          <div className="mt-4 rounded-2xl bg-[#faf9f6] p-4">
                            <p className="text-sm font-semibold">
                              {hasProof ? "✓ Proof uploaded" : "Proof required"}
                            </p>
                            <p className="mt-1 text-xs text-[#929990]">
                              {hasProof
                                ? goal.is_completed
                                  ? "Completed and shared to your feed."
                                  : `Finish your ${requiredFocus}-minute Focus session to complete and share to your feed.`
                                : "Upload a photo or video to auto-complete and share to your feed."}
                            </p>

                            <label className="mt-3 inline-flex cursor-pointer rounded-full bg-[#eee9f7] px-4 py-2 text-xs font-semibold text-[#7468B9]">
                              {busy ? "Uploading..." : "Upload photo or video"}
                              <input
                                type="file"
                                accept="image/*,video/*"
                                className="hidden"
                                disabled={busy}
                                onChange={(event) => {
                                  const file = event.target.files?.[0];
                                  if (file) uploadProof(goal.id, file);
                                  event.target.value = "";
                                }}
                              />
                            </label>

                            {goalProofs.map((proof) => (
                              <div key={proof.id} className="mt-3">
                                {proof.signedUrl ? (
                                  proof.media_type === "image" ? (
                                    proof.storage_path
                                      .toLowerCase()
                                      .endsWith(".heic") ? (
                                      <a
                                        href={proof.signedUrl}
                                        target="_blank"
                                        rel="noreferrer"
                                        className="inline-flex items-center gap-2 rounded-xl bg-white px-3 py-2 text-xs font-semibold text-[#7468B9] shadow-sm hover:bg-[#eee9f7]"
                                      >
                                        📸 Open HEIC proof →
                                      </a>
                                    ) : (
                                      <a
                                        href={proof.signedUrl}
                                        target="_blank"
                                        rel="noreferrer"
                                      >
                                        <img
                                          src={proof.signedUrl}
                                          alt="Uploaded goal proof"
                                          className="max-h-64 rounded-xl object-contain"
                                        />
                                      </a>
                                    )
                                  ) : (
                                    <video
                                      src={proof.signedUrl}
                                      controls
                                      className="max-h-64 w-full rounded-xl"
                                    />
                                  )
                                ) : (
                                  <p className="text-xs text-[#929990]">
                                    Proof uploaded. Preview unavailable.
                                  </p>
                                )}
                              </div>
                            ))}
                          </div>
                        )}

                        {goal.goal_type === "personal" && (
                          <div className="mt-3 flex flex-wrap items-center gap-2">
                            <button
                              onClick={() => checkIn(goal.id)}
                              disabled={busy || checkedIn || !today}
                              className={`rounded-full px-4 py-2 text-xs font-semibold ${
                                checkedIn
                                  ? "bg-[#e8eee7] text-[#718477]"
                                  : "bg-[#fff0ce] text-[#92794e] hover:bg-[#f9e5b7]"
                              } disabled:opacity-70`}
                            >
                              {checkedIn
                                ? "✓ Checked in today"
                                : busy
                                  ? "Saving..."
                                  : "Check in today"}
                            </button>

                            <button
                              onClick={() => deleteGoal(goal.id)}
                              disabled={busy}
                              className="rounded-full px-3 py-2 text-xs text-[#b0a8a0] hover:bg-[#faf4f0] hover:text-red-500"
                            >
                              Delete
                            </button>
                          </div>
                        )}
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>

        <footer className="mt-10 pb-5 text-center text-xs text-[#a4aaa3]">
          Made for progress, not perfection. ✳
        </footer>
      </div>
    </main>
  );
}
