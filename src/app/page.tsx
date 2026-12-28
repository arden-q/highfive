"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Sparkles,
  Timer,
  TrendingUp,
  Flame,
  CheckCircle2,
  Check,
  Plus,
  Users,
  UserRound,
  Target,
  Image as ImageIcon,
} from "lucide-react";
import { createClient } from "@/lib/supabase";
import { compressImageFile } from "@/lib/compressImage";
import PersonalGoalModal from "@/components/PersonalGoalModal";
import GoalWizard, { WizardGoalPayload } from "@/components/GoalWizard";
import {
  Checkin,
  Goal,
  GoalMilestone,
  GoalNote,
  MilestoneStatus,
  Proof,
  getMeasurementUnit,
} from "@/types/goals";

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

function getStartOfWeekDate(todayString: string) {
  const [year, month, day] = todayString.split("-").map(Number);
  const date = new Date(year, month - 1, day);
  const diff = (date.getDay() + 6) % 7; // Monday as start of week
  date.setDate(date.getDate() - diff);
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

function getDeadlineBadge(
  targetDate: string | null | undefined,
  today: string | null
) {
  if (!targetDate || !today) return null;
  const target = new Date(`${targetDate}T12:00:00`).getTime();
  const now = new Date(`${today}T12:00:00`).getTime();
  const diffDays = Math.round((target - now) / (1000 * 60 * 60 * 24));

  if (diffDays < 0) {
    return {
      label: "Past due",
      className:
        "bg-[var(--hf-danger-bg)] text-[var(--hf-danger)] border border-[var(--hf-danger)]/20",
    };
  }
  if (diffDays === 0) {
    return {
      label: "Due today",
      className: "bg-hf-primary/15 text-hf-primary border border-hf-primary/25",
    };
  }
  if (diffDays === 1) {
    return {
      label: "1 day left",
      className: "bg-hf-primary/15 text-hf-primary border border-hf-primary/25",
    };
  }
  if (diffDays <= 7) {
    return {
      label: `${diffDays} days left`,
      className: "bg-hf-surface text-hf-deep border border-hf-border",
    };
  }
  return {
    label: `Due ${new Date(`${targetDate}T12:00:00`).toLocaleDateString(
      "en-US",
      {
        month: "short",
        day: "numeric",
      }
    )}`,
    className: "bg-hf-surface text-hf-secondary border border-hf-border",
  };
}

export default function Home() {
  const supabase = useMemo(() => createClient(), []);

  const [goals, setGoals] = useState<Goal[]>([]);
  const [milestones, setMilestones] = useState<GoalMilestone[]>([]);
  const [notes, setNotes] = useState<GoalNote[]>([]);
  const [checkins, setCheckins] = useState<Checkin[]>([]);
  const [proofs, setProofs] = useState<Proof[]>([]);
  const [userId, setUserId] = useState<string | null>(null);
  const [today, setToday] = useState<string | null>(null);

  const [showForm, setShowForm] = useState(false);
  const [selectedGoalId, setSelectedGoalId] = useState<string | null>(null);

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

      if (fetchError) return fetchError.message;
      if (existing) return null;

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

    const [
      goalsResult,
      checkinsResult,
      proofsResult,
      milestonesResult,
      notesResult,
    ] = await Promise.all([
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

      supabase
        .from("goal_milestones")
        .select("*")
        .eq("user_id", user.id)
        .order("position", { ascending: true })
        .order("created_at", { ascending: true }),

      supabase
        .from("goal_notes")
        .select("*")
        .eq("user_id", user.id)
        .order("created_at", { ascending: false }),
    ]);

    if (goalsResult.error) setError(goalsResult.error.message);
    else setGoals((goalsResult.data || []) as Goal[]);

    if (checkinsResult.error) setError(checkinsResult.error.message);
    else setCheckins((checkinsResult.data || []) as Checkin[]);

    if (!milestonesResult.error) {
      setMilestones((milestonesResult.data || []) as GoalMilestone[]);
    }

    if (!notesResult.error) {
      setNotes((notesResult.data || []) as GoalNote[]);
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
    setToday(getLocalDate(new Date()));
    loadDashboard();
  }, [loadDashboard]);

  const checkedGoalIds = useMemo(() => {
    const ids = new Set<string>();
    if (!today) return ids;
    checkins.forEach((checkin) => {
      if (checkin.checkin_date === today) ids.add(checkin.goal_id);
    });
    return ids;
  }, [checkins, today]);

  const weeklyStartDate = useMemo(
    () => (today ? getStartOfWeekDate(today) : null),
    [today]
  );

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
      for (let j = 0; j < i; j++) date = getPreviousDate(date);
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

  function getWeeklyCheckinCount(goalId: string) {
    if (!weeklyStartDate) return 0;
    return checkins.filter(
      (c) => c.goal_id === goalId && c.checkin_date >= weeklyStartDate
    ).length;
  }

  async function handleWizardSubmit(payload: WizardGoalPayload) {
    if (!userId) return;
    setSaving(true);
    setError("");

    const detailParts: string[] = [];
    if (payload.minutesPerSession) {
      detailParts.push(`${payload.minutesPerSession} min/session`);
    }
    if (payload.preferredDays.length > 0) {
      detailParts.push(payload.preferredDays.join(", "));
    }

    const { data, error: goalErr } = await supabase
      .from("goals")
      .insert({
        user_id: userId,
        title: payload.title,
        detail: detailParts.join(" · "),
        category: payload.category,
        target_date: payload.targetDate,
        goal_type: payload.goalType,
        is_completed: false,
        why_it_matters: payload.whyItMatters || null,
        measurement_type:
          payload.goalType === "personal"
            ? payload.measurementType
            : "milestones",
        weekly_commitment: payload.weeklyCommitment,
      })
      .select()
      .single();

    if (goalErr || !data) {
      setError(goalErr?.message || "Could not create goal.");
      setSaving(false);
      return;
    }

    const newGoal = data as Goal;
    setGoals((prev) => [newGoal, ...prev]);

    if (payload.goalType === "personal" && payload.milestones.length > 0) {
      const { data: msData, error: msErr } = await supabase
        .from("goal_milestones")
        .insert(
          payload.milestones.map((msTitle, idx) => ({
            goal_id: newGoal.id,
            user_id: userId,
            title: msTitle,
            status: "not_started",
            position: idx,
          }))
        )
        .select("*");

      if (msErr) setError(msErr.message);
      else if (msData) {
        setMilestones((prev) => [...prev, ...(msData as GoalMilestone[])]);
      }
    }

    setShowForm(false);
    setSaving(false);
  }

  async function updateGoalDetails(
    goalId: string,
    updates: Partial<
      Pick<
        Goal,
        | "why_it_matters"
        | "target_date"
        | "weekly_commitment"
        | "next_action"
        | "measurement_type"
      >
    >
  ) {
    if (!userId) return;
    const { error } = await supabase
      .from("goals")
      .update(updates)
      .eq("id", goalId)
      .eq("user_id", userId);

    if (error) {
      setError(error.message);
      return;
    }

    setGoals((prev) =>
      prev.map((g) => (g.id === goalId ? { ...g, ...updates } : g))
    );
  }

  async function addMilestone(goalId: string, msTitle: string) {
    if (!userId) return;
    const currentForGoal = milestones.filter((m) => m.goal_id === goalId);
    const { data, error } = await supabase
      .from("goal_milestones")
      .insert({
        goal_id: goalId,
        user_id: userId,
        title: msTitle,
        status: "not_started",
        position: currentForGoal.length,
      })
      .select("*")
      .single();

    if (error) setError(error.message);
    else if (data) setMilestones((prev) => [...prev, data as GoalMilestone]);
  }

  async function updateMilestone(
    milestoneId: string,
    updates: { title?: string; status?: MilestoneStatus }
  ) {
    if (!userId) return;
    const payload: Record<string, unknown> = { ...updates };
    if (updates.status !== undefined) {
      payload.completed_at =
        updates.status === "completed" ? new Date().toISOString() : null;
    }

    const { data, error } = await supabase
      .from("goal_milestones")
      .update(payload)
      .eq("id", milestoneId)
      .eq("user_id", userId)
      .select("*")
      .single();

    if (error) setError(error.message);
    else if (data) {
      setMilestones((prev) =>
        prev.map((m) => (m.id === milestoneId ? (data as GoalMilestone) : m))
      );
    }
  }

  async function deleteMilestone(milestoneId: string) {
    if (!userId) return;
    const { error } = await supabase
      .from("goal_milestones")
      .delete()
      .eq("id", milestoneId)
      .eq("user_id", userId);

    if (error) setError(error.message);
    else setMilestones((prev) => prev.filter((m) => m.id !== milestoneId));
  }

  async function addNote(
    goalId: string,
    content: string,
    milestoneId?: string | null
  ) {
    if (!userId) return;
    const { data, error } = await supabase
      .from("goal_notes")
      .insert({
        goal_id: goalId,
        user_id: userId,
        content,
        milestone_id: milestoneId || null,
      })
      .select("*")
      .single();

    if (error) setError(error.message);
    else if (data) setNotes((prev) => [data as GoalNote, ...prev]);
  }

  async function toggleGoal(goal: Goal) {
    setError("");
    if (
      goal.goal_type === "competition" &&
      !goal.is_completed &&
      !proofs.some((proof) => proof.goal_id === goal.id)
    ) {
      setError(
        "Upload photo or video proof to complete this competition goal."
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
        const postError = await ensureFeedPostForGoal(
          goal.id,
          goal.title,
          userId
        );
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

    const fileToUpload = await compressImageFile(file);
    const mediaType = fileToUpload.type.startsWith("image/")
      ? "image"
      : "video";
    const safeName = fileToUpload.name.replace(/[^a-zA-Z0-9._-]/g, "_");
    const storagePath = `${userId}/${goalId}/${Date.now()}-${safeName}`;

    const { error: uploadError } = await supabase.storage
      .from("goal-proofs")
      .upload(storagePath, fileToUpload);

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

    const { data: signedData } = await supabase.storage
      .from("goal-proofs")
      .createSignedUrl(storagePath, 3600);

    setProofs((previous) => [
      {
        ...data,
        media_type: mediaType,
        signedUrl: signedData?.signedUrl || "",
      },
      ...previous,
    ]);

    const goal = goals.find((g) => g.id === goalId);
    if (goal && goal.goal_type === "competition") {
      const { error: completeError } = await supabase
        .from("goals")
        .update({
          is_completed: true,
          completed_at: new Date().toISOString(),
        })
        .eq("id", goalId)
        .eq("user_id", userId);

      if (completeError) setError(completeError.message);
      else {
        setGoals((previous) =>
          previous.map((item) =>
            item.id === goalId ? { ...item, is_completed: true } : item
          )
        );
      }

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

      const postError = await ensureFeedPostForGoal(goalId, goal.title, userId);
      if (postError) setError(postError);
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
      setError(
        "Competition goals cannot be deleted. Upload proof to complete it!"
      );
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
      setCheckins((previous) => previous.filter((c) => c.goal_id !== goalId));
      setProofs((previous) => previous.filter((p) => p.goal_id !== goalId));
      setMilestones((previous) =>
        previous.filter((m) => m.goal_id !== goalId)
      );
      setNotes((previous) => previous.filter((n) => n.goal_id !== goalId));
    }

    setBusyGoal(null);
  }

  const selectedGoal = goals.find((g) => g.id === selectedGoalId) || null;
  const activeMilestoneTotal = milestones.length;
  const completedMilestoneTotal = milestones.filter(
    (m) => m.status === "completed"
  ).length;
  const progress =
    goals.length === 0
      ? 0
      : Math.round((checkedGoalIds.size / goals.length) * 100);

  return (
    <main className="min-h-screen bg-hf-bg px-5 py-8 pb-24 text-hf-text">
      <div className="mx-auto max-w-3xl">
        {/* Header */}
        <header className="mb-8 flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="flex items-center gap-2 text-3xl font-bold tracking-tight text-hf-text">
              highfive{" "}
              <Sparkles className="h-5 w-5 text-hf-primary" aria-hidden="true" />
            </h1>
            <p className="mt-1 text-sm text-hf-secondary">
              Build toward something meaningful.
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            <a
              href="/challenges"
              className="inline-flex items-center rounded-full border border-hf-border bg-hf-card px-4 py-2 text-sm font-semibold text-hf-text transition-colors hover:bg-hf-surface"
            >
              Challenges
            </a>
            <a
              href="/activity"
              className="inline-flex items-center rounded-full border border-hf-border bg-hf-card px-4 py-2 text-sm font-semibold text-hf-text transition-colors hover:bg-hf-surface"
            >
              Activity
            </a>
            <a
              href="/friends"
              className="inline-flex items-center gap-1.5 rounded-full border border-hf-border bg-hf-surface px-4 py-2 text-sm font-semibold text-hf-deep transition-colors hover:bg-hf-surface-hover"
            >
              <Users className="h-4 w-4 text-hf-primary" aria-hidden="true" />
              Friends →
            </a>
            <a
              href="/profile"
              className="inline-flex items-center gap-1.5 rounded-full border border-hf-border bg-hf-card px-4 py-2 text-sm font-semibold text-hf-text transition-colors hover:bg-hf-surface"
            >
              <UserRound className="h-4 w-4 text-hf-primary" aria-hidden="true" />
              My profile →
            </a>
          </div>
        </header>

        {/* Focus Space */}
        <a
          href="/focus"
          className="mb-6 flex items-center justify-between rounded-3xl border border-hf-border bg-hf-surface p-5 transition-colors hover:bg-hf-surface-hover"
        >
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-hf-primary">
              YOUR FOCUS SPACE
            </p>
            <h2 className="mt-1 text-xl font-bold text-hf-deep">
              Ready to concentrate?
            </h2>
            <p className="mt-1 text-sm text-hf-secondary">
              Start a 25-minute focus session.
            </p>
          </div>
          <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl border border-hf-border bg-hf-card text-hf-primary shadow-sm">
            <Timer className="h-7 w-7" strokeWidth={2} aria-hidden="true" />
          </div>
        </a>

        {/* Daily Progress */}
        <section className="mb-6 rounded-3xl border border-hf-border bg-hf-card p-6">
          <p className="text-xs font-semibold uppercase tracking-wider text-hf-secondary">
            YOUR DAILY PROGRESS
          </p>
          <div className="mt-3 flex items-end justify-between">
            <div>
              <h2 className="text-4xl font-bold tabular-nums text-hf-text">
                {progress}%
              </h2>
              <p className="mt-1 text-sm text-hf-secondary">
                {checkedGoalIds.size} of {goals.length} goals checked in
                {activeMilestoneTotal > 0
                  ? ` · ${completedMilestoneTotal}/${activeMilestoneTotal} milestones`
                  : ""}
              </p>
            </div>
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-hf-surface text-hf-primary">
              <TrendingUp className="h-6 w-6" strokeWidth={2.25} aria-hidden="true" />
            </div>
          </div>
          <div className="mt-5 h-3 overflow-hidden rounded-full bg-hf-surface">
            <div
              className="h-full rounded-full bg-hf-primary transition-all duration-300"
              style={{ width: `${progress}%` }}
            />
          </div>
        </section>

        {/* Streak & Today's Check-ins */}
        <section className="mb-6 grid grid-cols-2 gap-4">
          <div className="rounded-3xl border border-hf-border bg-hf-surface p-5">
            <div className="flex items-center justify-between">
              <p className="text-sm font-medium text-hf-secondary">
                Current streak
              </p>
              <Flame className="h-5 w-5 text-hf-primary" strokeWidth={2} aria-hidden="true" />
            </div>
            <p className="mt-2 text-3xl font-bold tabular-nums text-hf-deep">
              {streak}
            </p>
            <p className="mt-1 text-xs text-hf-secondary">
              Consecutive active days
            </p>
          </div>

          <div className="rounded-3xl border border-hf-border bg-hf-card p-5">
            <div className="flex items-center justify-between">
              <p className="text-sm font-medium text-hf-secondary">
                Today&apos;s check-ins
              </p>
              <CheckCircle2 className="h-5 w-5 text-hf-primary" strokeWidth={2} aria-hidden="true" />
            </div>
            <p className="mt-2 text-3xl font-bold tabular-nums text-hf-text">
              {checkedGoalIds.size}/{goals.length}
            </p>
            <p className="mt-1 text-xs text-hf-secondary">
              Goals you&apos;ve checked in
            </p>
          </div>
        </section>

        {/* Weekly Activity */}
        <section className="mb-7 rounded-3xl border border-hf-border bg-hf-card p-5">
          <h2 className="font-bold text-hf-text">Your week</h2>
          <p className="mt-1 text-sm text-hf-secondary">
            Weekly consistency is tracked separately from milestone progress.
          </p>
          <div className="mt-5 grid grid-cols-7 gap-2">
            {weeklyActivity.map((day) => (
              <div key={day.date} className="text-center">
                <p className="mb-2 text-xs font-medium text-hf-secondary">
                  {day.label}
                </p>
                <div
                  className={`mx-auto flex h-9 w-9 items-center justify-center rounded-full text-sm transition-colors ${
                    day.active
                      ? "bg-hf-primary text-white"
                      : "border border-hf-border bg-hf-surface text-hf-secondary"
                  }`}
                >
                  {day.active ? (
                    <Check className="h-4 w-4" strokeWidth={2.5} aria-hidden="true" />
                  ) : (
                    "·"
                  )}
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* Goals Section */}
        <section>
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h2 className="text-xl font-bold text-hf-text">Your goals</h2>
              <p className="text-sm text-hf-secondary">
                Click any personal goal to view or edit its journey.
              </p>
            </div>
            <button
              onClick={() => setShowForm(true)}
              className="inline-flex items-center gap-1.5 rounded-full bg-hf-primary px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-hf-primary-hover"
            >
              <Plus className="h-4 w-4" strokeWidth={2.5} aria-hidden="true" />
              Add goal
            </button>
          </div>

          {error && (
            <div className="mb-4 rounded-2xl border border-[var(--hf-danger)]/20 bg-[var(--hf-danger-bg)] p-4 text-sm text-[var(--hf-danger)]">
              {error}
            </div>
          )}

          {loading ? (
            <div className="rounded-3xl border border-hf-border bg-hf-card p-8 text-center text-hf-secondary">
              Loading your goals...
            </div>
          ) : goals.length === 0 ? (
            <div className="rounded-3xl border border-dashed border-hf-border bg-hf-card p-8 text-center">
              <Target
                className="mx-auto h-10 w-10 text-hf-primary"
                strokeWidth={1.75}
                aria-hidden="true"
              />
              <h3 className="mt-3 font-semibold text-hf-text">
                Your journey starts here
              </h3>
              <p className="mt-1 text-sm text-hf-secondary">
                Add your first specific goal and break it into milestones.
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
                const deadlineBadge = getDeadlineBadge(goal.target_date, today);

                if (goal.goal_type === "personal") {
                  const goalMilestones = milestones.filter(
                    (m) => m.goal_id === goal.id
                  );
                  const completedCount = goalMilestones.filter(
                    (m) => m.status === "completed"
                  ).length;
                  const nextMilestone = goalMilestones.find(
                    (m) => m.status !== "completed"
                  );
                  const unitLabel = getMeasurementUnit(goal.measurement_type);
                  const weeklyCount = getWeeklyCheckinCount(goal.id);

                  return (
                    <article
                      key={goal.id}
                      onClick={() => setSelectedGoalId(goal.id)}
                      className="hf-animate-card cursor-pointer rounded-3xl border border-hf-border bg-hf-card p-5 transition-all duration-200 hover:-translate-y-0.5 hover:border-hf-primary/40 hover:shadow-sm active:scale-[0.99]"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="rounded-full bg-hf-surface px-2.5 py-0.5 text-[11px] font-semibold text-hf-deep">
                              {goal.category || "Personal"}
                            </span>
                            {goal.weekly_commitment && (
                              <span className="rounded-full border border-hf-border bg-hf-bg px-2.5 py-0.5 text-[11px] font-medium text-hf-secondary">
                                {weeklyCount}/{goal.weekly_commitment} this week
                              </span>
                            )}
                            {deadlineBadge && (
                              <span
                                className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${deadlineBadge.className}`}
                              >
                                {deadlineBadge.label}
                              </span>
                            )}
                          </div>

                          <h3 className="mt-2 text-base font-bold text-hf-text">
                            {goal.title}
                          </h3>

                          {goal.detail && (
                            <p className="mt-0.5 text-xs text-hf-secondary">
                              {goal.detail}
                            </p>
                          )}

                          {/* Milestone Journey Progress */}
                          {goalMilestones.length > 0 ? (
                            <div className="mt-3">
                              <div className="flex items-center justify-between text-xs">
                                <span className="font-semibold text-hf-primary">
                                  {completedCount}/{goalMilestones.length}{" "}
                                  {unitLabel}
                                </span>
                              </div>

                              {/* Rounded milestone indicators */}
                              <div className="mt-2 flex gap-1.5">
                                {goalMilestones.map((m) => (
                                  <div
                                    key={m.id}
                                    title={m.title}
                                    className={`h-2 flex-1 rounded-full transition-all duration-500 ease-out ${
                                      m.status === "completed"
                                        ? "bg-hf-primary"
                                        : m.status === "in_progress"
                                          ? "bg-hf-primary/40"
                                          : "bg-hf-surface"
                                    }`}
                                  />
                                ))}
                              </div>

                              {(nextMilestone || goal.next_action) && (
                                <div className="mt-3 flex flex-col gap-0.5 text-xs text-hf-secondary">
                                  {nextMilestone && (
                                    <p>
                                      <span className="font-semibold text-hf-text">
                                        Next milestone:
                                      </span>{" "}
                                      {nextMilestone.title}
                                    </p>
                                  )}
                                  {goal.next_action && (
                                    <p>
                                      <span className="font-semibold text-hf-text">
                                        Next action:
                                      </span>{" "}
                                      {goal.next_action}
                                    </p>
                                  )}
                                </div>
                              )}
                            </div>
                          ) : (
                            <p className="mt-2 text-xs text-hf-secondary">
                              Tap to add milestones and track your progress →
                            </p>
                          )}
                        </div>
                      </div>

                      {/* Quick actions */}
                      <div
                        className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-hf-border pt-3"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <button
                          onClick={() => checkIn(goal.id)}
                          disabled={busy || checkedIn || !today}
                          className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                            checkedIn
                              ? "bg-hf-surface text-hf-primary"
                              : "bg-hf-primary text-white hover:bg-hf-primary-hover"
                          } disabled:opacity-70`}
                        >
                          {checkedIn ? (
                            <>
                              <Check className="h-3.5 w-3.5" strokeWidth={2.5} aria-hidden="true" />
                              Worked on today
                            </>
                          ) : busy ? (
                            "Saving..."
                          ) : (
                            "Log today's session"
                          )}
                        </button>

                        <button
                          onClick={() => deleteGoal(goal.id)}
                          disabled={busy}
                          className="rounded-full px-3 py-1.5 text-xs text-hf-secondary transition-colors hover:bg-[var(--hf-danger-bg)] hover:text-[var(--hf-danger)]"
                        >
                          Delete
                        </button>
                      </div>
                    </article>
                  );
                }

                // Competition goal card (preserved intact)
                return (
                  <article
                    key={goal.id}
                    className="hf-animate-card rounded-3xl border border-hf-border bg-hf-card p-5"
                  >
                    <div className="flex items-start gap-3">
                      <button
                        onClick={() => toggleGoal(goal)}
                        disabled={busy}
                        aria-label="Toggle goal completion"
                        className={`mt-1 flex h-7 w-7 shrink-0 items-center justify-center rounded-full border-2 transition-colors ${
                          goal.is_completed
                            ? "border-hf-primary bg-hf-primary text-white"
                            : "border-hf-border"
                        }`}
                      >
                        {goal.is_completed ? (
                          <Check className="h-4 w-4" strokeWidth={2.5} aria-hidden="true" />
                        ) : (
                          ""
                        )}
                      </button>

                      <div className="min-w-0 flex-1">
                        <h3
                          className={`font-semibold ${
                            goal.is_completed
                              ? "text-hf-secondary line-through"
                              : "text-hf-text"
                          }`}
                        >
                          {goal.title}
                        </h3>

                        {goal.detail && (
                          <p className="mt-1 text-sm text-hf-secondary">
                            {goal.detail}
                          </p>
                        )}

                        <div className="mt-2 flex flex-wrap gap-2">
                          <span className="rounded-full bg-hf-surface px-3 py-1 text-xs font-semibold text-hf-deep">
                            {goal.category || "Personal"}
                          </span>

                          <span className="rounded-full border border-hf-primary/25 bg-hf-primary/10 px-3 py-1 text-xs font-semibold text-hf-primary">
                            Competition
                          </span>

                          {deadlineBadge && (
                            <span
                              className={`rounded-full px-3 py-1 text-xs font-semibold ${deadlineBadge.className}`}
                            >
                              {deadlineBadge.label}
                            </span>
                          )}
                        </div>

                        <div className="mt-4 rounded-2xl border border-hf-border bg-hf-bg p-4">
                          <p className="text-sm font-semibold text-hf-text">
                            {hasProof
                              ? "Proof uploaded — posted to feed"
                              : "Proof required"}
                          </p>
                          <p className="mt-1 text-xs text-hf-secondary">
                            {hasProof
                              ? "Your competition goal is complete and shared to your feed."
                              : "Upload a photo or video to automatically complete this goal and share it to your feed."}
                          </p>

                          <label className="mt-3 inline-flex cursor-pointer items-center gap-1.5 rounded-full bg-hf-surface px-4 py-2 text-xs font-semibold text-hf-deep transition-colors hover:bg-hf-surface-hover">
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
                                      className="inline-flex items-center gap-2 rounded-xl border border-hf-border bg-hf-card px-3 py-2 text-xs font-semibold text-hf-primary shadow-sm transition-colors hover:bg-hf-surface"
                                    >
                                      <ImageIcon className="h-4 w-4" aria-hidden="true" />
                                      Open HEIC proof →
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
                                <p className="text-xs text-hf-secondary">
                                  Proof uploaded. Preview unavailable.
                                </p>
                              )}
                            </div>
                          ))}
                        </div>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>

        <footer className="mt-10 flex items-center justify-center gap-2 pb-5 text-center text-xs text-hf-secondary">
          <span>Made for progress, not perfection.</span>
          <Sparkles className="h-3.5 w-3.5 text-hf-primary" aria-hidden="true" />
          <a href="/privacy" className="underline hover:text-hf-text">
            Privacy Policy
          </a>
        </footer>
      </div>

      {/* 5-Step Goal Creation Wizard */}
      {showForm && (
        <GoalWizard
          today={today}
          saving={saving}
          onCancel={() => setShowForm(false)}
          onSubmit={handleWizardSubmit}
        />
      )}

      {/* Expanded Personal Goal View */}
      {selectedGoal && (
        <PersonalGoalModal
          goal={selectedGoal}
          milestones={milestones.filter((m) => m.goal_id === selectedGoal.id)}
          notes={notes.filter((n) => n.goal_id === selectedGoal.id)}
          weeklyCheckinCount={getWeeklyCheckinCount(selectedGoal.id)}
          onClose={() => setSelectedGoalId(null)}
          onUpdateGoal={updateGoalDetails}
          onAddMilestone={addMilestone}
          onUpdateMilestone={updateMilestone}
          onDeleteMilestone={deleteMilestone}
          onAddNote={addNote}
        />
      )}
    </main>
  );
}
