import type { MeasurementType, Goal } from "@/types/goals";
import { blank, key, shift, date, type Item } from "../daily/model";

export type Template = {
  title: string;
  category: string;
  kind: MeasurementType;
  weeks: number;
  weekly: number;
  milestones: string[];
  actions: string[];
};
function plan(
  title: string,
  category: string,
  kind: MeasurementType,
  weeks: number,
  weekly: number,
  milestones: string[],
  actions: string[],
): Template {
  return { title, category, kind, weeks, weekly, milestones, actions };
}
export const templates = [
  plan(
    "Read 12 books this year",
    "Hobbies",
    "reading",
    52,
    4,
    ["Finish book one", "Read six books", "Finish all twelve"],
    [
      "Choose a book and read ten pages",
      "Read for 20 minutes",
      "Finish the next chapter",
      "Write down one idea to keep",
    ],
  ),
  plan(
    "Build a workout routine",
    "Fitness",
    "fitness",
    6,
    3,
    ["Choose a routine", "Keep a two-week schedule", "Complete six weeks"],
    [
      "Pick a familiar activity",
      "Set aside a short workout",
      "Review the week and plan the next one",
    ],
  ),
  plan(
    "Improve my grades",
    "School",
    "studying",
    8,
    3,
    [
      "Choose a target grade",
      "Review two assignments",
      "Compare my next result",
    ],
    [
      "List topics I find difficult",
      "Practice five questions",
      "Ask for feedback on one answer",
    ],
  ),
  plan(
    "Cut my screen time",
    "Personal",
    "milestones",
    4,
    3,
    [
      "Record a baseline",
      "Try a phone-free evening",
      "Compare weekly averages",
    ],
    [
      "Check my screen time report",
      "Turn off one distracting alert",
      "Leave my phone away during dinner",
    ],
  ),
  plan(
    "Save $1,000",
    "Personal",
    "milestones",
    20,
    2,
    ["Save $100", "Reach $500", "Reach $1,000"],
    ["Review this week’s expenses", "Choose an amount to set aside"],
  ),
  plan(
    "Learn a song on guitar",
    "Hobbies",
    "learning",
    6,
    3,
    ["Learn the chords", "Play the verse", "Record the whole song"],
    [
      "Choose a song and find the chords",
      "Practice the first two transitions",
      "Play the verse slowly",
    ],
  ),
  plan(
    "Learn a new skill",
    "Career",
    "learning",
    4,
    3,
    [
      "Finish an introductory lesson",
      "Build a small project",
      "Show someone the result",
    ],
    [
      "Choose one beginner lesson",
      "Practice one technique",
      "Make a first example",
    ],
  ),
  plan(
    "Build a morning routine",
    "Health",
    "milestones",
    4,
    5,
    ["Design a simple routine", "Try five mornings", "Review after four weeks"],
    [
      "Choose a five-minute morning habit",
      "Prepare the night before",
      "Try the routine",
      "Remove one obstacle",
      "Review what worked",
    ],
  ),
  plan(
    "Run my first 10K",
    "Fitness",
    "fitness",
    12,
    3,
    ["Complete 3 km", "Complete 5 km", "Complete 7 km", "Finish a 10K"],
    [
      "Choose a route and a target date",
      "Schedule an easy session",
      "Review how the session felt",
    ],
  ),
  plan(
    "Score 1500 on the SAT",
    "School",
    "studying",
    12,
    4,
    [
      "Take a diagnostic test",
      "Improve my weakest section",
      "Reach 1500 in practice",
      "Reach 1500 on test day",
    ],
    [
      "Complete 20 SAT math questions",
      "Review incorrect answers",
      "Practice reading comprehension",
      "Take a timed practice test",
    ],
  ),
];
export function starter(title: string) {
  const topics = [
    /\b(read|books?|novels?)\b/i,
    /workout|exercise|fitness|gym/i,
    /grades?|homework|exam|study/i,
    /screen time|less scrolling|phone use/i,
    /sav(e|ing)|budget/i,
    /guitar|chords/i,
    /learn|skill/i,
    /morning|wake up/i,
    /10\s?k\b/i,
    /\bsat\b/i,
  ];
  const match =
    templates.find((t) => t.title === title) ||
    templates[
      [9, 8, 5, 3, 4, 7, 2, 1, 0, 6].find((i) => topics[i].test(title)) ?? -1
    ];
  if (match === templates[4] && title !== match.title)
    return {
      ...match,
      milestones: [
        "Set a savings target",
        "Reach halfway",
        "Meet my savings target",
      ],
    };
  if (match === templates[0] && title !== match.title)
    return {
      ...match,
      milestones: [
        "Choose what to read",
        "Reach the halfway mark",
        "Finish my reading list",
      ],
    };
  if (match === templates[9] && title !== match.title)
    return {
      ...match,
      milestones: [
        "Take a practice test",
        "Improve my weakest section",
        "Reach my target score",
      ],
    };
  return (
    match ||
    plan(
      title,
      "Personal",
      "milestones",
      4,
      3,
      [
        "Set a measurable target",
        "Complete a first attempt",
        "Compare my result with the target",
      ],
      [
        "Write down my starting point for " + title,
        "Spend 15 minutes on the first step",
        "Review my first attempt and choose one improvement",
      ],
    )
  );
}
export function monthly(day: string) {
  const idx =
    (date(day).getMonth() + date(day).getFullYear() * 12) % templates.length;
  const t = templates[idx];
  const remaining =
    new Date(date(day).getFullYear(), date(day).getMonth() + 1, 0).getDate() -
    date(day).getDate();
  return {
    ...t,
    title: t.milestones[0],
    milestones: [t.actions[0], t.milestones[0]],
    actions: t.actions.slice(0, 2),
    end: shift(day, remaining),
  };
}
export type Action = { title: string; day: string };
export function schedule(
  actions: string[],
  preferred: string[],
  sessions: number,
  day = key(),
): Action[] {
  const available = Array.from({ length: 7 }, (_, i) => shift(day, i));
  const days = preferred.length
    ? available.filter((d) =>
        preferred.includes(
          ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"][date(d).getDay()],
        ),
      )
    : available;
  const n = Math.max(1, Math.min(actions.length, sessions || 3, days.length));
  return actions.slice(0, n).map((title, i) => ({
    title,
    day: days[Math.floor((i * days.length) / n)],
  }));
}
export function addActions(
  items: Item[],
  goal: Goal,
  actions: Action[],
  minutes = 25,
) {
  const result = [...items];
  for (const a of actions) {
    const title = a.title.trim();
    if (
      !a.day ||
      !title ||
      result.some(
        (x) =>
          x.goal === goal.id &&
          x.day === a.day &&
          x.title.trim().toLowerCase() === title.toLowerCase(),
      )
    )
      continue;
    result.push({
      ...blank(a.day),
      title,
      category: goal.category || "Personal",
      minutes,
      goal: goal.id,
    });
  }
  return result;
}
export type Keepsake = {
  reward?: string;
  letter?: string;
  before?: string;
  after?: string;
  lesson?: string;
  startPhoto?: string;
  finishPhoto?: string;
  claimed?: boolean;
};
export function recover(
  items: Item[],
  id: string,
  first: string,
  today: string,
  days: number,
) {
  let i = 0;
  return items
    .slice()
    .sort((a, b) => a.day.localeCompare(b.day))
    .map((x) =>
      x.goal === id && !x.done && !x.event && x.day < today
        ? {
            ...x,
            day: shift(first, Math.floor((i++ * 7) / days)),
            time: "",
            star: false,
          }
        : x,
    );
}
export function parsePlan(raw: string) {
  const parsed = JSON.parse(
    raw.replace(/^\s*```(?:json)?/i, "").replace(/```\s*$/, ""),
  );
  function list(v: unknown): string[] {
    if (
      !Array.isArray(v) ||
      v.length < 1 ||
      v.length > 7 ||
      !v.every((x) => typeof x === "string" && x.trim() && x.length <= 150)
    )
      throw Error("Invalid plan");
    return v.map((x) => x.trim());
  }
  return { actions: list(parsed.actions), milestones: list(parsed.milestones) };
}
