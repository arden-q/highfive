"use client";

import { useState } from "react";
import {
  Goal,
  GoalMilestone,
  GoalNote,
  MEASUREMENT_OPTIONS,
  MeasurementType,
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

const STATUS_CYCLE: Record<MilestoneStatus, MilestoneStatus> = {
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
  const [addingMilestone, setAddingMilestone] = useState(false);

  const [whyItMatters, setWhyItMatters] = useState(goal.why_it_matters || "");
  const [nextAction, setNextAction] = useState(goal.next_action || "");
  const [weeklyCommitment, setWeeklyCommitment] = useState(
    goal.weekly_commitment ? String(goal.weekly_commitment) : ""
  );
  const [targetDate, setTargetDate] = useState(goal.target_date || "");
  const [measurementType, setMeasurementType] = useState<MeasurementType>(
    goal.measurement_type ?? "milestones"
  );
  const [savingDetails, setSavingDetails] = useState(false);

  const [noteContent, setNoteContent] = useState("");
  const [selectedMilestoneId, setSelectedMilestoneId] = useState<string>("");
  const [savingNote, setSavingNote] = useState(false);

  const completedCount = milestones.filter(
    (m) => m.status === "completed"
  ).length;
  const unitLabel = getMeasurementUnit(measurementType);

  async function handleAddMilestone() {
    const trimmed = newMilestoneTitle.trim();
    if (!trimmed) return;
    setAddingMilestone(true);
    await onAddMilestone(goal.id, trimmed);
    setNewMilestoneTitle("");
    setAddingMilestone(false);
  }

  async function handleSaveDetails() {
    setSavingDetails(true);
    const parsedCommitment = weeklyCommitment
      ? Math.min(7, Math.max(1, Number.parseInt(weeklyCommitment, 10)))
      : null;

    await onUpdateGoal(goal.id, {
      why_it_matters: whyItMatters.trim() || null,
      next_action: nextAction.trim() || null,
      weekly_commitment:
        parsedCommitment && !Number.isNaN(parsedCommitment)
          ? parsedCommitment
          : null,
      target_date: targetDate || null,
      measurement_type: measurementType,
    });
    setSavingDetails(false);
  }

  async function handleAddNote() {
    const trimmed = noteContent.trim();
    if (!trimmed) return;
    setSavingNote(true);
    await onAddNote(goal.id, trimmed, selectedMilestoneId || null);
    setNoteContent("");
    setSelectedMilestoneId("");
    setSavingNote(false);
  }

  return (
    <div
      className="fixed inset-0 z-[80] flex items-end justify-center bg-[#060b14]/70 p-0 backdrop-blur-xs sm:items-center sm:p-4"
      onClick={onClose}
    >
      <div
        className="hf-animate-modal flex max-h-[92vh] w-full flex-col overflow-hidden rounded-t-3xl border border-hf-border bg-hf-card text-hf-text shadow-xl sm:max-w-xl sm:rounded-3xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-4 border-b border-hf-border px-6 py-5">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-full bg-hf-surface px-2.5 py-0.5 text-[11px] font-semibold text-hf-primary">
                {goal.category || "Personal"}
              </span>
              {goal.weekly_commitment && (
                <span className="rounded-full bg-hf-surface px-2.5 py-0.5 text-[11px] font-medium text-hf-secondary">
                  {weeklyCheckinCount}/{goal.weekly_commitment} sessions this week
                </span>
              )}
            </div>
            <h2 className="mt-2 text-xl font-bold tracking-tight">
              {goal.title}
            </h2>
            <p className="mt-0.5 text-xs text-hf-secondary">
              {completedCount}/{milestones.length} {unitLabel}
            </p>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close goal modal"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-hf-surface text-lg text-hf-secondary transition hover:bg-hf-surface-hover hover:text-hf-text"
          >
            ×
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 space-y-6 overflow-y-auto px-6 py-5">
          {/* Milestone Bar */}
          {milestones.length > 0 && (
            <div className="flex gap-1.5">
              {milestones.map((m) => (
                <div
                  key={m.id}
                  title={`${m.title} (${STATUS_LABEL[m.status]})`}
                  className={`h-2 flex-1 rounded-full transition-all duration-300 ${
                    m.status === "completed"
                      ? "bg-hf-primary"
                      : m.status === "in_progress"
                        ? "bg-hf-deep"
                        : "bg-hf-surface"
                  }`}
                />
              ))}
            </div>
          )}

          {/* Milestones */}
          <section>
            <h3 className="text-sm font-bold text-hf-text">Milestones</h3>
            <p className="mt-0.5 text-xs text-hf-secondary">
              Tap a milestone status to cycle between Not started, In progress,
              and Completed.
            </p>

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
                placeholder={
                  MEASUREMENT_OPTIONS.find((m) => m.value === measurementType)
                    ?.placeholder || "Add a milestone..."
                }
                className="flex-1 rounded-xl border border-hf-border bg-hf-bg px-3.5 py-2.5 text-sm text-hf-text outline-none focus:border-hf-primary"
              />
              <button
                type="button"
                onClick={handleAddMilestone}
                disabled={addingMilestone || !newMilestoneTitle.trim()}
                className="rounded-xl bg-hf-primary px-4 py-2.5 text-xs font-semibold text-white transition hover:bg-hf-primary-hover disabled:opacity-50"
              >
                {addingMilestone ? "Adding..." : "+ Add"}
              </button>
            </div>

            {milestones.length > 0 ? (
              <ul className="mt-3 space-y-2">
                {milestones.map((m) => (
                  <li
                    key={m.id}
                    className="hf-animate-milestone flex items-center justify-between gap-2 rounded-2xl border border-hf-border bg-hf-surface px-4 py-3 text-sm"
                  >
                    <button
                      type="button"
                      onClick={() =>
                        onUpdateMilestone(m.id, {
                          status: STATUS_CYCLE[m.status],
                        })
                      }
                      className="flex min-w-0 flex-1 items-center gap-3 text-left"
                    >
                      <span
                        className={`shrink-0 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                          m.status === "completed"
                            ? "bg-hf-primary text-white"
                            : m.status === "in_progress"
                              ? "bg-hf-card text-hf-deep"
                              : "bg-hf-bg text-hf-secondary"
                        }`}
                      >
                        {STATUS_LABEL[m.status]}
                      </span>
                      <span
                        className={`truncate font-medium ${
                          m.status === "completed"
                            ? "text-hf-secondary line-through"
                            : "text-hf-text"
                        }`}
                      >
                        {m.title}
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() => onDeleteMilestone(m.id)}
                      aria-label={`Delete ${m.title}`}
                      className="rounded-lg px-2 py-1 text-xs text-hf-secondary hover:bg-[var(--hf-danger-bg)] hover:text-[var(--hf-danger)]"
                    >
                      ×
                    </button>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-3 rounded-2xl border border-dashed border-hf-border p-4 text-center text-xs text-hf-secondary">
                No milestones yet. Add your first step above.
              </p>
            )}
          </section>

          {/* Goal Direction & Commitment */}
          <section className="space-y-3 rounded-2xl border border-hf-border bg-hf-bg p-4">
            <h3 className="text-sm font-bold text-hf-text">
              Direction & commitment
            </h3>

            <div>
              <label className="mb-1 block text-xs font-semibold text-hf-secondary">
                Immediate next action
              </label>
              <input
                value={nextAction}
                onChange={(e) => setNextAction(e.target.value)}
                placeholder="What is the very next thing to do?"
                className="w-full rounded-xl border border-hf-border bg-hf-card px-3.5 py-2.5 text-sm text-hf-text outline-none focus:border-hf-primary"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-hf-secondary">
                Why it matters
              </label>
              <textarea
                value={whyItMatters}
                onChange={(e) => setWhyItMatters(e.target.value)}
                placeholder="Why is this meaningful to you?"
                rows={2}
                className="w-full resize-none rounded-xl border border-hf-border bg-hf-card px-3.5 py-2.5 text-sm text-hf-text outline-none focus:border-hf-primary"
              />
            </div>

            <div className="grid gap-3 sm:grid-cols-3">
              <div>
                <label className="mb-1 block text-xs font-semibold text-hf-secondary">
                  Measurement
                </label>
                <select
                  value={measurementType}
                  onChange={(e) =>
                    setMeasurementType(e.target.value as MeasurementType)
                  }
                  className="w-full rounded-xl border border-hf-border bg-hf-card px-3 py-2 text-xs text-hf-text outline-none focus:border-hf-primary"
                >
                  {MEASUREMENT_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-hf-secondary">
                  Sessions / week
                </label>
                <input
                  type="number"
                  min={1}
                  max={7}
                  value={weeklyCommitment}
                  onChange={(e) => setWeeklyCommitment(e.target.value)}
                  placeholder="1–7"
                  className="w-full rounded-xl border border-hf-border bg-hf-card px-3 py-2 text-xs text-hf-text outline-none focus:border-hf-primary"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-hf-secondary">
                  Target date
                </label>
                <input
                  type="date"
                  value={targetDate}
                  onChange={(e) => setTargetDate(e.target.value)}
                  className="w-full rounded-xl border border-hf-border bg-hf-card px-3 py-2 text-xs text-hf-text outline-none focus:border-hf-primary"
                />
              </div>
            </div>

            <button
              type="button"
              onClick={handleSaveDetails}
              disabled={savingDetails}
              className="rounded-xl bg-hf-surface px-4 py-2 text-xs font-semibold text-hf-deep transition hover:bg-hf-surface-hover disabled:opacity-50"
            >
              {savingDetails ? "Saving..." : "Save details"}
            </button>
          </section>

          {/* Progress Notes */}
          <section className="space-y-3">
            <h3 className="text-sm font-bold text-hf-text">Progress notes</h3>

            <textarea
              value={noteContent}
              onChange={(e) => setNoteContent(e.target.value)}
              placeholder="Log a quick note on what you learned or finished..."
              rows={2}
              className="w-full resize-none rounded-xl border border-hf-border bg-hf-bg px-3.5 py-2.5 text-sm text-hf-text outline-none focus:border-hf-primary"
            />

            <div className="flex flex-wrap items-center justify-between gap-2">
              {milestones.length > 0 ? (
                <select
                  value={selectedMilestoneId}
                  onChange={(e) => setSelectedMilestoneId(e.target.value)}
                  className="rounded-xl border border-hf-border bg-hf-bg px-3 py-2 text-xs text-hf-secondary outline-none focus:border-hf-primary"
                >
                  <option value="">General goal note</option>
                  {milestones.map((m) => (
                    <option key={m.id} value={m.id}>
                      Milestone: {m.title}
                    </option>
                  ))}
                </select>
              ) : (
                <span />
              )}

              <button
                type="button"
                onClick={handleAddNote}
                disabled={savingNote || !noteContent.trim()}
                className="rounded-xl bg-hf-primary px-4 py-2 text-xs font-semibold text-white transition hover:bg-hf-primary-hover disabled:opacity-50"
              >
                {savingNote ? "Saving note..." : "Add note"}
              </button>
            </div>

            {notes.length > 0 && (
              <div className="space-y-2 pt-1">
                {notes.map((note) => {
                  const linked = milestones.find(
                    (m) => m.id === note.milestone_id
                  );
                  return (
                    <div
                      key={note.id}
                      className="rounded-2xl border border-hf-border bg-hf-surface/70 px-4 py-3 text-xs"
                    >
                      <div className="flex items-center justify-between gap-2 text-hf-secondary">
                        <span>
                          {linked ? `Milestone: ${linked.title}` : "Goal note"}
                        </span>
                        <span>
                          {new Date(note.created_at).toLocaleDateString(
                            "en-US",
                            {
                              month: "short",
                              day: "numeric",
                            }
                          )}
                        </span>
                      </div>
                      <p className="mt-1.5 whitespace-pre-wrap text-sm text-hf-text">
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
    </div>
  );
}
