"use client";
import { AppHeader } from "@/components/BottomNav";
import DevicePanel from "./DevicePanel";
import { Timer } from "lucide-react";
import Link from "next/link";
import { useEffect, useState, useRef, type ReactNode } from "react";
import {
  Play,
  CalendarDays,
  Plus,
  BookOpen,
  Target,
  ChevronRight,
  ChevronLeft,
  ArrowRight,
  Check,
  Star,
  X,
  Clock3,
  LockKeyhole,
  Trash2,
  NotebookPen,
  CalendarClock,
  ListChecks,
  Flag,
  Sunrise,
  CheckCheck,
  CalendarPlus,
  Repeat2,
  PenLine,
  ArrowUpRight,
} from "lucide-react";
import {
  type Item,
  type State,
  type Entry,
  type Step,
  uid,
  shift,
  week,
  key,
  fmt,
  blank,
  clock,
  total,
  toggle,
  conflict,
} from "./model";

import "./style.css";
import {
  SlidersHorizontal,
  List,
  ChartNoAxesGantt,
  CalendarClock as Reschedule,
} from "lucide-react";
import {
  layout,
  Blocks,
  Customize,
  Greeting,
  Progress,
  Habits,
  HabitEditor,
  basicHabits,
  GardenPreview,
  Timeline,
  Community,
} from "./Dashboard";
const prompts = [
  "What’s on your mind?",
  "What went well today?",
  "What’s been bothering you?",
  "What do you want to improve tomorrow?",
  "What are you grateful for?",
];
const colors: Record<string, string> = {
  School: "#50abff",
  Health: "#35cdaa",
  Projects: "#ffb45e",
  Personal: "#ff8395",
};
const order = (a: Item, b: Item) =>
  a.day.localeCompare(b.day) || (a.time || "99").localeCompare(b.time || "99");
