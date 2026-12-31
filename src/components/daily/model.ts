export type Step = { title: string; done: boolean };
export type Item = {
  id: string;
  title: string;
  day: string;
  time: string;
  minutes: number;
  due: string;
  category: string;
  goal: string;
  priority: string;
  star: boolean;
  done: boolean;
  event: boolean;
  steps: Step[];
  repeat: string;
  origin?: string;
};
export type Goal = {
  completed?: boolean;
  checkins?: string[];
  id: string;
  title: string;
  steps: Step[];
  weekly: number;
};
export type Entry = {
  id: string;
  day: string;
  body: string;
  stamp: number;
  review: boolean;
};
export type Habit = { id: string; title: string; icon: string; days: string[] };
export type Layout = {
  order: string[];
  hidden: string[];
  focusTarget: number;
  timeline?: boolean;
};
export type State = {
  dashboard?: Layout;
  habits?: Habit[];
  keepsakes?: Record<string, import("../journey/plans").Keepsake>;
  items: Item[];
  goals: Goal[];
  notes: Entry[];
  light: boolean;
};
export const uid = () =>
  "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
    const n = crypto.getRandomValues(new Uint8Array(1))[0] & 15;
    return (c === "x" ? n : (n & 3) | 8).toString(16);
  });
export const key = (d = new Date()) =>
  [
    d.getFullYear(),
    String(d.getMonth() + 1).padStart(2, "0"),
    String(d.getDate()).padStart(2, "0"),
  ].join("-");
export const date = (day: string) => new Date(day + "T12:00:00");
export function shift(day: string, n: number) {
  let d = date(day);
  d.setDate(d.getDate() + n);
  return key(d);
}
export function week(day: string) {
  return Array.from({ length: 7 }, (_, i) =>
    shift(day, i - ((date(day).getDay() + 6) % 7)),
  );
}
export const fmt = (
  day: string,
  o: Intl.DateTimeFormatOptions = { month: "short", day: "numeric" },
) => date(day).toLocaleDateString("en-US", o);
export const clock = (time: string) =>
  time
    ? new Date("2000-01-01T" + time).toLocaleTimeString("en-US", {
        hour: "numeric",
        minute: "2-digit",
      })
    : "Anytime";
export const blank = (day: string): Item => ({
  day,
  title: "",
  id: uid(),
  time: "",
  minutes: 30,
  due: "",
  category: "Personal",
  goal: "",
  priority: "Medium",
  star: false,
  done: false,
  event: false,
  steps: [],
  repeat: "",
});
export function initial(d: string, demo: boolean): State {
  const state: State = { items: [], goals: [], notes: [], light: false };
  if (!demo) return state;
  state.goals = [
    {
      id: uid(),
      title: "Run a 10K",
      steps: [
        { title: "Run 3 km", done: true },
        { title: "Run 5 km without stopping", done: false },
      ],
      weekly: 3,
    },
    {
      id: uid(),
      title: "Build my portfolio",
      steps: [
        { title: "Choose three projects", done: true },
        { title: "Publish first case study", done: false },
      ],
      weekly: 4,
    },
  ];
  function add(
    title: string,
    time: string,
    category: string,
    extra: Partial<Item>,
  ) {
    state.items.push({ ...blank(d), title, time, category, ...extra });
  }
  add("Finish design presentation", "10:00", "Projects", {
    priority: "High",
    star: true,
    minutes: 60,
    goal: state.goals[1].id,
    steps: [
      { title: "Choose visuals", done: true },
      { title: "Write closing slide", done: false },
      { title: "Rehearse", done: false },
    ],
  });
  add("Study for biology quiz", "14:00", "School", {
    star: true,
    due: shift(d, 1) + "T09:00",
    minutes: 45,
  });
  add("Easy 3 km run", "17:30", "Health", { goal: state.goals[0].id });
  add("Pick up groceries", "", "Personal", { priority: "Low" });
  add("Morning stretch", "07:30", "Health", { done: true, minutes: 15 });
  add("Outline case study", "08:30", "Projects", {
    done: true,
    goal: state.goals[1].id,
  });
  add("Study group", "16:00", "School", { event: true, minutes: 60 });
  return state;
}
export const total = (s: Step[]) => s.filter((x) => x.done).length;
export function toggle(items: Item[], id: string) {
  const t = items.find((i) => i.id === id)!;
  let next = items.map((i) => (i.id === id ? { ...t, done: !t.done } : i));
  if (!t.done && t.repeat && !items.some((i) => i.origin === id))
    next.push({
      ...t,
      id: uid(),
      origin: id,
      day: shift(t.day, t.repeat === "Daily" ? 1 : 7),
      due: "",
      star: false,
      steps: t.steps.map((s) => ({ ...s, done: false })),
    });
  return next;
}
export function conflict(t: Item, items: Item[]) {
  const start = (x: Item) =>
    Number(x.time.slice(0, 2)) * 60 + Number(x.time.slice(3));
  return (
    t.time &&
    items.find(
      (x) =>
        x.id !== t.id &&
        x.day === t.day &&
        x.time &&
        start(x) < start(t) + t.minutes &&
        start(t) < start(x) + x.minutes,
    )
  );
}
