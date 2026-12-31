import { useState } from "react";
import {
  ArrowUpRight,
  BookOpen,
  Activity,
  GraduationCap,
  Smartphone,
  Wallet,
  Guitar,
  Lightbulb,
  Sunrise,
  Footprints,
  NotebookPen,
} from "lucide-react";
import { templates, monthly, type Template } from "./plans";
import { fmt } from "../daily/model";
export type Seed = Template & { end?: string };
const icons = [
  BookOpen,
  Activity,
  GraduationCap,
  Smartphone,
  Wallet,
  Guitar,
  Lightbulb,
  Sunrise,
  Footprints,
  NotebookPen,
];
export default function Discover({
  start,
  today,
}: {
  start: (t: Seed) => void;
  today: string;
}) {
  const [filter, pick] = useState("All");
  const current = monthly(today);
  return (
    <>
      <div className="j-feature">
        <span>{fmt(today, { month: "long" })} challenge</span>
        <h2>{current.title}</h2>
        <p>
          {current.actions[0]} · by {fmt(current.end)}
        </p>
        <button onClick={() => start(current)}>
          Take the challenge <ArrowUpRight size={17} />
        </button>
      </div>
      <div className="j-scroll">
        {["All", ...new Set(templates.map((t) => t.category))].map((c) => (
          <button key={c} aria-pressed={filter === c} onClick={() => pick(c)}>
            {c}
          </button>
        ))}
      </div>
      <div className="j-tiles">
        {templates.map((t, i) => {
          const Icon = icons[i];
          return filter === "All" || filter === t.category ? (
            <button key={t.title} onClick={() => start(t)}>
              <Icon />
              <strong>{t.title}</strong>
              <small>
                {t.weekly}× a week · {t.weeks} weeks
              </small>
              <span>
                Start this goal <ArrowUpRight size={16} />
              </span>
            </button>
          ) : null;
        })}
      </div>
    </>
  );
}
