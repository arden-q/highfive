"use client";
import { useState, useEffect, type ReactNode } from "react";
import Link from "next/link";
import {
  ArrowUp,
  ArrowDown,
  Check,
  BookOpen,
  Footprints,
  Droplet,
  PenLine,
  Plus,
  Trash2,
  Heart,
  ChevronRight,
  Users,
  Trophy,
  CalendarDays,
  Sun,
  Music,
  Leaf,
  Dumbbell,
  Clock3,
} from "lucide-react";
import {
  clock,
  fmt,
  key,
  uid,
  conflict,
  type Habit,
  type State,
  type Item,
  type Layout,
} from "./model";
import { focusMinutes } from "./focusLog";
import { createClient } from "@/lib/supabase";
import "./dashboard.css";
const labels: Record<string, string> = {
  week: "Week",
  progress: "Daily progress",
  priority: "Top priority",
  schedule: "Tasks & timeline",
  habits: "Daily habits",
  garden: "Garden preview",
  upcoming: "Events & deadlines",
  community: "Friends & competitions",
  reflection: "Review & journal",
};
export const defaults: Layout = {
  order: Object.keys(labels),
  hidden: [],
  focusTarget: 60,
};
export function layout(saved?: Layout): Layout {
  const order = Array.from(
    new Set([...(saved?.order || []), ...defaults.order]),
  ).filter((x) => defaults.order.includes(x));
  return { ...defaults, ...saved, order };
}
export function Blocks({
  settings,
  parts,
}: {
  settings: Layout;
  parts: Record<string, ReactNode>;
}) {
  return (
    <>
      {settings.order.map((k) =>
        !settings.hidden.includes(k) && parts[k] ? (
          <div className={"db-block db-" + k} key={k}>
            {parts[k]}
          </div>
        ) : null,
      )}
    </>
  );
}
export function Customize({
  initial,
  save,
}: {
  initial: Layout;
  save: (v: Layout) => void;
}) {
  const [draft, set] = useState(initial);
  function move(i: number, n: number) {
    const order = draft.order.slice();
    [order[i], order[i + n]] = [order[i + n], order[i]];
    set({ ...draft, order });
  }
  return (
    <div className="db-edit">
      <p>Choose what you see and move sections up or down.</p>
      {draft.order.map((id, i) => (
        <div className="db-option" key={id}>
          <label>
            <input
              type="checkbox"
              checked={!draft.hidden.includes(id)}
              onChange={(e) =>
                set({
                  ...draft,
                  hidden: e.target.checked
                    ? draft.hidden.filter((x) => x !== id)
                    : [...draft.hidden, id],
                })
              }
            />
            {labels[id]}
          </label>
          <button
            aria-label={"Move " + labels[id] + " up"}
            disabled={!i}
            onClick={() => move(i, -1)}
          >
            <ArrowUp />
          </button>
          <button
            aria-label={"Move " + labels[id] + " down"}
            disabled={i === draft.order.length - 1}
            onClick={() => move(i, 1)}
          >
            <ArrowDown />
          </button>
        </div>
      ))}
      <label>
        Daily focus target
        <select
          value={draft.focusTarget}
          onChange={(e) =>
            set({ ...draft, focusTarget: Number(e.target.value) })
          }
        >
          {[15, 25, 30, 45, 60, 90, 120, 180, 240].map((m) => (
            <option key={m} value={m}>
              {m} minutes
            </option>
          ))}
        </select>
      </label>
      <div className="between">
        <button className="link" onClick={() => set(defaults)}>
          Reset layout
        </button>
        <button className="add" onClick={() => save(draft)}>
          Save layout
        </button>
      </div>
    </div>
  );
}
export function Greeting({
  date,
  now,
  name,
}: {
  date: string;
  now: Date;
  name: string;
}) {
  const h = now.getHours(),
    period = h < 12 ? "morning" : h < 18 ? "afternoon" : "evening";
  return (
    <div className={"db-welcome " + period}>
      <svg aria-hidden="true" viewBox="0 0 380 100" preserveAspectRatio="none">
        <circle
          cx="301"
          cy="52"
          r="23"
          fill={period === "evening" ? "#fff2cb" : "#ffc38c"}
        />
        <path
          d="M87 88 Q184 47 231 62 T320 52 T390 31 V110 H87Z"
          fill="#84c3ed"
          opacity=".62"
        />
        <path
          d="M55 97 Q136 75 190 76 T278 74 Q345 50 390 58 V110 H55Z"
          fill="#4695cf"
          opacity=".38"
        />
        <path
          d="M0 102 Q120 80 216 91 T390 72 V102Z"
          fill="#307aaa"
          opacity=".48"
        />
        <path
          d="M311 18q5 -3 9 2q2 -5 8 -5 M339 28q4 -3 7 1q3 -5 8 -4"
          fill="none"
          stroke="currentColor"
          opacity=".48"
          strokeWidth="1.6"
          strokeLinecap="round"
        />
      </svg>
      <h1>
        {date === key()
          ? "Good " + period + (name ? ", " + name : "")
          : fmt(date, { weekday: "long" })}
      </h1>
    </div>
  );
}
function Ring({
  value,
  max,
  label,
  display,
}: {
  value: number;
  max: number;
  label: string;
  display: string;
}) {
  return (
    <>
      <svg viewBox="0 0 40 40" aria-hidden="true">
        <circle cx="20" cy="20" r="16" />
        {value > 0 && max > 0 && (
          <circle
            cx="20"
            cy="20"
            r="16"
            pathLength="100"
            strokeDasharray={Math.min(100, (value / max) * 100) + " 100"}
          />
        )}
      </svg>
      <span>
        <b>{display}</b>
        <small>{label}</small>
      </span>
    </>
  );
}
export function Progress({
  day,
  owner,
  s,
  review,
  target,
}: {
  day: string;
  owner: string;
  s: State;
  review: () => void;
  target: number;
}) {
  const tasks = s.items.filter((x) => x.day === day && !x.event),
    done = tasks.filter((x) => x.done);
  const goals = s.goals.filter(
    (g) =>
      !g.completed ||
      g.checkins?.includes(day) ||
      done.some((x) => x.goal === g.id),
  );
  const worked = goals.filter(
    (g) => g.checkins?.includes(day) || done.some((x) => x.goal === g.id),
  ).length;
  const minutes = focusMinutes(owner, day);
  return (
    <div className="db-rings">
      <button onClick={review} title="Review day">
        <Ring
          label="Tasks"
          display={done.length + "/" + tasks.length}
          value={done.length}
          max={tasks.length}
        />
      </button>
      <Link
        href="/focus"
        title={minutes + " of " + target + " minutes on this device"}
      >
        <Ring
          label="Focus"
          display={minutes + "m"}
          value={minutes}
          max={target}
        />
      </Link>
      <Link
        href="/goals"
        title="Personal goals with check-ins or completed tasks"
      >
        <Ring
          label="Goals"
          display={worked + "/" + goals.length}
          value={worked}
          max={goals.length}
        />
      </Link>
    </div>
  );
}
const icons = {
  Walk: Footprints,
  Water: Droplet,
  Read: BookOpen,
  Journal: PenLine,
  Exercise: Dumbbell,
  Sun,
  Music,
  Leaf,
  Heart,
};
const starters = ["Walk", "Water", "Read", "Journal"];
export const basicHabits: Habit[] = starters.map((title) => ({
  id: title,
  title,
  icon: title,
  days: [],
}));
function Icon({ name }: { name: string }) {
  const Symbol = icons[name as keyof typeof icons] || Check;
  return <Symbol />;
}
export function Habits({
  habits,
  day,
  manage,
  change,
}: {
  habits: Habit[];
  day: string;
  manage: () => void;
  change: (v: Habit[]) => void;
}) {
  return (
    <section className="db-routine">
      <div className="between">
        <h3>Daily habits</h3>
        <button onClick={manage}>Edit habits</button>
      </div>
      <div className="db-icons">
        {habits.map((h) => {
          const checked = h.days.includes(day);
          return (
            <button
              key={h.id}
              aria-pressed={checked}
              onClick={() =>
                change(
                  habits.map((v) =>
                    v.id === h.id
                      ? {
                          ...v,
                          days: checked
                            ? v.days.filter((d) => d !== day)
                            : [...v.days, day],
                        }
                      : v,
                  ),
                )
              }
            >
              <span>
                <Icon name={h.icon} />
                {checked && <Check />}
              </span>
              {h.title}
            </button>
          );
        })}
        {!habits.length && (
          <button onClick={manage}>
            <span>
              <Plus />
            </span>
            Add habit
          </button>
        )}
      </div>
    </section>
  );
}
export function HabitEditor({
  initial,
  save,
}: {
  initial: Habit[];
  save: (h: Habit[]) => void;
}) {
  const [list, set] = useState(initial),
    [title, type] = useState(""),
    [icon, pick] = useState("Leaf");
  const valid =
    title.trim() &&
    !list.some((x) => x.title.toLowerCase() === title.trim().toLowerCase());
  return (
    <div className="db-edit">
      <p>
        Tap a habit on Today to check it off for the selected date. Journal
        check-ins are separate from your private writing.
      </p>
      {list.map((h) => (
        <div key={h.id} className="db-option">
          <Icon name={h.icon} />
          <span>{h.title}</span>
          <button
            aria-label={"Remove " + h.title}
            onClick={() => {
              if (
                !h.days.length ||
                confirm("Remove this habit and its check-ins when you save?")
              )
                set(list.filter((x) => x.id !== h.id));
            }}
          >
            <Trash2 />
          </button>
        </div>
      ))}
      <input
        aria-label="Habit name"
        placeholder="New habit"
        maxLength={28}
        value={title}
        onChange={(e) => type(e.target.value)}
      />
      <div className="db-pick">
        {Object.keys(icons).map((k) => (
          <button
            key={k}
            aria-label={k + " icon"}
            aria-pressed={icon === k}
            onClick={() => pick(k)}
          >
            <Icon name={k} />
          </button>
        ))}
      </div>
      <button
        className="link"
        disabled={!valid}
        onClick={() => {
          set([...list, { title: title.trim(), icon, days: [], id: uid() }]);
          type("");
        }}
      >
        <Plus />
        Add habit
      </button>
      <button
        className="primary"
        disabled={!!title.trim() && !valid}
        onClick={() =>
          save(
            valid
              ? [...list, { title: title.trim(), icon, days: [], id: uid() }]
              : list,
          )
        }
      >
        Save habits
      </button>
    </div>
  );
}
export function GardenPreview({
  completed,
  growing,
}: {
  completed: number;
  growing: number;
}) {
  return (
    <Link href="/goals?view=garden" className="db-landscape">
      <svg viewBox="0 0 360 105" preserveAspectRatio="none" aria-hidden="true">
        <circle cx="301" cy="37" r="16" fill="#fff0ce" />
        {Array.from({ length: 18 }, (_, i) => (
          <circle
            key={i}
            cx={(i * 79) % 360}
            cy={(i * i * 41) % 62}
            r={i % 4 ? 0.7 : 1.3}
            fill="white"
            opacity=".65"
          />
        ))}
        <path d="M0 76 Q35 53 100 70 T226 68 T360 53V106H0Z" fill="#23537a" />
        <path d="M0 78 Q121 99 256 77 T360 74V106H0Z" fill="#195260" />
        <path d="M0 99 Q170 70 360 92V106H0Z" fill="#103a46" />
        {Array.from({ length: Math.min(5, completed + growing) }, (_, i) => (
          <g
            key={i}
            transform={`translate(${174 + i * 31} ${98 - (i % 2) * 6})`}
          >
            <path d="M0 0Q-1 -10 0 -24" stroke="#7cca9e" strokeWidth="2" />
            <path
              d="M0 -4Q-11 -5 -11 -15 Q-1 -14 0 -4 M0 -9 Q1 -19 11 -20 Q10 -10 0 -9"
              fill="#81d5ad"
            />
            {i < completed && (
              <g transform="translate(0 -27)">
                {[0, 1, 2, 3, 4, 5].map((j) => (
                  <ellipse
                    key={j}
                    transform={`rotate(${j * 60})`}
                    cy="-6"
                    rx="4"
                    ry="6"
                    fill={
                      ["#ffe0a0", "#a2deff", "#fff7dd", "#ffc093", "#8eecda"][i]
                    }
                  />
                ))}
                <circle r="4" fill="#ffbc58" />
              </g>
            )}
          </g>
        ))}
      </svg>
      <div>
        <b>My garden</b>
        <span>
          {completed} {completed === 1 ? "bloom" : "blooms"} · {growing} growing
        </span>
      </div>
      <ChevronRight />
    </Link>
  );
}
const minute = (x: Item) =>
  Number(x.time.slice(0, 2)) * 60 + Number(x.time.slice(3, 5));
