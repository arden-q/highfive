"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import Journey from "@/components/journey/Journey";
import Discover, { type Seed } from "@/components/journey/Discover";
import { usePartners, PartnerList } from "@/components/journey/Partners";
import { addActions } from "@/components/journey/plans";
import { initial, key, type State } from "@/components/daily/model";
import { syncDevice } from "@/components/daily/device";
import "@/components/journey/journey.css";
import {
  Plus,
  Settings,
  ArrowUpRight,
  Compass,
  Trophy,
  Target,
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
} from "@/types/goals";
import HighfiveLogo from "@/components/HighfiveLogo";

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
  const diff = (date.getDay() + 6) % 7;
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
  today: string | null,
) {
  if (!targetDate || !today) return null;
  const target = new Date(`${targetDate}T12:00:00`).getTime();
  const now = new Date(`${today}T12:00:00`).getTime();
  const diffDays = Math.round((target - now) / (1000 * 60 * 60 * 24));

  if (diffDays < 0) {
    return {
      label: "Past due",
      className: "bg-[var(--hf-danger-bg)] text-[var(--hf-danger)]",
    };
  }
  if (diffDays === 0) {
    return { label: "Due today", className: "bg-hf-surface text-hf-primary" };
  }
  if (diffDays === 1) {
    return { label: "1 day left", className: "bg-hf-surface text-hf-primary" };
  }
  if (diffDays <= 7) {
    return {
      label: `${diffDays} days left`,
      className: "bg-hf-surface text-hf-primary",
    };
  }
  return {
    label: `Due ${new Date(`${targetDate}T12:00:00`).toLocaleDateString(
      "en-US",
      {
        month: "short",
        day: "numeric",
      },
    )}`,
    className: "bg-hf-surface text-hf-secondary",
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

  const [tab, select] = useState("My goals");
  const [seed, prepare] = useState<Seed>();
  const [plan, setPlan] = useState<State | null>(null);
  const [revision, version] = useState(0);
  const [notice, notify] = useState("");
  const partners = usePartners(userId);
  function start(t?: Seed) {
    prepare(t);
    setError("");
    notify("");
    setShowForm(true);
  }
  async function savePlan(data: State) {
    if (!userId || !plan) throw Error("Planner unavailable. Refresh to retry.");
    const { notes, ...privatePlan } = data;
    const result = await supabase.rpc("hf_save_daily", {
      expected_owner: userId,
      expected_revision: revision,
      plan_data: privatePlan,
      changed_entries: [],
      removed_entries: [],
    });
    if (result.error || result.data !== revision + 1)
      throw Error(
        "Your planner changed or could not save. Refresh and try again.",
      );
    version(result.data);
    setPlan(data);
    void syncDevice(userId, data.items);
  }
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
    [supabase],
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
      plannerResult,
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
      supabase
        .from("hf_daily_plans")
        .select("plan,revision")
        .eq("owner_id", user.id)
        .maybeSingle(),
    ]);
    if (!plannerResult.error) {
      const stored = plannerResult.data?.plan || initial(key(), false);
      if (Array.isArray(stored.items)) {
        setPlan({ ...stored, notes: [] });
        version(plannerResult.data?.revision || 0);
      }
    }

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
        }),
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
    [today],
  );

  const checkinDates = useMemo(
    () => new Set(checkins.map((checkin) => checkin.checkin_date)),
    [checkins],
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

  const activeGoals = useMemo(
    () => goals.filter((goal) => !goal.is_completed),
    [goals],
  );

  const activeCheckedCount = useMemo(
    () => activeGoals.filter((goal) => checkedGoalIds.has(goal.id)).length,
    [activeGoals, checkedGoalIds],
  );

  const progress =
    activeGoals.length > 0
      ? Math.round((activeCheckedCount / activeGoals.length) * 100)
      : 0;

  function getWeeklyCheckinCount(goalId: string) {
    if (!weeklyStartDate) return 0;
    return checkins.filter(
      (c) => c.goal_id === goalId && c.checkin_date >= weeklyStartDate,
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
          })),
        )
        .select("*");

      if (msErr) setError(msErr.message);
      else if (msData) {
        setMilestones((prev) => [...prev, ...(msData as GoalMilestone[])]);
      }
    }

    if (
      payload.goalType === "personal" &&
      plan &&
      (payload.actions.length || Object.keys(payload.keepsake).length)
    ) {
      try {
        await savePlan({
          ...plan,
          items: addActions(
            plan.items,
            newGoal,
            payload.actions,
            payload.minutesPerSession || 25,
          ),
          keepsakes: { ...plan.keepsakes, [newGoal.id]: payload.keepsake },
        });
        if (payload.actions.length)
          notify(
            "Goal saved with first-week actions. Open Today to see your plan.",
          );
      } catch {
        setError(
          "Goal created, but the planner could not save the actions or reward. Refresh and add them from your goal.",
        );
      }
    }
    requestAnimationFrame(() => window.scrollTo(0, 0));
    select(payload.goalType === "personal" ? "My goals" : "Competitions");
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
    >,
  ) {
    if (!userId) return false;
    const { error } = await supabase
      .from("goals")
      .update(updates)
      .eq("id", goalId)
      .eq("user_id", userId);

    if (error) {
      setError(error.message);
      return false;
    }

    setGoals((prev) =>
      prev.map((g) => (g.id === goalId ? { ...g, ...updates } : g)),
    );
    return true;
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
    updates: { title?: string; status?: MilestoneStatus },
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

    if (error) {
      setError(error.message);
      return;
    }

    if (data) {
      const updatedMs = data as GoalMilestone;
      setMilestones((prev) =>
        prev.map((m) => (m.id === milestoneId ? updatedMs : m)),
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
    milestoneId?: string | null,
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
        "Upload photo or video proof to complete this competition goal.",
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
        item.id === goal.id
          ? {
              ...item,
              is_completed: newValue,
              completed_at: newValue ? new Date().toISOString() : null,
            }
          : item,
      ),
    );

    if (goal.goal_type === "personal") {
      requestAnimationFrame(() => window.scrollTo(0, 0));
      select(newValue ? "Achievements" : "My goals");
      notify(
        newValue
          ? "Goal achieved. Your story is private until you share it."
          : "Goal reopened.",
      );
    }
    if (goal.goal_type === "competition" && userId) {
      if (newValue) {
        const postError = await ensureFeedPostForGoal(
          goal.id,
          goal.title,
          userId,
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
            item.id === goalId
              ? {
                  ...item,
                  is_completed: true,
                  completed_at: new Date().toISOString(),
                }
              : item,
          ),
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
        "Competition goals cannot be deleted. Upload proof to complete it!",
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
      if (plan) {
        const keepsakes = { ...plan.keepsakes };
        delete keepsakes[goalId];
        try {
          await savePlan({
            ...plan,
            keepsakes,
            items: plan.items.map((x) =>
              x.goal === goalId ? { ...x, goal: "" } : x,
            ),
          });
        } catch {
          setError(
            "Goal removed. Private planner cleanup failed. Refresh your planner.",
          );
        }
      }
      setGoals((previous) => previous.filter((goal) => goal.id !== goalId));
      setCheckins((previous) => previous.filter((c) => c.goal_id !== goalId));
      setProofs((previous) => previous.filter((p) => p.goal_id !== goalId));
      setMilestones((previous) => previous.filter((m) => m.goal_id !== goalId));
      setNotes((previous) => previous.filter((n) => n.goal_id !== goalId));
    }

    setBusyGoal(null);
  }

  const shown = goals.filter((g) =>
    tab === "Achievements"
      ? g.is_completed
      : tab === "Competitions"
        ? g.goal_type === "competition"
        : !g.is_completed && g.goal_type === "personal",
  );
  if (tab === "Achievements")
    shown.sort((a, b) =>
      (b.completed_at || "").localeCompare(a.completed_at || ""),
    );
  const selectedGoal = goals.find((g) => g.id === selectedGoalId) || null;

  return (
    <main className="min-h-screen bg-hf-bg px-5 py-7 pb-24 text-hf-text">
      <div className="mx-auto max-w-3xl">
        <header className="mb-6 flex items-center justify-between gap-3">
          <div>
            <HighfiveLogo size={24} />
            <p className="mt-2 text-3xl font-bold tracking-tight text-hf-text">
              Goals
            </p>
          </div>

          <a
            href="/settings"
            aria-label="Settings"
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-hf-border bg-hf-card text-hf-primary hover:bg-hf-surface"
          >
            <Settings className="h-4 w-4" />
          </a>
        </header>

        <div className="j-tabs" aria-label="Goal views">
          {["My goals", "Discover", "Competitions", "Achievements"].map(
            (name) => (
              <button
                key={name}
                aria-pressed={tab === name}
                onClick={() => {
                  select(name);
                  notify("");
                }}
              >
                {name}
              </button>
            ),
          )}
        </div>
        {notice && (
          <p className="j-status" role="status">
            {notice}
          </p>
        )}
        {error && (
          <div className="j-status" role="alert">
            {error}
            {!userId && <Link href="/login"> Sign in →</Link>}
          </div>
        )}
        {loading ? (
          <p role="status">Opening your goals…</p>
        ) : tab === "Discover" ? (
          <Discover
            today={today || key()}
            start={userId ? start : () => setError("Log in to start a goal.")}
          />
        ) : (
          <>
            {tab === "My goals" && (
              <>
                <div className="j-head">
                  <h2>
                    In progress <small>{shown.length}</small>
                  </h2>
                  <button disabled={!userId} onClick={() => start()}>
                    <Plus size={17} />
                    Add goal
                  </button>
                </div>
                <details className="j-week">
                  <summary>
                    My week{" "}
                    <span>
                      {activeCheckedCount}/{activeGoals.length} checked in today
                    </span>
                  </summary>
                  <section className="mb-7 rounded-3xl border border-hf-border bg-hf-card p-5">
                    <div className="flex flex-wrap items-center justify-between gap-4">
                      <div>
                        <div className="flex items-baseline gap-2.5">
                          <span className="text-3xl font-bold tracking-tight tabular-nums text-hf-text">
                            {progress}%
                          </span>
                          <span className="text-xs font-medium text-hf-secondary">
                            {activeCheckedCount}/{activeGoals.length} active
                            checked in
                          </span>
                        </div>
                        <div className="mt-2 h-2 w-48 max-w-full overflow-hidden rounded-full bg-hf-surface">
                          <div
                            className="h-full rounded-full bg-hf-primary transition-all duration-300"
                            style={{ width: `${progress}%` }}
                          />
                        </div>
                      </div>

                      <div className="flex items-center gap-5 text-right">
                        <div>
                          <p className="text-[11px] font-medium text-hf-secondary">
                            Streak
                          </p>
                          <p className="text-lg font-bold tabular-nums text-hf-text">
                            {streak}d
                          </p>
                        </div>
                        <div className="h-7 w-px bg-hf-border" />
                        <div>
                          <p className="text-[11px] font-medium text-hf-secondary">
                            Today
                          </p>
                          <p className="text-lg font-bold tabular-nums text-hf-text">
                            {activeCheckedCount}/{activeGoals.length}
                          </p>
                        </div>
                      </div>
                    </div>

                    <div className="mt-4 border-t border-hf-border pt-4">
                      <div className="grid grid-cols-7 gap-2">
                        {weeklyActivity.map((day) => (
                          <div key={day.date} className="text-center">
                            <p className="mb-1.5 text-[11px] text-hf-secondary">
                              {day.label}
                            </p>
                            <div
                              className={`mx-auto flex h-7 w-7 items-center justify-center rounded-full text-xs transition ${
                                day.active
                                  ? "bg-hf-primary text-white"
                                  : "bg-hf-surface text-hf-secondary"
                              }`}
                            >
                              {day.active ? "✓" : "·"}
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  </section>
                </details>
                {!plan && userId && (
                  <p className="j-status">
                    Planner unavailable. You can still use goals and milestones.
                  </p>
                )}
                <PartnerList actions={partners} />
              </>
            )}
            {tab === "Competitions" && (
              <div className="j-feature">
                <span>Team up</span>
                <h2>Make a group commitment</h2>
                <p>
                  Choose your dates and goals, show proof, then vote on each
                  commitment.
                </p>
                <Link href="/challenges">
                  Open competitions <ArrowUpRight size={17} />
                </Link>
              </div>
            )}
            {tab === "Achievements" && (
              <div className="j-feature">
                <Trophy />
                <h2>
                  {shown.length}{" "}
                  {shown.length === 1 ? "achievement" : "achievements"}
                </h2>
                <p>
                  Revisit the milestones, lessons and rewards along the way.
                </p>
              </div>
            )}
            <section className="mt-4">
              {!shown.length ? (
                <div className="j-empty">
                  {tab === "My goals" ? <Target /> : <Trophy />}
                  <h3>
                    {tab === "My goals"
                      ? "What would you like to achieve?"
                      : tab === "Achievements"
                        ? "Your first finish belongs here"
                        : "No competition goals yet"}
                  </h3>
                  <p>
                    {tab === "My goals"
                      ? "Start from a template or write your own goal."
                      : tab === "Achievements"
                        ? "Use More → Finish goal when you reach your outcome."
                        : "Create a group or join a friend to get started."}
                  </p>
                  {tab !== "Competitions" && (
                    <button onClick={() => select("Discover")}>
                      <Compass size={18} />
                      Discover goals
                    </button>
                  )}
                </div>
              ) : (
                <div className="space-y-4">
                  {shown.map((goal) => {
                    const checkedIn = checkedGoalIds.has(goal.id);
                    const busy = busyGoal === goal.id;
                    const goalProofs = proofs.filter(
                      (proof) => proof.goal_id === goal.id,
                    );
                    const hasProof = goalProofs.length > 0;
                    const deadlineBadge = getDeadlineBadge(
                      goal.target_date,
                      today,
                    );

                    if (goal.goal_type === "personal") {
                      const goalMilestones = milestones.filter(
                        (m) => m.goal_id === goal.id,
                      );
                      return (
                        <Journey
                          key={tab + goal.id}
                          goal={goal}
                          steps={goalMilestones}
                          plan={plan}
                          busy={busy}
                          checked={checkedIn}
                          sessions={getWeeklyCheckinCount(goal.id)}
                          partners={partners}
                          save={savePlan}
                          update={(values) =>
                            updateGoalDetails(goal.id, values)
                          }
                          finish={() => toggleGoal(goal)}
                          check={() => checkIn(goal.id)}
                          open={() => setSelectedGoalId(goal.id)}
                          remove={() => deleteGoal(goal.id)}
                        />
                      );
                    }

                    return (
                      <article
                        key={goal.id}
                        className="rounded-3xl border border-hf-border bg-hf-card p-5"
                      >
                        <div className="flex items-start gap-3">
                          <button
                            type="button"
                            onClick={() => toggleGoal(goal)}
                            disabled={busy}
                            aria-label="Toggle goal completion"
                            className={`mt-1 flex h-7 w-7 shrink-0 items-center justify-center rounded-full border-2 ${
                              goal.is_completed
                                ? "border-hf-primary bg-hf-primary text-white"
                                : "border-hf-border"
                            }`}
                          >
                            {goal.is_completed ? "✓" : ""}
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
                              <span className="rounded-full bg-hf-surface px-3 py-1 text-xs font-semibold text-hf-primary">
                                {goal.category || "Personal"}
                              </span>

                              <span className="rounded-full bg-hf-surface px-3 py-1 text-xs font-semibold text-hf-deep">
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

                            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-hf-border pt-3 text-xs">
                              <span className="font-medium text-hf-secondary">
                                {hasProof
                                  ? "✓ Proof uploaded — shared to feed"
                                  : "Upload photo or video to complete and post"}
                              </span>

                              <label className="inline-flex cursor-pointer rounded-full bg-hf-primary px-4 py-1.5 font-semibold text-white hover:bg-hf-primary-hover">
                                {busy ? "Uploading..." : "Upload proof"}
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
                            </div>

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
                                        className="inline-flex items-center gap-2 rounded-xl border border-hf-border bg-hf-surface px-3 py-2 text-xs font-semibold text-hf-primary hover:bg-hf-surface-hover"
                                      >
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
                      </article>
                    );
                  })}
                </div>
              )}
            </section>

            {tab === "My goals" && shown.length > 0 && (
              <button className="j-discover" onClick={() => select("Discover")}>
                <Compass size={18} /> Explore templates and this month’s
                challenge
              </button>
            )}
          </>
        )}
        <footer className="mt-10 pb-5 text-center text-xs text-hf-secondary">
          Made for progress, not perfection.{" "}
          <a href="/privacy" className="underline hover:text-hf-text">
            Privacy Policy
          </a>
        </footer>
      </div>

      {showForm && (
        <GoalWizard
          seed={seed}
          plannerReady={!!plan}
          failure={error}
          today={today}
          saving={saving}
          onCancel={() => setShowForm(false)}
          onSubmit={handleWizardSubmit}
        />
      )}

      {selectedGoal && (
        <PersonalGoalModal
          goal={selectedGoal}
          milestones={milestones.filter((m) => m.goal_id === selectedGoal.id)}
          notes={notes.filter((n) => n.goal_id === selectedGoal.id)}
          weeklyCheckinCount={getWeeklyCheckinCount(selectedGoal.id)}
          onClose={() => setSelectedGoalId(null)}
          onUpdateGoal={async (id, changes) => {
            await updateGoalDetails(id, changes);
          }}
          onAddMilestone={addMilestone}
          onUpdateMilestone={updateMilestone}
          onDeleteMilestone={deleteMilestone}
          onAddNote={addNote}
        />
      )}
    </main>
  );
}
