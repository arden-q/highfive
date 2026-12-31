"use client";

import { PlanDraft } from "./journey/PlanDraft";
import {
  schedule,
  starter,
  type Template,
  type Action,
  type Keepsake,
} from "./journey/plans";
import { key, shift } from "./daily/model";
import { useState } from "react";
import { MEASUREMENT_OPTIONS, MeasurementType } from "@/types/goals";

const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const CATEGORIES = [
  "Personal",
  "School",
  "Health",
  "Fitness",
  "Career",
  "Hobbies",
  "Other",
];

export type WizardGoalPayload = {
  title: string;
  goalType: "personal" | "competition";
  category: string;
  whyItMatters: string;
  measurementType: MeasurementType;
  milestones: string[];
  weeklyCommitment: number | null;
  minutesPerSession: number | null;
  preferredDays: string[];
  targetDate: string | null;
  actions: Action[];
  keepsake: Keepsake;
};

type Props = {
  seed?: Template & { end?: string };
  failure?: string;
  plannerReady: boolean;
  today: string | null;
  saving: boolean;
  onCancel: () => void;
  onSubmit: (payload: WizardGoalPayload) => Promise<void>;
};

const STEP_LABELS = [
  "Choose your goal",
  "Your reason",
  "Define success",
  "Set your commitment",
  "Review",
];

