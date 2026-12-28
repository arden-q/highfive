"use client";

import { useState } from "react";
import {
  Goal,
  GoalMilestone,
  GoalNote,
  MEASUREMENT_OPTIONS,
  MilestoneStatus,
  getMeasurementUnit,
} from "@/types/goals";

type Props = {
  goal: Goal;
  milestones: GoalMilestone[];
  notes: GoalNote[];
  weeklyCheckinCount: number;
  onClose: () => void;
  onUpdateGoal: (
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
  ) => Promise<void>;
  onAddMilestone: (goalId: string, title: string) => Promise<void>;
  onUpdateMilestone: (
    milestoneId: string,
    updates: { title?: string; status?: MilestoneStatus }
  ) => Promise<void>;
  onDeleteMilestone: (milestoneId: string) => Promise<void>;
  onAddNote: (
    goalId: string,
    content: string,
    milestoneId?: string | null
  ) => Promise<void>;
};

const NEXT_STATUS: Record<MilestoneStatus, MilestoneStatus> = {
  not_started: "in_progress",
  in_progress: "completed",
  completed: "not_started",
};

const STATUS_LABEL: Record<MilestoneStatus, string> = {
  not_started: "Not started",
  in_progress: "In progress",
  completed: "Completed",
};

export default function PersonalGoalModal({
  goal,
  milestones,
  notes,
  weeklyCheckinCount,
  onClose,
  onUpdateGoal,
  onAddMilestone,
  onUpdateMilestone,
  onDeleteMilestone,
  onAddNote,
}: Props) {
  const [newMilestoneTitle, setNewMilestoneTitle] = useState("");
  const [editingMilestoneId, setEditingMilestoneId] = useState<string | null>(
    null
  );
  const [editingMilestoneTitle, setEditingMilestoneTitle] = useState("");

  const [newNote, setNewNote] = useState("");
  const [noteMilestoneId, setNoteMilestoneId] = useState<string>("");

  const [whyText, setWhyText] = useState(goal.why_it_matters || "");
  const [nextActionText, setNextActionText] = useState(goal.next_action || "");
  const [targetDate, setTargetDate] = useState(goal.target_date || "");
  const [weeklyCommitment, setWeeklyCommitment] = useState(
    goal.weekly_commitment ? String(goal.weekly_commitment) : ""
  );
  const [measurementType, setMeasurementType] = useState(
    goal.measurement_type || "milestones"
  );

  const [savingMeta, setSavingMeta] = useState(false);
  const [celebration, setCelebration] = useState("");

  const completedCount = milestones.filter(
    (m) => m.status === "completed"
  ).length;
  const totalCount = milestones.length;
  const unitLabel = getMeasurementUnit(goal.measurement_type);

  const completedMilestones = milestones.filter(
    (m) => m.status === "completed"
  );
  const upcomingMilestones = milestones.filter(
    (m) => m.status !== "completed"
  );

  async function handleCycleStatus(milestone: GoalMilestone) {
    const next = NEXT_STATUS[milestone.status];
    await onUpdateMilestone(milestone.id, { status: next });

    if (next === "completed") {
      setCelebration(`Milestone reached: "${milestone.title}"`);
      setTimeout(() => setCelebration(""), 3200);
    }
  }

  async function handleAddMilestone() {
    const trimmed = newMilestoneTitle.trim();
    if (!trimmed) return;
    await onAddMilestone(goal.id, trimmed);
    setNewMilestoneTitle("");
  }

  async function handleSaveMilestoneEdit(milestoneId: string) {
    const trimmed = editingMilestoneTitle.trim();
    if (!trimmed) return;
    await onUpdateMilestone(milestoneId, { title: trimmed });
    setEditingMilestoneId(null);
    setEditingMilestoneTitle("");
  }

  async function handleAddNote() {
    const trimmed = newNote.trim();
    if (!trimmed) return;
    await onAddNote(goal.id, trimmed, noteMilestoneId || null);
    setNewNote("");
    setNoteMilestoneId("");
  }

  async function handleSaveDetails() {
    setSavingMeta(true);
    const parsedCommitment = weeklyCommitment
      ? Math.min(7, Math.max(1, Number.parseInt(weeklyCommitment, 10)))
      : null;

    await onUpdateGoal(goal.id, {
      why_it_matters: whyText.trim() || null,
      next_action: nextActionText.trim() || null,
      target_date: targetDate || null,
      weekly_commitment:
        parsedCommitment && !Number.isNaN(parsedCommitment)
          ? parsedCommitment
          : null,
      measurement_type: measurementType,
    });
    setSavingMeta(false);
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#2a2d27]/45 p-4 backdrop-blur-[2px]"
      onClick={onClose}
    >
      <div
        className="hf-animate-modal max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-3xl bg-hf-card p-6 shadow-xl sm:p-8"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-4 border-b border-[#f0eee6] pb-4">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-full bg-hf-surface px-3 py-1 text-xs font-semibold text-hf-primary">
                {goal.category || "Personal"}
              </span>
              {goal.weekly_commitment && (
                <span className="rounded-full bg-[#f5f4ec] px-3 py-1 text-xs font-semibold text-[#65695f]">
                  {weeklyCheckinCount}/{goal.weekly_commitment} sessions this
                  week
                </span>
              )}
            </div>
            <h2 className="mt-2 text-2xl font-bold tracking-tight text-hf-text">
              {goal.title}
            </h2>
            {totalCount > 0 && (
              <p className="mt-1 text-sm text-hf-secondary">
                {completedCount}/{totalCount} {unitLabel}
              </p>
            )}
          </div>

          <button
            onClick={onClose}
            aria-label="Close goal view"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#f2f0e9] text-lg text-[#65695f] transition hover:bg-[#e8e5dc]"
          >
            ×
          </button>
        </div>

        {/* Subtle milestone celebration banner */}
        {celebration && (
          <div className="hf-animate-milestone mt-4 rounded-2xl bg-[#eaf4eb] px-4 py-3 text-sm font-semibold text-[#43835e]">
            {celebration}
          </div>
        )}

        {/* Why it matters & Next action */}
        <section className="mt-5 grid gap-4 sm:grid-cols-2">
          <div className="rounded-2xl bg-hf-bg p-4">
            <label className="text-[11px] font-bold uppercase tracking-wider text-hf-secondary">
              Why it matters
            </label>
            <textarea
              value={whyText}
              onChange={(e) => setWhyText(e.target.value)}
              placeholder="Your personal reason for pursuing this..."
              rows={2}
              className="mt-1.5 w-full resize-none rounded-xl border border-hf-border bg-white px-3 py-2 text-sm text-hf-text outline-none focus:border-hf-primary"
            />
          </div>

          <div className="rounded-2xl bg-hf-bg p-4">
            <label className="text-[11px] font-bold uppercase tracking-wider text-hf-secondary">
              Next action
            </label>
            <textarea
              value={nextActionText}
              onChange={(e) => setNextActionText(e.target.value)}
              placeholder="What is the very next step you'll take?"
              rows={2}
              className="mt-1.5 w-full resize-none rounded-xl border border-hf-border bg-white px-3 py-2 text-sm text-hf-text outline-none focus:border-hf-primary"
            />
          </div>
        </section>

        {/* Editable target date, measurement, weekly commitment */}
        <section className="mt-4 flex flex-wrap items-end gap-3 rounded-2xl bg-[#f5f4ec] p-4">
          <div className="min-w-[140px] flex-1">
            <label className="mb-1 block text-xs font-semibold text-[#65695f]">
              Measurement
            </label>
            <select
              value={measurementType}
              onChange={(e) =>
                setMeasurementType(e.target.value as Goal["measurement_type"])
              }
              className="w-full rounded-xl border border-[#e5e2d9] bg-white px-3 py-2 text-xs outline-none focus:border-hf-primary"
            >
              {MEASUREMENT_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          <div className="min-w-[130px] flex-1">
            <label className="mb-1 block text-xs font-semibold text-[#65695f]">
              Target date
            </label>
            <input
              type="date"
              value={targetDate}
              onChange={(e) => setTargetDate(e.target.value)}
              className="w-full rounded-xl border border-[#e5e2d9] bg-white px-3 py-2 text-xs outline-none focus:border-hf-primary"
            />
          </div>

          <div className="w-28">
            <label className="mb-1 block text-xs font-semibold text-[#65695f]">
              Weekly goal
            </label>
            <input
              type="number"
              min={1}
              max={7}
              value={weeklyCommitment}
              onChange={(e) => setWeeklyCommitment(e.target.value)}
              placeholder="e.g. 4"
              className="w-full rounded-xl border border-[#e5e2d9] bg-white px-3 py-2 text-xs outline-none focus:border-hf-primary"
            />
          </div>

          <button
            onClick={handleSaveDetails}
            disabled={savingMeta}
            className="rounded-xl bg-hf-primary px-4 py-2 text-xs font-semibold text-white transition hover:bg-hf-primary-hover disabled:opacity-60"
          >
            {savingMeta ? "Saving..." : "Save details"}
          </button>
        </section>

        {/* Milestones */}
        <section className="mt-7">
          <div className="flex items-center justify-between">
            <h3 className="text-base font-bold text-hf-text">Milestones</h3>
            <span className="text-xs text-hf-secondary">
              Tap status to update progress
            </span>
          </div>

          {totalCount > 0 && (
            <div className="mt-3 flex flex-wrap gap-2">
              {milestones.map((m) => (
                <div
                  key={m.id}
                  title={`${m.title} — ${STATUS_LABEL[m.status]}`}
                  className={`h-2.5 flex-1 min-w-[20px] rounded-full transition-all duration-500 ease-out ${
                    m.status === "completed"
                      ? "hf-animate-milestone bg-hf-primary"
                      : m.status === "in_progress"
                        ? "bg-[#e9d294]"
                        : "bg-[#ebe8e0]"
                  }`}
                />
              ))}
            </div>
          )}

          {/* Upcoming milestones */}
          <div className="mt-4 space-y-2">
            {upcomingMilestones.map((m) => (
              <div
                key={m.id}
                className="flex items-center gap-3 rounded-2xl border border-hf-border bg-white p-3 transition hover:border-[#d9dfd6]"
              >
                <button
                  onClick={() => handleCycleStatus(m)}
                  className={`shrink-0 rounded-full px-3 py-1 text-[11px] font-semibold transition active:scale-[0.97] ${
                    m.status === "in_progress"
                      ? "bg-hf-surface text-[#92794e]"
                      : "bg-hf-surface text-[#777c70] hover:bg-hf-surface"
                  }`}
                >
                  {STATUS_LABEL[m.status]}
                </button>

                {editingMilestoneId === m.id ? (
                  <div className="flex flex-1 gap-2">
                    <input
                      value={editingMilestoneTitle}
                      onChange={(e) => setEditingMilestoneTitle(e.target.value)}
                      className="flex-1 rounded-lg border border-[#e5e2d9] px-2 py-1 text-sm outline-none focus:border-hf-primary"
                    />
                    <button
                      onClick={() => handleSaveMilestoneEdit(m.id)}
                      className="text-xs font-semibold text-hf-secondary"
                    >
                      Save
                    </button>
                  </div>
                ) : (
                  <span className="flex-1 text-sm text-hf-text">
                    {m.title}
                  </span>
                )}

                {editingMilestoneId !== m.id && (
                  <button
                    onClick={() => {
                      setEditingMilestoneId(m.id);
                      setEditingMilestoneTitle(m.title);
                    }}
                    className="text-xs text-hf-secondary hover:text-hf-text"
                  >
                    Edit
                  </button>
                )}

                <button
                  onClick={() => onDeleteMilestone(m.id)}
                  className="text-xs text-[#b0a8a0] hover:text-red-500"
                >
                  ×
                </button>
              </div>
            ))}

            {/* Completed milestones */}
            {completedMilestones.length > 0 && (
              <div className="pt-2">
                <p className="mb-2 text-[11px] font-bold uppercase tracking-wider text-[#91ad96]">
                  Completed ({completedMilestones.length})
                </p>
                <div className="space-y-1.5">
                  {completedMilestones.map((m) => (
                    <div
                      key={m.id}
                      className="hf-animate-milestone flex items-center gap-3 rounded-2xl bg-[#f5f8f5] px-3 py-2.5"
                    >
                      <button
                        onClick={() => handleCycleStatus(m)}
                        className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-hf-primary text-xs text-white transition active:scale-[0.95]"
                        title="Mark incomplete"
                      >
                        ✓
                      </button>
                      <span className="flex-1 text-sm text-hf-secondary line-through">
                        {m.title}
                      </span>
                      {m.completed_at && (
                        <span className="text-[11px] text-hf-secondary">
                          {new Date(m.completed_at).toLocaleDateString(
                            "en-US",
                            {
                              month: "short",
                              day: "numeric",
                            }
                          )}
                        </span>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Add milestone input */}
          <div className="mt-3 flex gap-2">
            <input
              value={newMilestoneTitle}
              onChange={(e) => setNewMilestoneTitle(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  handleAddMilestone();
                }
              }}
              placeholder="Add a new milestone..."
              className="flex-1 rounded-xl border border-hf-border bg-hf-bg px-3.5 py-2.5 text-sm outline-none focus:border-hf-primary"
            />
            <button
              onClick={handleAddMilestone}
              disabled={!newMilestoneTitle.trim()}
              className="rounded-xl bg-hf-surface px-4 py-2.5 text-sm font-semibold text-[#557059] transition hover:bg-[#dce6db] disabled:opacity-50"
            >
              + Add
            </button>
          </div>
        </section>

        {/* Progress history & reflections */}
        <section className="mt-7 border-t border-[#f0eee6] pt-6">
          <h3 className="text-base font-bold text-hf-text">
            Progress notes & reflections
          </h3>

          <div className="mt-3 space-y-2">
            <textarea
              value={newNote}
              onChange={(e) => setNewNote(e.target.value)}
              placeholder="Write a quick reflection or note on your progress..."
              rows={2}
              className="w-full resize-none rounded-xl border border-hf-border bg-hf-bg px-3.5 py-2.5 text-sm outline-none focus:border-hf-primary"
            />
            <div className="flex flex-wrap items-center justify-between gap-2">
              <select
                value={noteMilestoneId}
                onChange={(e) => setNoteMilestoneId(e.target.value)}
                className="rounded-xl border border-hf-border bg-white px-3 py-1.5 text-xs text-[#65695f] outline-none"
              >
                <option value="">General note</option>
                {milestones.map((m) => (
                  <option key={m.id} value={m.id}>
                    Re: {m.title}
                  </option>
                ))}
              </select>
              <button
                onClick={handleAddNote}
                disabled={!newNote.trim()}
                className="rounded-full bg-hf-surface px-4 py-1.5 text-xs font-semibold text-hf-primary transition hover:bg-hf-surface-hover disabled:opacity-50"
              >
                Add note
              </button>
            </div>
          </div>

          {notes.length === 0 ? (
            <p className="mt-4 text-xs text-hf-secondary">
              No progress notes yet.
            </p>
          ) : (
            <div className="mt-4 space-y-2.5">
              {notes.map((note) => {
                const linkedMilestone = milestones.find(
                  (m) => m.id === note.milestone_id
                );
                return (
                  <div
                    key={note.id}
                    className="hf-animate-card rounded-2xl bg-hf-bg p-3.5 text-sm"
                  >
                    <div className="flex items-center justify-between text-[11px] text-hf-secondary">
                      <span>
                        {new Date(note.created_at).toLocaleDateString("en-US", {
                          month: "short",
                          day: "numeric",
                          year: "numeric",
                        })}
                      </span>
                      {linkedMilestone && (
                        <span className="font-semibold text-hf-primary">
                          {linkedMilestone.title}
                        </span>
                      )}
                    </div>
                    <p className="mt-1.5 whitespace-pre-wrap text-hf-text">
                      {note.content}
                    </p>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
