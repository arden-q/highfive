"use client";
import { useState } from "react";
import { ChevronLeft, ChevronRight, ArrowDown, Sprout } from "lucide-react";
import type { Goal, GoalMilestone } from "@/types/goals";

function Flower({ goal, progress }: { goal: Goal; progress: number }) {
  const variant = Array.from(goal.id).reduce((n, c) => n + c.charCodeAt(0), 0);
  const petals = 5 + (variant % 5),
    angle = (variant % 18) - 9;
  const tint = ["#ffe0a0", "#a2deff", "#fff7dd", "#ffc093", "#8eecda"][
    variant % 5
  ];
  const height = goal.is_completed ? 62 + (variant % 26) : 20 + progress * 46;
  return (
    <svg viewBox="0 0 74 130" aria-hidden="true">
      <ellipse cx="37" cy="119" rx="22" ry="4" fill="#051a32" opacity=".42" />
      <g transform={`translate(37 119) rotate(${angle})`}>
        <path
          d={`M0 0 Q-5 ${-height * 0.52} 0 ${-height}`}
          fill="none"
          stroke="#67c5ad"
          strokeWidth="3"
          strokeLinecap="round"
        />
        <path d="M-1 -3 Q-23 -4 -29 -24 Q-5 -26 -1 -3" fill="#439f96" />
        <path d="M-2 -4 Q-15 -18 -29 -24 Q-5 -26 -2 -4" fill="#76d3b0" />
        <path d="M-1 -10 Q1 -33 25 -34 Q24 -15 -1 -10" fill="#58bc9b" />
        <path d="M-1 -10 Q1 -33 25 -34 Q10 -24 -1 -10" fill="#a4e4b7" />
        <g transform={`translate(0 ${-height})`}>
          {goal.is_completed ? (
            <>
              {Array.from({ length: petals }, (_, i) => (
                <ellipse
                  key={i}
                  transform={`rotate(${(i * 360) / petals})`}
                  cy="-12"
                  rx={petals > 7 ? 7 : 9}
                  ry={variant % 2 ? 14 : 12}
                  fill={tint}
                  opacity=".95"
                />
              ))}
              <circle r="8.5" fill="#e79944" />
              <circle cy="-2" r="7" fill="#ffcc68" />
              <circle r="2" cx="-2" cy="-4" fill="#ffeaa9" />
            </>
          ) : progress > 0 ? (
            <>
              <ellipse cy="-6" ry="12" rx="8" fill={tint} />
              <path
                d="M0 3Q-12 1 -10 -10L0 -3L9 -11Q13 -1 0 3"
                fill="#67c5ad"
              />
            </>
          ) : null}
        </g>
      </g>
    </svg>
  );
}
export default function Garden({
  goals,
  steps,
}: {
  goals: Goal[];
  steps: GoalMilestone[];
}) {
  const [index, select] = useState(0);
  const completed = goals
    .filter((g) => g.is_completed)
    .sort((a, b) => (b.completed_at || "").localeCompare(a.completed_at || ""));
  const all = [...completed, ...goals.filter((g) => !g.is_completed)];
  const current = Math.min(index, Math.max(0, all.length - 1)),
    row = Math.floor(current / 5) * 5;
  const picked = all[current];
  const progress = (id: string) => {
    const ms = steps.filter((m) => m.goal_id === id);
    return (
      ms.filter((m) => m.status === "completed").length / Math.max(1, ms.length)
    );
  };
  return (
    <section aria-label="Achievement garden" className="garden">
      <div className="g-land">
        <svg
          aria-hidden="true"
          viewBox="0 0 360 245"
          preserveAspectRatio="none"
        >
          <defs>
            <linearGradient id="dusk" x2="0" y2="1">
              <stop stopColor="#0a2750" />
              <stop offset=".6" stopColor="#367fb3" />
              <stop offset="1" stopColor="#ffdaa4" />
            </linearGradient>
            <radialGradient id="sunlight">
              <stop stopColor="#ffdfad" stopOpacity=".85" />
              <stop offset="1" stopColor="#ffdfad" stopOpacity="0" />
            </radialGradient>
          </defs>
          <rect width="360" height="245" fill="url(#dusk)" />
          <circle cx="281" cy="104" r="75" fill="url(#sunlight)" />
          <circle cx="281" cy="104" r="26" fill="#fff0ce" />
          {Array.from({ length: 23 }, (_, i) => (
            <circle
              key={i}
              cx={(i * 137) % 357}
              cy={(i * i * 41) % 105}
              r={i % 4 === 0 ? 1.2 : 0.65}
              fill="#daf5ff"
              opacity=".7"
            />
          ))}
          <path
            d="M0 160 Q50 102 91 137 T210 151 T360 116V245H0Z"
            fill="#316892"
          />
          <path d="M0 125 Q98 144 167 184T360 135V245H0Z" fill="#23537a" />
          <path d="M0 196 Q169 137 360 183V245H0Z" fill="#195260" />
          <path d="M0 181 Q187 236 360 167V245H0Z" fill="#113d4a" />
          <path d="M0 218 Q100 183 360 218V245H0Z" fill="#0c303f" />
          {Array.from({ length: 50 }, (_, i) => (
            <path
              key={i}
              d={`M${(i * 13) % 360} ${210 + ((i * i) % 36)}l-3 -${(i % 9) + 3} 4 5 4 -7 -4 10`}
              fill="#478d82"
              opacity=".48"
            />
          ))}
        </svg>
        <h2>My garden</h2>
        <p>
          {completed.length} {completed.length === 1 ? "bloom" : "blooms"} ·{" "}
          {all.length - completed.length} growing
        </p>
        <div className="g-plants">
          {all.slice(row, row + 5).map((g, i) => (
            <button
              key={g.id}
              aria-label={g.title}
              aria-pressed={i + row === current}
              onClick={() => select(i + row)}
            >
              <Flower goal={g} progress={progress(g.id)} />
            </button>
          ))}
          {!all.length && <Sprout size={43} color="#92e0be" />}
        </div>
      </div>
      {picked && (
        <div className="g-label">
          <button
            aria-label="Previous plant"
            disabled={!current}
            onClick={() => select(current - 1)}
          >
            <ChevronLeft />
          </button>
          <button
            onClick={() => {
              if (picked.is_completed)
                document
                  .getElementById("achievement-" + picked.id)
                  ?.scrollIntoView({ block: "center" });
            }}
            disabled={!picked.is_completed}
          >
            <strong>{picked.title}</strong>
            <span>
              {picked.is_completed ? (
                <>
                  View achievement <ArrowDown size={13} />
                </>
              ) : progress(picked.id) > 0 ? (
                "In bud · Finish to bloom"
              ) : steps.some((m) => m.goal_id === picked.id) ? (
                "Sprout · Complete a milestone"
              ) : (
                "Sprout · Finish to bloom"
              )}
            </span>
          </button>
          <button
            aria-label="Next plant"
            disabled={current + 1 >= all.length}
            onClick={() => select(current + 1)}
          >
            <ChevronRight />
          </button>
        </div>
      )}
      <p>
        Each goal plants a sprout. Milestones grow a bud. Finish the goal to see
        it bloom.
      </p>
    </section>
  );
}