function Steps({ steps, set }: { steps: Step[]; set: (s: Step[]) => void }) {
  return (
    <>
      {steps.map((s, i) => (
        <div className="row" key={i}>
          <button
            className={"tick " + (s.done ? "yes" : "")}
            aria-label="Toggle step"
            onClick={() =>
              set(steps.map((x) => (x === s ? { ...x, done: !x.done } : x)))
            }
          >
            {s.done && <Check />}
          </button>
          <input
            aria-label="Step"
            placeholder="Next action"
            value={s.title}
            onChange={(e) =>
              set(
                steps.map((x) =>
                  x === s ? { ...x, title: e.target.value } : x,
                ),
              )
            }
          />
          <button
            aria-label="Remove step"
            onClick={() => set(steps.filter((x) => x !== s))}
          >
            <X />
          </button>
        </div>
      ))}
      <button
        className="link"
        onClick={() => set([...steps, { title: "", done: false }])}
      >
        <Plus /> Add step
      </button>
    </>
  );
}
function Sheet({
  title,
  close,
  children,
}: {
  title: string;
  close: () => void;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    let el = ref.current!;
    el.showModal();
    return () => el.close();
  }, []);
  return (
    <dialog
      ref={ref}
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
    >
      <div className="bar">
        <h2>{title}</h2>
        <button onClick={close} aria-label="Close">
          <X />
        </button>
      </div>
      {children}
    </dialog>
  );
}
export default function App({
  owner = "",
  name = "",
  garden,
  initial,
  save,
  journal = false,
}: {
  owner?: string;
  name?: string;
  garden?: { completed: number; growing: number };
  initial: State;
  save: (s: State) => Promise<void>;
  journal?: boolean;
}) {
  const [s, set] = useState(initial),
    [today, now] = useState(key()),
    [day, pick] = useState(key()),
    [tab, go] = useState(journal ? "Journal" : "Today"),
    [sheet, show] = useState(""),
    [task, T] = useState(blank(day)),
    [note, N] = useState<Entry>(),
    [prompt, P] = useState(0),
    [status, S] = useState("Saved"),
    [toast, say] = useState(""),
    [filter, F] = useState("All"),
    [search, Q] = useState("");
  useEffect(() => {
    if (
      new URLSearchParams(
        window.location.hash.split("?")[1] || window.location.search,
      ).has("reminders")
    )
      show("device");
  }, []);
  const chain = useRef(Promise.resolve()),
    rev = useRef(0);
  function update(p: Partial<State>) {
    const data = { ...s, ...p };
    set(data);
    S("Saving…");
    const id = ++rev.current;
    chain.current = chain.current
      .then(() => (id === rev.current ? save(data) : undefined))
      .then(() => {
        if (id === rev.current) S("Saved");
      })
      .catch(() => {
        if (id === rev.current) S("Save failed");
      });
  }
  useEffect(() => {
    if (status === "Saved") return;
    function warn(e: BeforeUnloadEvent) {
      e.preventDefault();
      e.returnValue = true;
    }
    function guard(e: MouseEvent) {
      if (
        e.target instanceof Element &&
        e.target.closest("a[href]") &&
        !window.confirm("Changes have not saved yet. Leave anyway?")
      ) {
        e.preventDefault();
        e.stopPropagation();
      }
    }
    window.addEventListener("beforeunload", warn);
    document.addEventListener("click", guard, true);
    return () => {
      window.removeEventListener("beforeunload", warn);
      document.removeEventListener("click", guard, true);
    };
  }, [status]);
  useEffect(() => {
    const t = setInterval(() => {
      const n = key();
      if (n !== today) {
        if (day === today && !sheet) pick(n);
        now(n);
      }
    }, 15000);
    return () => clearInterval(t);
  }, [today, day, sheet]);
  useEffect(() => {
    if (toast) {
      let t = setTimeout(() => say(""), 1900);
      return () => clearTimeout(t);
    }
  }, [toast]);
  useEffect(() => {
    const failed = () => say("Check reminders in the bell menu.");
    function openToday() {
      if (status !== "Saved" || sheet) {
        say("Finish editing before opening Today.");
        return;
      }
      if (journal) window.location.hash = "/today";
      else {
        go("Today");
        pick(key());
        window.scrollTo(0, 0);
      }
    }
    window.addEventListener("hf-device-error", failed);
    window.addEventListener("hf-open-today", openToday);
    return () => {
      window.removeEventListener("hf-device-error", failed);
      window.removeEventListener("hf-open-today", openToday);
    };
  }, [status, sheet, journal]);
  function edit(x: Item) {
    T(x);
    show("task");
  }
  function write(e?: Entry, review = false) {
    N(e || { day, body: "", stamp: Date.now(), id: uid(), review });
    P(0);
    show("write");
  }
  function close() {
    show("");
    N(undefined);
  }
  function confirmDelete(fn: () => void) {
    if (window.confirm("Delete permanently?")) {
      fn();
      close();
    }
  }
  const [moment, refresh] = useState(() => new Date());
  useEffect(() => {
    const id = setInterval(() => refresh(new Date()), 30000);
    return () => clearInterval(id);
  }, []);
  const prefs = layout(s.dashboard);
  const habits = s.habits ?? basicHabits;
  const blooms = s.goals.filter((g) => g.completed).length;
  const days = week(day),
    all = s.items.filter((x) => x.day === day).sort(order),
    tasks = all.filter((x) => !x.event),
    done = tasks.filter((x) => x.done),
    open = tasks.filter((x) => !x.done),
    priority = prefs.hidden.includes("priority")
      ? undefined
      : (open.find((x) => x.star) ??
        open.find((x) => x.priority === "High") ??
        open[0]),
    queue = open
      .filter((x) => x !== priority)
      .sort((a, b) => Number(b.star) - Number(a.star)),
    left = s.items
      .filter((x) => !x.event && !x.done && x.day < day)
      .sort(order),
    up = s.items
      .filter((x) => !x.done && (x.event ? x.day >= day : x.due >= day))
      .sort((a, b) =>
        (a.event ? a.day + "T" + a.time : a.due).localeCompare(
          b.event ? b.day + "T" + b.time : b.due,
        ),
      ),
    entries = s.notes.filter((n) => n.day === day);
  const replace = (t: Item) =>
    update({ items: [...s.items.filter((x) => x.id !== t.id), t] });
  function move(x: Item, d: string) {
    replace({ ...x, day: d, star: false });
    say("Moved to " + fmt(d));
  }
  function tick(x: Item) {
    update({ items: toggle(s.items, x.id) });
    if (!x.done) {
      say(
        x.repeat
          ? "Done • Next task scheduled"
          : open.length === 1
            ? "All tasks complete!"
            : "Task complete",
      );
    }
  }
  function star(x: Item) {
    replace({ ...x, star: !x.star });
  }
  function row(x: Item, mode = "") {
    const goalName = s.goals.find((g) => g.id === x.goal)?.title;
    return (
      <div className={"item " + (x.done ? "finished" : "")} key={x.id}>
        {x.event ? (
          <CalendarClock className="blue" />
        ) : (
          <button
            aria-label={(x.done ? "Reopen " : "Complete ") + x.title}
            className={"tick " + (x.done ? "yes" : "")}
            onClick={() => tick(x)}
          >
            {x.done && <Check />}
          </button>
        )}
        <button className="text" onClick={() => edit(x)}>
          <b>{x.title}</b>
          <small>
            {mode === "up" ? (
              <>
                {x.event ? "Event" : "Due"} ·{" "}
                {fmt(x.event ? x.day : x.due.slice(0, 10))} ·{" "}
                {clock(x.event ? x.time : x.due.slice(11))}
              </>
            ) : (
              <>
                <span className="category">
                  <i style={{ background: colors[x.category] || "#56b0ff" }} />
                  {x.category}
                </span>
                {mode === "queue" ? null : mode === "carry" ? (
                  fmt(x.day)
                ) : (
                  <span>
                    <Clock3 />
                    {clock(x.time)}
                    {tab === "Plan" && x.time ? " · " + x.minutes + "m" : ""}
                  </span>
                )}
                {x.steps.length > 0 && (
                  <span>
                    <ListChecks />
                    {total(x.steps)}/{x.steps.length}
                  </span>
                )}
                {x.repeat && <Repeat2 />}
                {x.priority === "High" && (
                  <Flag aria-label="High priority" className="red" />
                )}
                {x.priority === "Low" && <span>Low</span>}
              </>
            )}
          </small>
          {mode === "review" && goalName && (
            <small>
              <Target />
              {goalName}
            </small>
          )}
          {!x.done && x.due && mode !== "up" && (
            <small className={x.due.slice(0, 10) < today ? "red" : ""}>
              Due {fmt(x.due.slice(0, 10))} · {clock(x.due.slice(11))}
            </small>
          )}
          {tab === "Plan" && conflict(x, all) && (
            <small className="red">Schedule overlap</small>
          )}
        </button>
        {mode === "queue" && x.time && <time>{clock(x.time)}</time>}
        {mode === "carry" || (mode === "review" && !x.done) ? (
          <button
            className="link"
            onClick={() => move(x, mode === "carry" ? day : shift(day, 1))}
          >
            {mode === "carry" ? "Move here" : "Tomorrow"}
            <ArrowRight />
          </button>
        ) : !x.event && mode !== "up" && !x.done ? (
          <button
            aria-label={"Prioritize " + x.title}
            aria-pressed={x.star}
            onClick={() => star(x)}
          >
            <Star className={x.star ? "gold" : ""} />
          </button>
        ) : (
          <button aria-label="Details" onClick={() => edit(x)}>
            <ChevronRight />
          </button>
        )}
      </div>
    );
  }
  function section(title: string, list: Item[], mode = "") {
    return list.length ? (
      <>
        <h3>
          {title} <em>{list.length}</em>
        </h3>
        <div className="card">{list.map((x) => row(x, mode))}</div>
      </>
    ) : null;
  }
  const isNew = !s.items.some((i) => i.id === task.id),
    clash = conflict(task, s.items);
  const renderEntries = (list: Entry[]) =>
    list.map((n) => (
      <button className="card note" onClick={() => write(n)} key={n.id}>
        <small>
          {n.review ? "Daily review · " : ""}
          {new Date(n.stamp).toLocaleTimeString("en-US", {
            hour: "numeric",
            minute: "2-digit",
          })}
          <PenLine />
        </small>
        <p>{n.body}</p>
      </button>
    ));
  const error =
    status === "Save failed" ? (
      <button className="red" onClick={() => update({})}>
        Save failed • Retry
      </button>
    ) : null;
  const weekItems = s.items.filter((x) => days.includes(x.day) && !x.event);
  return (
    <div className={"hf " + (s.light ? "light" : "")}>
      <main>
        <AppHeader reminders={() => show("device")} />
        {error ||
          (status === "Saving…" && <small role="status">Saving…</small>)}
        {tab === "Today" ? (
          <div className="db-header">
            <Greeting now={moment} date={day} name={name} />
            <button className="date" onClick={() => show("date")}>
              {fmt(day, { weekday: "short", month: "short", day: "numeric" })}
              <CalendarDays />
            </button>
            <button
              aria-label="Customize Today"
              className="db-settings"
              onClick={() => show("layout")}
            >
              <SlidersHorizontal />
            </button>
          </div>
        ) : (
          <div className="between day-heading">
            <h1>{tab}</h1>
            <button className="date" onClick={() => show("date")}>
              {fmt(day, { month: "long", day: "numeric", year: "numeric" })}
              <CalendarDays />
            </button>
          </div>
        )}
        {["Today", "Plan"].includes(tab) && (
          <>
            {tab === "Plan" && (
              <div className="week">
                {days.map((d) => (
                  <button
                    key={d}
                    aria-pressed={d === day}
                    className={d === day ? "active" : ""}
                    onClick={() => pick(d)}
                  >
                    <span>{fmt(d, { weekday: "short" })}</span>
                    <b>{Number(d.slice(-2))}</b>
                    <i
                      className={
                        s.items.some((x) => x.day === d && !x.done)
                          ? "mark"
                          : ""
                      }
                    />
                  </button>
                ))}
              </div>
            )}
            {tab === "Plan" && (
              <div className="shortcuts">
                <button onClick={() => go("Today")}>
                  <CalendarDays />
                  Today
                </button>
                <Link href="/focus">
                  <Timer />
                  Focus
                </Link>
                <button className="new" onClick={() => edit(blank(day))}>
                  <Plus />
                  Add task
                </button>
              </div>
            )}
            {tab === "Today" ? (
              <>
                {prefs.hidden.includes("schedule") && (
                  <div className="between">
                    <button onClick={() => go("Plan")}>
                      <CalendarDays />
                      Plan
                    </button>
                    <button className="new" onClick={() => edit(blank(day))}>
                      <Plus />
                      Add task
                    </button>
                  </div>
                )}
                <Blocks
                  settings={prefs}
                  parts={{
                    week: (
                      <div className="week">
                        {days.map((d) => (
                          <button
                            key={d}
                            aria-pressed={d === day}
                            className={d === day ? "active" : ""}
                            onClick={() => pick(d)}
                          >
                            <span>{fmt(d, { weekday: "short" })}</span>
                            <b>{Number(d.slice(-2))}</b>
                            <i
                              className={
                                s.items.some((x) => x.day === d && !x.done)
                                  ? "mark"
                                  : ""
                              }
                            />
                          </button>
                        ))}
                      </div>
                    ),
                    progress: (
                      <Progress
                        owner={owner}
                        day={day}
                        s={s}
                        target={prefs.focusTarget}
                        review={() => show("review")}
                      />
                    ),
                    priority: priority && (
                      <section className="priority-panel">
                        <svg
                          className="contours"
                          aria-hidden="true"
                          viewBox="0 0 200 160"
                          preserveAspectRatio="none"
                        >
                          {[0, 1, 2, 3, 4, 5].map((i) => (
                            <path
                              key={i}
                              d="M-20 180 C20 98 90 158 109 77 S179 33 211 -10"
                              transform={`translate(${i * 12} ${i * 9})`}
                            />
                          ))}
                        </svg>
                        <div className="between">
                          <span>
                            {priority.star || priority.priority === "High"
                              ? "Top priority"
                              : "Next task"}
                          </span>
                          <button
                            aria-label={"Prioritize " + priority.title}
                            aria-pressed={priority.star}
                            onClick={() => star(priority)}
                          >
                            <Star
                              fill={priority.star ? "currentColor" : "none"}
                            />
                          </button>
                        </div>
                        <button
                          className="priority-name"
                          onClick={() => edit(priority)}
                        >
                          {priority.title}
                        </button>
                        <div className="priority-time">
                          {priority.time ? clock(priority.time) : "Anytime"}
                          {priority.minutes > 0
                            ? " · " + priority.minutes + " min"
                            : ""}
                        </div>
                        {priority.goal &&
                          s.goals.some((g) => g.id === priority.goal) && (
                            <Link className="db-linked" href="/goals">
                              <Target />
                              {
                                s.goals.find((g) => g.id === priority.goal)
                                  ?.title
                              }
                            </Link>
                          )}
                        <div className="priority-actions">
                          <Link
                            href={
                              "/focus?minutes=" +
                              (priority.minutes || 25) +
                              (priority.goal
                                ? "&goalId=" + encodeURIComponent(priority.goal)
                                : "")
                            }
                            onClick={() => {
                              try {
                                sessionStorage.setItem(
                                  "hf_start_focus",
                                  String(Date.now()),
                                );
                              } catch {}
                            }}
                          >
                            <Play fill="currentColor" />
                            Start focus
                          </Link>
                          <button
                            aria-label={"Complete " + priority.title}
                            onClick={() => tick(priority)}
                          >
                            <Check />
                            Done
                          </button>
                          <button
                            aria-label="Reschedule priority"
                            onClick={() => show("move")}
                          >
                            <Reschedule />
                          </button>
                        </div>
                      </section>
                    ),
                    schedule: (
                      <>
                        {" "}
                        <div className="between next-head">
                          <h3>{prefs.timeline ? "Schedule" : "Up next"}</h3>
                          <div className="row">
                            <button onClick={() => go("Plan")}>
                              <CalendarDays />
                              Plan
                            </button>
                            <button
                              aria-label="Add task"
                              onClick={() => edit(blank(day))}
                            >
                              <Plus />
                            </button>
                          </div>
                        </div>
                        {left.length > 0 && (
                          <details>
                            <summary>
                              {left.length} unfinished from earlier days
                            </summary>
                            {left.map((x) => row(x, "carry"))}
                          </details>
                        )}
                        <div className="db-toggle">
                          <button
                            aria-pressed={!prefs.timeline}
                            onClick={() =>
                              update({
                                dashboard: { ...prefs, timeline: false },
                              })
                            }
                          >
                            <List />
                            List
                          </button>
                          <button
                            aria-pressed={!!prefs.timeline}
                            onClick={() =>
                              update({
                                dashboard: { ...prefs, timeline: true },
                              })
                            }
                          >
                            <ChartNoAxesGantt />
                            Timeline
                          </button>
                        </div>
                        {prefs.timeline ? (
                          <Timeline
                            day={day}
                            all={all}
                            now={moment}
                            edit={edit}
                            tick={tick}
                          />
                        ) : (
                          <div className="day-list">
                            {queue.map((x) => row(x, "queue"))}
                            {!queue.length && (
                              <button
                                className="action"
                                onClick={() => edit(blank(day))}
                              >
                                {!tasks.length ? <Sunrise /> : <Plus />}
                                {!tasks.length
                                  ? "Add your first task"
                                  : priority
                                    ? "Add another task"
                                    : "All done · Add a task"}
                              </button>
                            )}
                            {done.length > 0 && (
                              <details>
                                <summary>
                                  Completed <em>{done.length}</em>
                                  <ChevronRight />
                                </summary>
                                {done.map((x) => row(x))}
                              </details>
                            )}
                          </div>
                        )}
                      </>
                    ),
                    habits: (
                      <Habits
                        day={day}
                        habits={habits}
                        manage={() => show("habits")}
                        change={(v) => update({ habits: v })}
                      />
                    ),
                    garden: (
                      <GardenPreview
                        {...(garden ?? {
                          completed: blooms,
                          growing: s.goals.length - blooms,
                        })}
                      />
                    ),
                    upcoming: section(
                      "Events & deadlines",
                      up.slice(0, 4),
                      "up",
                    ),
                    community: <Community owner={owner} />,
                    reflection: (
                      <>
                        {" "}
                        <button
                          className="card action"
                          onClick={() => show("review")}
                        >
                          <CheckCheck />
                          Review day
                          <ChevronRight />
                        </button>
                        <button className="card action" onClick={() => write()}>
                          <NotebookPen />
                          What’s on your mind?
                          <ChevronRight />
                        </button>
                      </>
                    ),
                  }}
                />
                <button className="db-custom" onClick={() => show("layout")}>
                  <SlidersHorizontal />
                  Edit dashboard
                </button>
              </>
            ) : (
              <>
                <div className="between">
                  <button
                    aria-label="Previous week"
                    onClick={() => pick(shift(day, -7))}
                  >
                    <ChevronLeft />
                  </button>
                  <b>
                    {fmt(days[0])} – {fmt(days[6])}
                  </b>
                  <button
                    aria-label="Next week"
                    onClick={() => pick(shift(day, 7))}
                  >
                    <ChevronRight />
                  </button>
                </div>
                <div className="between">
                  <h3>Schedule</h3>
                  <button
                    className="link"
                    onClick={() =>
                      edit({ ...blank(day), event: true, time: "09:00" })
                    }
                  >
                    <CalendarPlus /> Event
                  </button>
                </div>
                <p>
                  {all.filter((x) => x.time).reduce((n, x) => n + x.minutes, 0)}{" "}
                  minutes scheduled · {open.length} tasks left
                </p>
                <div className="card">
                  {all.map((x) => row(x))}
                  <button className="link" onClick={() => edit(blank(day))}>
                    <Plus /> Schedule task
                  </button>
                </div>
                {section("Bring forward", left, "carry")}
                {section("Upcoming events & deadlines", up, "up")}
                <h3>Week in review</h3>
                {s.goals.map((g) => {
                  const count = new Set(
                    weekItems
                      .filter((x) => x.goal === g.id && x.done)
                      .map((x) => x.day),
                  ).size;
                  return count > 0 ? (
                    <Link key={g.id} className="goal-summary" href="/goals">
                      <Target />
                      {g.title} · {count} active {count === 1 ? "day" : "days"}
                    </Link>
                  ) : null;
                })}
                <div className="card pad">
                  {weekItems.filter((x) => x.done).length} of {weekItems.length}{" "}
                  tasks complete ·{" "}
                  {s.notes.filter((n) => days.includes(n.day)).length} journal
                  entries
                  <button
                    className="link"
                    onClick={() => write(undefined, true)}
                  >
                    Reflect on this week <ArrowUpRight />
                  </button>
                </div>
              </>
            )}
          </>
        )}
        {tab === "Journal" && (
          <>
            <p>
              <LockKeyhole /> Private ·{" "}
              {process.env.HF_DEMO === "true" ? "Preview only" : "Your account"}
            </p>
            <div className="journal-cover">
              <span aria-hidden="true">
                <NotebookPen />
              </span>
              <h2>What’s on your mind?</h2>
              <button onClick={() => write()}>
                <PenLine /> Write a thought
              </button>
            </div>
            {!s.notes.length ? (
              <div className="empty">
                A blank page for {fmt(day)}.
                <small>Write as much or as little as you like.</small>
              </div>
            ) : (
              <>
                <input
                  type="search"
                  placeholder="Search entries"
                  value={search}
                  onChange={(e) => Q(e.target.value)}
                />
                <div className="row">
                  {["All", fmt(day)].map((a) => (
                    <button
                      key={a}
                      className={filter === a ? "link" : ""}
                      onClick={() => F(a)}
                    >
                      {a}
                    </button>
                  ))}
                </div>
                {[
                  ...new Set(
                    s.notes
                      .filter(
                        (n) =>
                          (filter === "All" || n.day === day) &&
                          n.body.toLowerCase().includes(search.toLowerCase()),
                      )
                      .map((n) => n.day),
                  ),
                ]
                  .sort()
                  .reverse()
                  .map((d) => (
                    <div key={d}>
                      <h3>
                        {fmt(d, {
                          weekday: "short",
                          month: "long",
                          day: "numeric",
                          year: "numeric",
                        })}
                      </h3>
                      {renderEntries(
                        s.notes
                          .filter(
                            (n) =>
                              n.day === d &&
                              n.body
                                .toLowerCase()
                                .includes(search.toLowerCase()),
                          )
                          .sort((a, b) => b.stamp - a.stamp),
                      )}
                    </div>
                  ))}
                {!s.notes.some(
                  (n) =>
                    (filter === "All" || n.day === day) &&
                    n.body.toLowerCase().includes(search.toLowerCase()),
                ) && <p>No matching entries.</p>}
              </>
            )}
          </>
        )}
      </main>
      {toast && <aside role="status">{toast}</aside>}
      {sheet === "layout" && (
        <Sheet title="Customize Today" close={close}>
          <Customize
            initial={prefs}
            save={(dashboard) => {
              update({ dashboard });
              close();
            }}
          />
        </Sheet>
      )}
      {sheet === "habits" && (
        <Sheet title="Edit habits" close={close}>
          <HabitEditor
            initial={habits}
            save={(habits) => {
              update({ habits });
              close();
            }}
          />
        </Sheet>
      )}
      {sheet === "move" && priority && (
        <Sheet title="Reschedule priority" close={close}>
          <p>{priority.title}</p>
          <button
            className="primary"
            onClick={() => {
              move(priority, shift(day, 1));
              close();
            }}
          >
            Move to tomorrow
          </button>
          <button className="link" onClick={() => edit(priority)}>
            Choose date and time
          </button>
        </Sheet>
      )}
      {sheet === "device" && (
        <Sheet title="Reminders & Lock Screen" close={close}>
          {status === "Saved" ? (
            <DevicePanel id={owner} items={s.items} close={close} />
          ) : (
            <p>Save your changes before updating reminders.</p>
          )}
        </Sheet>
      )}
      {sheet === "date" && (
        <Sheet title="Choose day" close={close}>
          <input
            type="date"
            value={day}
            onChange={(e) => {
              if (e.target.value) {
                pick(e.target.value);
                F(tab === "Journal" ? fmt(e.target.value) : "All");
                close();
              }
            }}
          />
          <button
            className="link"
            onClick={() => {
              pick(today);
              F(tab === "Journal" ? fmt(today) : "All");
              close();
            }}
          >
            Back to today
          </button>
        </Sheet>
      )}
      {sheet === "review" && (
        <Sheet title={"Daily review · " + fmt(day)} close={close}>
          <p>
            {done.length} of {tasks.length} tasks finished ·{" "}
            {new Set(done.map((x) => x.goal).filter(Boolean)).size} goals with
            completed actions
          </p>
          {s.goals
            .filter((g) => done.some((t) => t.goal === g.id))
            .map((g) => (
              <Link key={g.id} className="goal-summary" href="/goals">
                <Target />
                {g.title} · {total(g.steps)}/{g.steps.length} milestones{" "}
                <ChevronRight />
              </Link>
            ))}
          {section("Accomplished", done, "review")}
          {section("Still open", open, "review")}
          {section(
            "Tomorrow’s priorities",
            s.items.filter(
              (x) => x.day === shift(day, 1) && !x.event && !x.done,
            ),
          )}
          <button
            className="link"
            onClick={() => edit({ ...blank(shift(day, 1)), star: true })}
          >
            <Plus /> Priority for tomorrow
          </button>
          {renderEntries(entries)}
          <button
            className="primary"
            onClick={() =>
              write(
                entries.find((x) => x.review),
                true,
              )
            }
          >
            <BookOpen />{" "}
            {entries.some((x) => x.review)
              ? "Edit reflection"
              : "Reflect privately"}
          </button>
        </Sheet>
      )}
      {sheet === "write" && note && (
        <Sheet
          title={fmt(note.day, {
            weekday: "long",
            month: "short",
            day: "numeric",
          })}
          close={close}
        >
          <div className="between">
            <small>
              <LockKeyhole /> Private · {error || status}
            </small>
            <button
              aria-label="Delete entry"
              onClick={() =>
                confirmDelete(() =>
                  update({ notes: s.notes.filter((n) => n.id !== note.id) }),
                )
              }
            >
              <Trash2 />
            </button>
          </div>
          <textarea
            aria-label="Journal entry"
            autoFocus
            placeholder={
              note.review && prompt === 0
                ? "What did you learn?"
                : prompts[prompt]
            }
            value={note.body}
            onChange={(e) => {
              const n = { ...note, body: e.target.value };
              N(n);
              const rest = s.notes.filter((a) => a.id !== n.id);
              if (n.body.trim()) update({ notes: [n, ...rest] });
              else if (rest.length < s.notes.length) N({ ...n, body: "" });
            }}
          />
          <div className="between">
            {!note.body && (
              <button
                className="link"
                onClick={() => P((prompt + 1) % prompts.length)}
              >
                Another prompt
              </button>
            )}
            {!note.body.trim() && s.notes.some((x) => x.id === note.id) && (
              <small>Empty draft. Use Trash to delete the saved entry.</small>
            )}
            <button className="link" onClick={close}>
              Done <Check />
            </button>
          </div>
        </Sheet>
      )}
      {sheet === "task" && (
        <Sheet
          title={(isNew ? "New " : "Edit ") + (task.event ? "event" : "task")}
          close={close}
        >
          {isNew && (
            <div className="row">
              {["Task", "Event"].map((v, i) => (
                <button
                  key={v}
                  className={task.event === !!i ? "link" : ""}
                  onClick={() =>
                    T({
                      ...task,
                      event: !!i,
                      time: i ? task.time || "09:00" : task.time,
                    })
                  }
                >
                  {v}
                </button>
              ))}
            </div>
          )}
          <input
            placeholder={task.event ? "Event name" : "What needs doing?"}
            value={task.title}
            onChange={(e) => T({ ...task, title: e.target.value })}
          />
          <div className="row">
            <label>
              Day
              <input
                type="date"
                value={task.day}
                onChange={(e) => T({ ...task, day: e.target.value })}
              />
            </label>
            <label>
              Start time
              <input
                type="time"
                value={task.time}
                onChange={(e) => T({ ...task, time: e.target.value })}
              />
            </label>
          </div>
          {task.time && (
            <label>
              Duration
              <select
                value={task.minutes}
                onChange={(e) => T({ ...task, minutes: +e.target.value })}
              >
                {[5, 10, 15, 20, 25, 30, 45, 60, 90, 120, 180, 240].map((m) => (
                  <option key={m} value={m}>
                    {m} minutes
                  </option>
                ))}
              </select>
            </label>
          )}
          {clash && <p className="red">Overlaps {clash.title}</p>}
          {!task.event && (
            <>
              <button
                className="row"
                aria-pressed={task.star}
                onClick={() => T({ ...task, star: !task.star })}
              >
                <Star className={task.star ? "gold" : ""} />
                Top priority for this day
              </button>
              <div className="row">
                <label>
                  Priority
                  <select
                    value={task.priority}
                    onChange={(e) => T({ ...task, priority: e.target.value })}
                  >
                    {["High", "Medium", "Low"].map((x) => (
                      <option key={x}>{x}</option>
                    ))}
                  </select>
                </label>
                <label>
                  Category
                  <select
                    value={task.category}
                    onChange={(e) => T({ ...task, category: e.target.value })}
                  >
                    {Object.keys(colors).map((x) => (
                      <option key={x}>{x}</option>
                    ))}
                  </select>
                </label>
              </div>
              <details>
                <summary>Steps ({task.steps.length})</summary>
                <Steps
                  steps={task.steps}
                  set={(steps) => T({ ...task, steps })}
                />
              </details>
              <details>
                <summary>Goal, deadline & repeat</summary>
                <label>
                  Linked goal
                  <select
                    value={task.goal}
                    onChange={(e) => T({ ...task, goal: e.target.value })}
                  >
                    <option value="">No goal</option>
                    {s.goals.map((x) => (
                      <option key={x.id} value={x.id}>
                        {x.title}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  Deadline
                  <input
                    type="datetime-local"
                    value={task.due}
                    onChange={(e) => T({ ...task, due: e.target.value })}
                  />
                </label>
                <label>
                  Repeat after completion
                  <select
                    value={task.repeat}
                    onChange={(e) => T({ ...task, repeat: e.target.value })}
                  >
                    <option value="">Never</option>
                    <option>Daily</option>
                    <option>Weekly</option>
                  </select>
                </label>
              </details>
            </>
          )}
          <button
            className="primary"
            disabled={
              !task.title.trim() || !task.day || (task.event && !task.time)
            }
            onClick={() => {
              replace({
                ...task,
                steps: task.steps.filter((x) => x.title.trim()),
              });
              close();
              say("Scheduled for " + fmt(task.day));
            }}
          >
            Save {task.event ? "event" : "task"}
          </button>
          {!isNew && (
            <button
              className="red"
              onClick={() =>
                confirmDelete(() =>
                  update({ items: s.items.filter((x) => x.id !== task.id) }),
                )
              }
            >
              <Trash2 /> Delete {task.event ? "event" : "task"}
            </button>
          )}
        </Sheet>
      )}
    </div>
  );
}