const stamp = (n: number) =>
  String(Math.floor(n / 60)).padStart(2, "0") +
  ":" +
  String(n % 60).padStart(2, "0");
export function Timeline({
  all,
  now,
  day,
  edit,
  tick,
}: {
  all: Item[];
  now: Date;
  day: string;
  edit: (x: Item) => void;
  tick: (x: Item) => void;
}) {
  const timed = all.filter((x) => x.time),
    untimed = all.filter((x) => !x.time);
  const current = now.getHours() * 60 + now.getMinutes(),
    rows: { at: number; node: ReactNode }[] = [];
  if (day === key())
    rows.push({
      at: current,
      node: <div className="db-now">{clock(stamp(current))} · Now</div>,
    });
  let end = -1;
  function render(x: Item) {
    const clash = conflict(x, timed);
    return (
      <div key={x.id} className={"db-slot " + (x.done ? "done" : "")}>
        <time>{x.time ? clock(x.time) : "Anytime"}</time>
        {x.event ? (
          <CalendarDays />
        ) : (
          <button
            className={"tick " + (x.done ? "yes" : "")}
            aria-label={(x.done ? "Reopen " : "Complete ") + x.title}
            onClick={() => tick(x)}
          >
            {x.done && <Check />}
          </button>
        )}
        <button onClick={() => edit(x)}>
          <b>{x.title}</b>
          <small>
            {x.event ? "Event" : x.category} · {x.minutes} min
          </small>
          {clash && <small className="red">Overlaps {clash.title}</small>}
        </button>
      </div>
    );
  }
  for (const x of timed) {
    const at = minute(x);
    if (end >= 0 && at - end >= 10)
      rows.push({
        at: end,
        node: (
          <div className="db-gap">
            <Clock3 />
            {clock(stamp(end))} · {at - end} min free
          </div>
        ),
      });
    rows.push({ at, node: render(x) });
    end = Math.max(end, at + x.minutes);
  }
  return (
    <div className="db-time">
      {rows
        .sort((a, b) => a.at - b.at)
        .map((r, i) => (
          <div key={i}>{r.node}</div>
        ))}
      {untimed.map(render)}
      {!all.length && <p>No commitments scheduled.</p>}
    </div>
  );
}
// Optional social reads must never prevent the private day from opening.
export function Community({ owner }: { owner: string }) {
  const [activity, set] = useState(""),
    [deadline, ends] = useState("");
  useEffect(() => {
    if (!owner) return;
    let active = true;
    const db = createClient();
    async function friends() {
      const [following, blocks] = await Promise.all([
        db.from("follows").select("following_id").eq("follower_id", owner),
        db.from("blocked_users").select("blocked_id").eq("blocker_id", owner),
      ]);
      if (following.error || blocks.error) return;
      const denied = new Set(blocks.data.map((x) => x.blocked_id));
      const ids = following.data
        .map((x) => x.following_id)
        .filter((id) => !denied.has(id))
        .slice(0, 50);
      if (!ids.length) return;
      const { data } = await db
        .from("feed_posts")
        .select("user_id,goal_id")
        .in("user_id", ids)
        .order("created_at", { ascending: false })
        .limit(1);
      const latest = data?.[0];
      if (!latest || !ids.includes(latest.user_id)) return;
      const { data: who } = await db
        .from("profiles")
        .select("display_name,username")
        .eq("id", latest.user_id)
        .limit(1);
      if (active && who?.[0])
        set(
          (who[0].display_name || who[0].username || "A friend") +
            (latest.goal_id ? " shared a win" : " posted an update"),
        );
    }
    async function rounds() {
      const { data } = await db
        .from("hf_entries")
        .select("contest")
        .eq("member", owner)
        .eq("withdrawn", false);
      const ids = data?.map((x) => x.contest);
      if (!ids?.length) return;
      const { data: rounds } = await db
        .from("hf_contests")
        .select("ends")
        .in("id", ids)
        .gt("ends", new Date().toISOString())
        .order("ends")
        .limit(1);
      if (active && rounds?.length)
        ends(
          "Proof due " +
            new Date(rounds[0].ends).toLocaleString(undefined, {
              month: "short",
              day: "numeric",
              hour: "numeric",
              minute: "2-digit",
            }),
        );
    }
    void Promise.allSettled([friends(), rounds()]);
    return () => {
      active = false;
    };
  }, [owner]);
  return (
    <div className="db-social">
      <h3>With friends</h3>
      <Link href="/feed">
        <Users />
        {activity || "Catch up on Feed"}
        <ChevronRight />
      </Link>
      <Link href="/challenges">
        <Trophy />
        {deadline || "View competitions"}
        <ChevronRight />
      </Link>
    </div>
  );
}
