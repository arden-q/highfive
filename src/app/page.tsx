"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { createClient } from "@/lib/supabase";
import { compressImageFile } from "@/lib/compressImage";
import PersonalGoalModal from "@/components/PersonalGoalModal";
import {
  Checkin,
  Goal,
  GoalMilestone,
  GoalNote,
  MEASUREMENT_OPTIONS,
  MeasurementType,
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

  if (diffDays < 0)
    return { label: "Past due", className: "bg-[#fceeee] text-[#b94c4c]" };
  if (diffDays === 0)
    return { label: "Due today", className: "bg-[#fff0ce] text-[#92794e]" };
  if (diffDays === 1)
    return { label: "1 day left", className: "bg-[#fff0ce] text-[#92794e]" };
  if (diffDays <= 7)
    return {
      label: `${diffDays} days left`,
      className: "bg-[#fff0ce] text-[#92794e]",
    };
  return {
    label: `Due ${new Date(`${targetDate}T12:00:00`).toLocaleDateString(
      "en-US",
      {
        month: "short",
        day: "numeric",
      }
    )}`,
    className: "bg-[#f5f4ec] text-[#777c70]",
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

  // Create form state
  const [title, setTitle] = useState("");
  const [detail, setDetail] = useState("");
  const [whyItMatters, setWhyItMatters] = useState("");
  const [category, setCategory] = useState("Personal");
  const [targetDate, setTargetDate] = useState("");
  const [goalType, setGoalType] = useState<"personal" | "competition">(
    "personal"
  );
  const [measurementType, setMeasurementType] =
    useState<MeasurementType>("learning");
  const [weeklyCommitment, setWeeklyCommitment] = useState("");
  const [draftMilestones, setDraftMilestones] = useState<string[]>([]);
  const [draftMilestoneInput, setDraftMilestoneInput] = useState("");
  const [showForm, setShowForm] = useState(false);

  // Expanded personal goal modal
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

  function addDraftMilestone() {
    const trimmed = draftMilestoneInput.trim();
    if (!trimmed) return;
    setDraftMilestones((prev) => [...prev, trimmed]);
    setDraftMilestoneInput("");
  }

  async function addGoal() {
    if (!title.trim() || !userId) return;

    setSaving(true);
    setError("");

    const parsedCommitment =
      goalType === "personal" && weeklyCommitment
        ? Math.min(7, Math.max(1, Number.parseInt(weeklyCommitment, 10)))
        : null;

    const { data, error } = await supabase
      .from("goals")
      .insert({
        user_id: userId,
        title: title.trim(),
        detail: detail.trim(),
        category,
        target_date: targetDate || null,
        goal_type: goalType,
        is_completed: false,
        why_it_matters:
          goalType === "personal" ? whyItMatters.trim() || null : null,
        measurement_type:
          goalType === "personal" ? measurementType : "milestones",
        weekly_commitment:
          parsedCommitment && !Number.isNaN(parsedCommitment)
            ? parsedCommitment
            : null,
      })
      .select()
      .single();

    if (error || !data) {
      setError(error?.message || "Could not create goal.");
      setSaving(false);
      return;
    }

    const newGoal = data as Goal;
    setGoals((previous) => [newGoal, ...previous]);

    if (goalType === "personal" && draftMilestones.length > 0) {
      const { data: insertedMilestones, error: msError } = await supabase
        .from("goal_milestones")
        .insert(
          draftMilestones.map((msTitle, idx) => ({
            goal_id: newGoal.id,
            user_id: userId,
            title: msTitle,
            status: "not_started",
            position: idx,
          }))
        )
        .select("*");

      if (msError) {
        setError(msError.message);
      } else if (insertedMilestones) {
        setMilestones((prev) => [
          ...prev,
          ...(insertedMilestones as GoalMilestone[]),
        ]);
      }
    }

    setTitle("");
    setDetail("");
    setWhyItMatters("");
    setCategory("Personal");
    setTargetDate("");
    setGoalType("personal");
    setMeasurementType("learning");
    setWeeklyCommitment("");
    setDraftMilestones([]);
    setDraftMilestoneInput("");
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

  return (
    <main className="min-h-screen bg-[#faf9f6] px-5 py-8 pb-24 text-[#34433a]">
      <div className="mx-auto max-w-3xl">
        <header className="mb-8 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-3xl font-bold tracking-tight">
              highfive <span className="text-[#9bb89e]">✳</span>
            </h1>
            <p className="mt-1 text-sm text-[#89938b]">
              Build toward something meaningful.
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            <a
              href="/challenges"
              className="rounded-full bg-[#e8eee7] px-4 py-2 text-sm font-semibold text-[#557059]"
            >
              Challenges
            </a>
            <a
              href="/activity"
              className="rounded-full bg-[#fff0ce] px-4 py-2 text-sm font-semibold text-[#92794e]"
            >
              Activity
            </a>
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

        {/* Stats row */}
        <section className="mb-6 grid grid-cols-2 gap-4 sm:grid-cols-3">
          <div className="rounded-3xl bg-[#e8eee7] p-5">
            <p className="text-xs font-semibold text-[#718477]">
              Milestones reached
            </p>
            <p className="mt-2 text-3xl font-bold">
              {completedMilestoneTotal}
              {activeMilestoneTotal > 0 ? `/${activeMilestoneTotal}` : ""}
            </p>
            <p className="mt-1 text-xs text-[#718477]">Across your goals</p>
          </div>

          <div className="rounded-3xl bg-[#fff0ce] p-5">
            <p className="text-xs font-semibold text-[#9a8051]">
              Current streak
            </p>
            <p className="mt-2 text-3xl font-bold">{streak} 🔥</p>
            <p className="mt-1 text-xs text-[#9a8051]">Active days</p>
          </div>

          <div className="col-span-2 rounded-3xl bg-[#eee9f7] p-5 sm:col-span-1">
            <p className="text-xs font-semibold text-[#897ca2]">
              Today&apos;s sessions
            </p>
            <p className="mt-2 text-3xl font-bold">
              {checkedGoalIds.size}/{goals.length}
            </p>
            <p className="mt-1 text-xs text-[#897ca2]">Checked in today</p>
          </div>
        </section>

        {/* Weekly Activity */}
        <section className="mb-7 rounded-3xl border border-[#eeeae3] bg-white p-5">
          <h2 className="font-bold">Your week</h2>
          <p className="mt-1 text-sm text-[#929990]">
            Weekly consistency is tracked separately from milestone progress.
          </p>
          <div className="mt-5 grid grid-cols-7 gap-2">
            {weeklyActivity.map((day) => (
              <div key={day.date} className="text-center">
                <p className="mb-2 text-xs text-[#929990]">{day.label}</p>
                <div
                  className={`mx-auto flex h-9 w-9 items-center justify-center rounded-full text-sm transition ${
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

        {/* Goals Section */}
        <section>
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h2 className="text-xl font-bold">Your goals</h2>
              <p className="text-sm text-[#929990]">
                Click any personal goal to view or edit its journey.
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
            <div className="mb-5 rounded-3xl border border-[#eeeae3] bg-white p-5 shadow-sm">
              <div className="mb-4 grid grid-cols-2 gap-2 rounded-2xl bg-[#f5f4ec] p-1">
                <button
                  type="button"
                  onClick={() => setGoalType("personal")}
                  className={`rounded-xl py-2 text-xs font-bold transition ${
                    goalType === "personal"
                      ? "bg-white text-[#34433a] shadow-sm"
                      : "text-[#89938b]"
                  }`}
                >
                  Personal goal
                </button>
                <button
                  type="button"
                  onClick={() => setGoalType("competition")}
                  className={`rounded-xl py-2 text-xs font-bold transition ${
                    goalType === "competition"
                      ? "bg-white text-[#92794e] shadow-sm"
                      : "text-[#89938b]"
                  }`}
                >
                  Competition (proof)
                </button>
              </div>

              <label className="mb-1 block text-xs font-semibold text-[#65695f]">
                Specific outcome
              </label>
              <input
                value={title}
                onChange={(event) => setTitle(event.target.value)}
                placeholder={
                  goalType === "personal"
                    ? "e.g., Learn 5 guitar songs, Read 3 books"
                    : "e.g., Run 2 miles today"
                }
                className="mb-3 w-full rounded-xl border border-[#e9e7e1] bg-[#faf9f6] px-4 py-3 text-sm outline-none focus:border-[#91ad96]"
              />

              {goalType === "personal" ? (
                <>
                  <label className="mb-1 block text-xs font-semibold text-[#65695f]">
                    Why it matters
                  </label>
                  <textarea
                    value={whyItMatters}
                    onChange={(event) => setWhyItMatters(event.target.value)}
                    placeholder="Why is this goal meaningful to you?"
                    rows={2}
                    className="mb-3 w-full resize-none rounded-xl border border-[#e9e7e1] bg-[#faf9f6] px-4 py-3 text-sm outline-none focus:border-[#91ad96]"
                  />

                  <div className="mb-3 grid gap-3 sm:grid-cols-2">
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-[#65695f]">
                        Progress measurement
                      </label>
                      <select
                        value={measurementType}
                        onChange={(event) =>
                          setMeasurementType(
                            event.target.value as MeasurementType
                          )
                        }
                        className="w-full rounded-xl border border-[#e9e7e1] bg-[#faf9f6] px-3 py-2.5 text-sm outline-none focus:border-[#91ad96]"
                      >
                        {MEASUREMENT_OPTIONS.map((opt) => (
                          <option key={opt.value} value={opt.value}>
                            {opt.label} ({opt.unit})
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="mb-1 block text-xs font-semibold text-[#65695f]">
                        Weekly commitment (optional)
                      </label>
                      <input
                        type="number"
                        min={1}
                        max={7}
                        value={weeklyCommitment}
                        onChange={(event) =>
                          setWeeklyCommitment(event.target.value)
                        }
                        placeholder="Sessions per week (1–7)"
                        className="w-full rounded-xl border border-[#e9e7e1] bg-[#faf9f6] px-3 py-2.5 text-sm outline-none focus:border-[#91ad96]"
                      />
                    </div>
                  </div>

                  {/* Inline Milestones Builder */}
                  <div className="mb-3 rounded-2xl bg-[#f8f6ef] p-4">
                    <label className="mb-2 block text-xs font-semibold text-[#65695f]">
                      Milestones to complete
                    </label>
                    <div className="flex gap-2">
                      <input
                        value={draftMilestoneInput}
                        onChange={(e) => setDraftMilestoneInput(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") {
                            e.preventDefault();
                            addDraftMilestone();
                          }
                        }}
                        placeholder={
                          MEASUREMENT_OPTIONS.find(
                            (m) => m.value === measurementType
                          )?.placeholder || "Add a milestone..."
                        }
                        className="flex-1 rounded-xl border border-[#e5e2d9] bg-white px-3 py-2 text-sm outline-none focus:border-[#91ad96]"
                      />
                      <button
                        type="button"
                        onClick={addDraftMilestone}
                        className="rounded-xl bg-[#e8eee7] px-3.5 py-2 text-xs font-semibold text-[#557059]"
                      >
                        + Add
                      </button>
                    </div>
                    {draftMilestones.length > 0 && (
                      <ul className="mt-3 space-y-1.5">
                        {draftMilestones.map((ms, index) => (
                          <li
                            key={`${ms}-${index}`}
                            className="flex items-center justify-between rounded-xl bg-white px-3 py-1.5 text-xs text-[#34433a]"
                          >
                            <span>
                              {index + 1}. {ms}
                            </span>
                            <button
                              type="button"
                              onClick={() =>
                                setDraftMilestones((prev) =>
                                  prev.filter((_, i) => i !== index)
                                )
                              }
                              className="text-[#b0a8a0] hover:text-red-500"
                            >
                              ×
                            </button>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                </>
              ) : (
                <textarea
                  value={detail}
                  onChange={(event) => setDetail(event.target.value)}
                  placeholder="Add a little detail (optional)"
                  rows={2}
                  className="mb-3 w-full resize-none rounded-xl border border-[#e9e7e1] bg-[#faf9f6] px-4 py-3 text-sm outline-none focus:border-[#91ad96]"
                />
              )}

              <div className="mb-4 grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#65695f]">
                    Category
                  </label>
                  <select
                    value={category}
                    onChange={(event) => setCategory(event.target.value)}
                    className="w-full rounded-xl border border-[#e9e7e1] bg-[#faf9f6] px-3 py-2.5 text-sm outline-none focus:border-[#91ad96]"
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
                  <label className="mb-1 block text-xs font-semibold text-[#65695f]">
                    Target date (optional)
                  </label>
                  <input
                    type="date"
                    value={targetDate}
                    min={today || undefined}
                    onChange={(event) => setTargetDate(event.target.value)}
                    className="w-full rounded-xl border border-[#e9e7e1] bg-[#faf9f6] px-3 py-2.5 text-sm outline-none focus:border-[#91ad96]"
                  />
                </div>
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
                      className="hf-animate-card cursor-pointer rounded-3xl border border-[#eeeae3] bg-white p-5 transition-all duration-200 hover:-translate-y-0.5 hover:border-[#d3dfd4] hover:shadow-sm active:scale-[0.99]"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="rounded-full bg-[#eee9f7] px-2.5 py-0.5 text-[11px] font-semibold text-[#7468B9]">
                              {goal.category || "Personal"}
                            </span>
                            {goal.weekly_commitment && (
                              <span className="rounded-full bg-[#f5f4ec] px-2.5 py-0.5 text-[11px] font-medium text-[#777c70]">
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

                          <h3 className="mt-2 text-base font-bold text-[#34433a]">
                            {goal.title}
                          </h3>

                          {/* Milestone Journey Progress */}
                          {goalMilestones.length > 0 ? (
                            <div className="mt-3">
                              <div className="flex items-center justify-between text-xs">
                                <span className="font-semibold text-[#557059]">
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
                                        ? "bg-[#91ad96]"
                                        : m.status === "in_progress"
                                          ? "bg-[#e9d294]"
                                          : "bg-[#ebe8e0]"
                                    }`}
                                  />
                                ))}
                              </div>

                              {(nextMilestone || goal.next_action) && (
                                <div className="mt-3 flex flex-col gap-0.5 text-xs text-[#65695f]">
                                  {nextMilestone && (
                                    <p>
                                      <span className="font-semibold text-[#34433a]">
                                        Next milestone:
                                      </span>{" "}
                                      {nextMilestone.title}
                                    </p>
                                  )}
                                  {goal.next_action && (
                                    <p>
                                      <span className="font-semibold text-[#34433a]">
                                        Next action:
                                      </span>{" "}
                                      {goal.next_action}
                                    </p>
                                  )}
                                </div>
                              )}
                            </div>
                          ) : (
                            <p className="mt-2 text-xs text-[#89938b]">
                              Tap to add milestones and track your progress →
                            </p>
                          )}
                        </div>
                      </div>

                      {/* Quick actions (stop propagation so modal doesn't open) */}
                      <div
                        className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-[#f3f1ec] pt-3"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <button
                          onClick={() => checkIn(goal.id)}
                          disabled={busy || checkedIn || !today}
                          className={`rounded-full px-3.5 py-1.5 text-xs font-semibold ${
                            checkedIn
                              ? "bg-[#e8eee7] text-[#718477]"
                              : "bg-[#fff0ce] text-[#92794e] hover:bg-[#f9e5b7]"
                          } disabled:opacity-70`}
                        >
                          {checkedIn
                            ? "✓ Worked on today"
                            : busy
                              ? "Saving..."
                              : "Log today's session"}
                        </button>

                        <button
                          onClick={() => deleteGoal(goal.id)}
                          disabled={busy}
                          className="rounded-full px-3 py-1.5 text-xs text-[#b0a8a0] hover:bg-[#faf4f0] hover:text-red-500"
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
                    className="hf-animate-card rounded-3xl border border-[#eeeae3] bg-white p-5"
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
                          <p className="mt-1 text-sm text-[#929990]">
                            {goal.detail}
                          </p>
                        )}

                        <div className="mt-2 flex flex-wrap gap-2">
                          <span className="rounded-full bg-[#eee9f7] px-3 py-1 text-xs font-semibold text-[#7468B9]">
                            {goal.category || "Personal"}
                          </span>

                          <span className="rounded-full bg-[#fff0ce] px-3 py-1 text-xs font-semibold text-[#92794e]">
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

                        <div className="mt-4 rounded-2xl bg-[#faf9f6] p-4">
                          <p className="text-sm font-semibold">
                            {hasProof
                              ? "✓ Proof uploaded — posted to feed"
                              : "Proof required"}
                          </p>
                          <p className="mt-1 text-xs text-[#929990]">
                            {hasProof
                              ? "Your competition goal is complete and shared to your feed."
                              : "Upload a photo or video to automatically complete this goal and share it to your feed."}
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
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>

        <footer className="mt-10 pb-5 text-center text-xs text-[#a4aaa3]">
          Made for progress, not perfection. ✳{" "}
          <a href="/privacy" className="underline hover:text-[#34433a]">
            Privacy Policy
          </a>
        </footer>
      </div>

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