export default function GoalWizard({
  today,
  seed,
  failure,
  plannerReady,
  saving,
  onCancel,
  onSubmit,
}: Props) {
  const [step, setStep] = useState(0);
  const [title, setTitle] = useState(seed?.title || "");
  const [goalType, setGoalType] = useState<"personal" | "competition">(
    "personal",
  );
  const [category, setCategory] = useState(seed?.category || "Personal");
  const [whyItMatters, setWhyItMatters] = useState("");
  const [measurementType, setMeasurementType] = useState<MeasurementType>(
    seed?.kind || "milestones",
  );
  const [milestones, setMilestones] = useState<string[]>(
    seed?.milestones || [],
  );
  const [milestoneInput, setMilestoneInput] = useState("");
  const [weeklyCommitment, setWeeklyCommitment] = useState<string>(
    String(seed?.weekly || 3),
  );
  const [minutesPerSession, setMinutesPerSession] = useState<string>("25");
  const [preferredDays, setPreferredDays] = useState<string[]>([]);
  const [targetDate, setTargetDate] = useState(
    seed?.end || (seed ? shift(today || key(), seed.weeks * 7) : ""),
  );
  const [keepsake, remember] = useState<Keepsake>({});
  const [suggested, propose] = useState(seed?.actions || []);
  const [actions, plan] = useState<Action[]>([]);
  const [include, choose] = useState(false);
  const personal = goalType === "personal";

  function addMilestone() {
    const trimmed = milestoneInput.trim();
    if (!trimmed) return;
    setMilestones((prev) => [...prev, trimmed]);
    setMilestoneInput("");
  }

  function toggleDay(day: string) {
    plan([]);
    setPreferredDays((prev) =>
      prev.includes(day) ? prev.filter((d) => d !== day) : [...prev, day],
    );
  }

  function next() {
    if (step === 3 && personal && !actions.length) {
      const picks = suggested.length
        ? suggested
        : milestones.length
          ? milestones
          : starter(title).actions;
      plan(
        schedule(
          picks,
          preferredDays,
          Number(weeklyCommitment),
          today || key(),
        ).filter((x) => !targetDate || x.day <= targetDate),
      );
    }
    if (step < 4) setStep(step + 1);
  }

  function back() {
    if (step > 0) setStep(step - 1);
  }

  async function handleFinish() {
    const parsedSessions = weeklyCommitment
      ? Math.min(7, Math.max(1, Number.parseInt(weeklyCommitment, 10)))
      : null;
    const parsedMinutes = minutesPerSession
      ? Math.min(300, Math.max(1, Number.parseInt(minutesPerSession, 10)))
      : null;

    await onSubmit({
      title: title.trim(),
      actions:
        personal && include && plannerReady
          ? actions.filter((x) => x.title.trim() && x.day)
          : [],
      keepsake: personal && plannerReady ? keepsake : {},
      goalType,
      category,
      whyItMatters: whyItMatters.trim(),
      measurementType,
      milestones,
      weeklyCommitment:
        parsedSessions && !Number.isNaN(parsedSessions) ? parsedSessions : null,
      minutesPerSession:
        parsedMinutes && !Number.isNaN(parsedMinutes) ? parsedMinutes : null,
      preferredDays,
      targetDate: targetDate || null,
    });
  }

  const canContinue = step === 0 ? title.trim().length > 0 : true;
  const progressPercent = ((step + 1) / STEP_LABELS.length) * 100;

  return (
    <div className="fixed inset-0 z-[80] flex h-dvh w-full max-w-[100vw] flex-col overflow-hidden bg-hf-bg text-hf-text sm:items-center sm:justify-center sm:bg-black/50 sm:p-4 sm:backdrop-blur-xs">
      <div className="flex min-h-0 w-full flex-1 flex-col overflow-hidden bg-hf-bg sm:h-auto sm:max-h-[90vh] sm:max-w-lg sm:flex-initial sm:rounded-3xl sm:border sm:border-hf-border sm:bg-hf-card sm:shadow-xl">
        {/* Top bar + Progress indicator */}
        <div className="shrink-0 px-5 pt-[calc(1rem+env(safe-area-inset-top))] pb-3 sm:px-7 sm:pt-6">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-hf-primary">
              Step {step + 1} of {STEP_LABELS.length}
            </span>
            <button
              type="button"
              onClick={onCancel}
              className="rounded-full bg-hf-surface px-3.5 py-1 text-xs font-semibold text-hf-secondary hover:bg-hf-surface-hover hover:text-hf-text"
            >
              Cancel
            </button>
          </div>

          <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-hf-surface">
            <div
              className="h-full rounded-full bg-hf-primary transition-all duration-300 ease-out"
              style={{ width: `${progressPercent}%` }}
            />
          </div>
        </div>

        {/* Step Content */}
        <div className="min-h-0 flex-1 overflow-y-auto overflow-x-hidden overscroll-contain px-5 py-6 sm:px-7">
          {step === 0 && (
            <div className="space-y-5">
              <div>
                <h2 className="text-2xl font-bold tracking-tight text-hf-text">
                  What do you want to achieve?
                </h2>
                <p className="mt-1 text-sm text-hf-secondary">
                  Make it specific so you can actually finish it.
                </p>
              </div>

              <input
                value={title}
                onChange={(e) => {
                  setTitle(e.target.value);
                  plan([]);
                  propose([]);
                  choose(false);
                }}
                placeholder="e.g., Learn 5 guitar songs, Read 3 books"
                autoFocus
                className="w-full min-w-0 max-w-full rounded-2xl border border-hf-border bg-hf-surface px-4 py-4 text-base text-hf-text placeholder:text-hf-secondary outline-none focus:border-hf-primary"
              />

              <div className="grid grid-cols-2 gap-2 rounded-2xl border border-hf-border bg-hf-surface p-1">
                <button
                  type="button"
                  onClick={() => setGoalType("personal")}
                  className={`rounded-xl py-2.5 text-xs font-bold transition ${
                    goalType === "personal"
                      ? "bg-hf-primary text-white shadow-xs"
                      : "text-hf-secondary hover:text-hf-text"
                  }`}
                >
                  Personal goal
                </button>
                <button
                  type="button"
                  onClick={() => setGoalType("competition")}
                  className={`rounded-xl py-2.5 text-xs font-bold transition ${
                    goalType === "competition"
                      ? "bg-hf-primary text-white shadow-xs"
                      : "text-hf-secondary hover:text-hf-text"
                  }`}
                >
                  Competition (proof)
                </button>
              </div>

              <div>
                <p className="mb-2 text-xs font-semibold text-hf-secondary">
                  Category
                </p>
                <div className="flex flex-wrap gap-2">
                  {CATEGORIES.map((cat) => (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setCategory(cat)}
                      className={`rounded-full px-3.5 py-2 text-xs font-semibold transition ${
                        category === cat
                          ? "bg-hf-primary text-white"
                          : "border border-hf-border bg-hf-surface text-hf-secondary hover:bg-hf-surface-hover hover:text-hf-text"
                      }`}
                    >
                      {cat}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          {step === 0 && personal && title.trim() && (
            <PlanDraft
              key={title}
              title={title}
              apply={(draft) => {
                setMilestones(draft.milestones);
                propose(draft.actions);
                setWeeklyCommitment(String(draft.actions.length));
                plan([]);
                setStep(1);
              }}
            />
          )}
          {step === 1 && (
            <div className="space-y-5">
              <div>
                <h2 className="text-2xl font-bold tracking-tight text-hf-text">
                  Why does this goal matter?
                </h2>
                <p className="mt-1 text-sm text-hf-secondary">
                  Optional — a reminder for days when motivation is low.
                </p>
              </div>

              <textarea
                value={whyItMatters}
                onChange={(e) => setWhyItMatters(e.target.value)}
                placeholder="Write your personal reason..."
                rows={4}
                autoFocus
                className="w-full min-w-0 max-w-full resize-none rounded-2xl border border-hf-border bg-hf-surface px-4 py-4 text-base text-hf-text placeholder:text-hf-secondary outline-none focus:border-hf-primary"
              />
            </div>
          )}

          {step === 1 && personal && plannerReady && (
            <div className="j-tools">
              <label>
                My starting point
                <input
                  maxLength={180}
                  placeholder="Where am I today?"
                  value={keepsake.before || ""}
                  onChange={(e) =>
                    remember({ ...keepsake, before: e.target.value })
                  }
                />
              </label>
            </div>
          )}
          {step === 2 && (
            <div className="space-y-5">
              <div>
                <h2 className="text-2xl font-bold tracking-tight text-hf-text">
                  What does completing it look like?
                </h2>
                <p className="mt-1 text-sm text-hf-secondary">
                  Break it into milestones you can check off.
                </p>
              </div>

              <div className="min-w-0">
                <label className="mb-1.5 block text-xs font-semibold text-hf-secondary">
                  How will you measure it?
                </label>
                <select
                  value={measurementType}
                  onChange={(e) =>
                    setMeasurementType(e.target.value as MeasurementType)
                  }
                  className="w-full min-w-0 max-w-full rounded-2xl border border-hf-border bg-hf-surface px-4 py-3 text-sm text-hf-text outline-none focus:border-hf-primary"
                >
                  {MEASUREMENT_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label} ({opt.unit})
                    </option>
                  ))}
                </select>
              </div>

              <div className="min-w-0">
                <label className="mb-1.5 block text-xs font-semibold text-hf-secondary">
                  Add milestones
                </label>
                <div className="flex min-w-0 gap-2">
                  <input
                    value={milestoneInput}
                    onChange={(e) => setMilestoneInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        addMilestone();
                      }
                    }}
                    placeholder={
                      MEASUREMENT_OPTIONS.find(
                        (m) => m.value === measurementType,
                      )?.placeholder || "e.g., Chapter 1"
                    }
                    className="min-w-0 flex-1 rounded-2xl border border-hf-border bg-hf-surface px-4 py-3 text-base text-hf-text placeholder:text-hf-secondary outline-none focus:border-hf-primary"
                  />
                  <button
                    type="button"
                    onClick={addMilestone}
                    disabled={!milestoneInput.trim()}
                    className="shrink-0 rounded-2xl bg-hf-primary px-4 py-3 text-sm font-semibold text-white hover:bg-hf-primary-hover disabled:opacity-50"
                  >
                    + Add
                  </button>
                </div>

                {milestones.length > 0 && (
                  <ul className="mt-3 space-y-2">
                    {milestones.map((ms, idx) => (
                      <li
                        key={`${ms}-${idx}`}
                        className="flex items-center justify-between gap-2 rounded-2xl border border-hf-border bg-hf-surface px-4 py-3 text-sm text-hf-text"
                      >
                        <span className="min-w-0 break-words">
                          <span className="mr-2 font-bold text-hf-primary">
                            {idx + 1}.
                          </span>
                          {ms}
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            setMilestones((prev) =>
                              prev.filter((_, i) => i !== idx),
                            )
                          }
                          className="shrink-0 text-lg text-hf-secondary hover:text-[var(--hf-danger)]"
                        >
                          ×
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          )}

          {step === 3 && (
            <div className="space-y-5">
              <div>
                <h2 className="text-2xl font-bold tracking-tight text-hf-text">
                  Set your commitment
                </h2>
                <p className="mt-1 text-sm text-hf-secondary">
                  Optional — decide how often you&apos;ll show up.
                </p>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="min-w-0">
                  <label className="mb-1.5 block text-xs font-semibold text-hf-secondary">
                    Sessions / week
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={7}
                    value={weeklyCommitment}
                    onChange={(e) => {
                      plan([]);
                      setWeeklyCommitment(e.target.value);
                    }}
                    placeholder="e.g. 4"
                    className="w-full min-w-0 max-w-full rounded-2xl border border-hf-border bg-hf-surface px-4 py-3 text-base text-hf-text placeholder:text-hf-secondary outline-none focus:border-hf-primary"
                  />
                </div>
                <div className="min-w-0">
                  <label className="mb-1.5 block text-xs font-semibold text-hf-secondary">
                    Minutes / session
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={300}
                    value={minutesPerSession}
                    onChange={(e) => setMinutesPerSession(e.target.value)}
                    placeholder="e.g. 25"
                    className="w-full min-w-0 max-w-full rounded-2xl border border-hf-border bg-hf-surface px-4 py-3 text-base text-hf-text placeholder:text-hf-secondary outline-none focus:border-hf-primary"
                  />
                </div>
              </div>

              <div className="min-w-0">
                <p className="mb-2 text-xs font-semibold text-hf-secondary">
                  Preferred days
                </p>
                <div className="grid grid-cols-7 gap-1.5">
                  {DAYS.map((day) => {
                    const active = preferredDays.includes(day);
                    return (
                      <button
                        key={day}
                        type="button"
                        onClick={() => toggleDay(day)}
                        className={`min-w-0 rounded-xl py-2.5 text-xs font-bold transition ${
                          active
                            ? "bg-hf-primary text-white"
                            : "border border-hf-border bg-hf-surface text-hf-secondary hover:bg-hf-surface-hover hover:text-hf-text"
                        }`}
                      >
                        {day}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="min-w-0 w-full overflow-hidden">
                <label className="mb-1.5 block text-xs font-semibold text-hf-secondary">
                  Target date (optional)
                </label>
                <input
                  type="date"
                  value={targetDate}
                  min={today || undefined}
                  onChange={(e) => {
                    plan([]);
                    setTargetDate(e.target.value);
                  }}
                  className="block w-full min-w-0 max-w-full appearance-none rounded-2xl border border-hf-border bg-hf-surface px-4 py-3 text-base text-hf-text outline-none focus:border-hf-primary"
                />
              </div>
            </div>
          )}

          {step === 4 && personal && plannerReady && (
            <div className="j-tools">
              <h2>How will you celebrate?</h2>
              <label>
                Personal reward
                <input
                  maxLength={160}
                  placeholder="A day trip with friends"
                  value={keepsake.reward || ""}
                  onChange={(e) =>
                    remember({ ...keepsake, reward: e.target.value })
                  }
                />
              </label>
              <label>
                Private message to my future self
                <textarea
                  maxLength={1200}
                  placeholder="Reveal this when I finish…"
                  value={keepsake.letter || ""}
                  onChange={(e) =>
                    remember({ ...keepsake, letter: e.target.value })
                  }
                />
              </label>
              <div className="j-preview">
                <label className="j-check">
                  <input
                    type="checkbox"
                    checked={include}
                    onChange={(e) => choose(e.target.checked)}
                  />
                  Add first-week actions to my planner
                </label>
                <p>
                  Review the dates and edit any action. Tasks start unscheduled
                  within each day.
                </p>
                {actions.map((a, i) => (
                  <div key={i} className="j-action">
                    <input
                      aria-label={"Action " + (i + 1)}
                      value={a.title}
                      maxLength={180}
                      onChange={(e) =>
                        plan(
                          actions.map((v, j) =>
                            i === j ? { ...v, title: e.target.value } : v,
                          ),
                        )
                      }
                    />
                    <div>
                      <input
                        type="date"
                        aria-label={"Action date " + (i + 1)}
                        min={today || key()}
                        value={a.day}
                        onChange={(e) =>
                          plan(
                            actions.map((v, j) =>
                              i === j ? { ...v, day: e.target.value } : v,
                            ),
                          )
                        }
                      />
                      <button
                        onClick={() => plan(actions.filter((_, j) => j !== i))}
                      >
                        Remove
                      </button>
                    </div>
                  </div>
                ))}
                <button
                  onClick={() =>
                    plan([...actions, { day: today || key(), title: "" }])
                  }
                >
                  + Add action
                </button>
              </div>
            </div>
          )}
          {step === 4 && personal && !plannerReady && (
            <p role="status">
              Planner unavailable. You can still save this goal and add rewards
              and tasks later.
            </p>
          )}
          {step === 4 && (
            <div className="space-y-4">
              <div>
                <h2 className="text-2xl font-bold tracking-tight text-hf-text">
                  Ready to start?
                </h2>
                <p className="mt-1 text-sm text-hf-secondary">
                  Review everything before creating your goal.
                </p>
              </div>

              <div className="space-y-3 rounded-3xl border border-hf-border bg-hf-surface p-5 text-sm">
                <div>
                  <p className="text-[11px] font-bold uppercase tracking-wider text-hf-primary">
                    {goalType === "competition"
                      ? "Competition goal"
                      : "Personal goal"}{" "}
                    · {category}
                  </p>
                  <p className="mt-1 text-lg font-bold text-hf-text">{title}</p>
                </div>

                {whyItMatters && (
                  <div className="border-t border-hf-border pt-3">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-hf-secondary">
                      Why it matters
                    </p>
                    <p className="mt-1 text-hf-text">{whyItMatters}</p>
                  </div>
                )}

                {milestones.length > 0 && (
                  <div className="border-t border-hf-border pt-3">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-hf-secondary">
                      Milestones ({milestones.length})
                    </p>
                    <ul className="mt-1 space-y-1 text-hf-text">
                      {milestones.map((m, i) => (
                        <li key={`${m}-${i}`}>
                          {i + 1}. {m}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                <div className="border-t border-hf-border pt-3">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-hf-secondary">
                    Commitment
                  </p>
                  <p className="mt-1 text-hf-text">
                    {weeklyCommitment || "—"} sessions/week ·{" "}
                    {minutesPerSession || "—"} min/session
                    {preferredDays.length > 0
                      ? ` · ${preferredDays.join(", ")}`
                      : ""}
                    {targetDate ? ` · Due ${targetDate}` : ""}
                  </p>
                </div>
              </div>
            </div>
          )}
        </div>

        {failure && (
          <p className="px-5 py-2 text-sm text-red-400" role="alert">
            {failure}
          </p>
        )}
        {/* Bottom Sticky Buttons (Back / Skip / Continue / Create) */}
        <div className="flex shrink-0 items-center justify-between gap-3 border-t border-hf-border bg-hf-card px-5 pt-3 pb-[calc(1rem+env(safe-area-inset-bottom))] sm:rounded-b-3xl sm:px-7 sm:py-4">
          {step > 0 ? (
            <button
              type="button"
              onClick={back}
              className="rounded-full border border-hf-border bg-hf-surface px-5 py-3 text-sm font-semibold text-hf-text hover:bg-hf-surface-hover"
            >
              Back
            </button>
          ) : (
            <div />
          )}

          <div className="flex items-center gap-2">
            {(step === 1 || step === 2 || step === 3) && (
              <button
                type="button"
                onClick={next}
                className="rounded-full px-4 py-3 text-sm font-semibold text-hf-secondary hover:text-hf-text"
              >
                Skip
              </button>
            )}

            {step < 4 ? (
              <button
                type="button"
                onClick={next}
                disabled={!canContinue}
                className="rounded-full bg-hf-primary px-6 py-3 text-sm font-semibold text-white hover:bg-hf-primary-hover disabled:opacity-50"
              >
                Continue
              </button>
            ) : (
              <button
                type="button"
                onClick={handleFinish}
                disabled={
                  saving ||
                  !title.trim() ||
                  (personal &&
                    include &&
                    (!actions.length ||
                      actions.some(
                        (x) =>
                          !x.title.trim() || !x.day || x.day < (today || key()),
                      )))
                }
                className="rounded-full bg-hf-primary px-6 py-3 text-sm font-semibold text-white hover:bg-hf-primary-hover disabled:opacity-50"
              >
                {saving ? "Creating..." : "Create goal"}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
