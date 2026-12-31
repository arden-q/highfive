// In-memory preview only. Loaded by the demo alias, never a source for signed-in users.
import { initial, key, uid, type State } from "@/components/daily/model";
let sample = initial(key(), process.env.HF_DEMO === "true");
let revision = 0;
type Row = Record<string, unknown>;
const tables: Record<string, Row[]> = {
  goals: sample.goals.map((g) => ({
    id: g.id,
    title: g.title,
    user_id: "demo",
    category: g.title.includes("Run") ? "Fitness" : "Career",
    weekly_commitment: g.weekly,
    goal_type: "personal",
    is_completed: false,
  })),
  goal_milestones: sample.goals.flatMap((g) =>
    g.steps.map((s, position) => ({
      id: uid(),
      user_id: "demo",
      goal_id: g.id,
      title: s.title,
      status: s.done ? "completed" : "not_started",
      position,
    })),
  ),
  goal_notes: [],
  goal_checkins: [],
  goal_proofs: [],
  feed_posts: [],
};
if (process.env.HF_DEMO === "true") {
  const names = [
    "Sam Rivera",
    "Nora Kim",
    "Leo Park",
    "Alex Morgan",
    "Mia Cruz",
  ];
  tables.profiles = names.map((display_name, i) => ({
    display_name,
    id: i ? "friend" + i : "demo",
    username: display_name.split(" ")[0].toLowerCase(),
  }));
  tables.follows = tables.profiles
    .slice(1)
    .map((p) => ({ follower_id: "demo", following_id: p.id }));
  tables.feed_posts = [
    "Completed competition goal: My first 10K",
    "Finally played through the chorus without stopping. Any tips for changing chords faster?",
    "Completed competition goal: Read four books this month",
    "Three early mornings this week. Leaving my shoes by the door helped.",
  ].map((content, i) => ({
    content,
    user_id: "friend" + (i + 1),
    goal_id: i % 2 ? null : "win" + i,
    id: "post" + i,
    created_at: new Date(
      Date.now() - [800, 3800, 7800, 12000][i] * 1000,
    ).toISOString(),
  }));
  tables.post_comments = [
    {
      id: "one",
      post_id: "post0",
      user_id: "friend2",
      content: "You made that last hill look easy!",
      created_at: new Date().toISOString(),
    },
  ];
  tables.post_highfives = ["friend2", "friend3", "friend4"].map((user_id) => ({
    post_id: "post0",
    user_id,
  }));
  tables.blocked_users = [];
  tables.content_reports = [];
}
export function readSample(): State {
  return {
    ...sample,
    goals: tables.goals
      .filter((g) => g.goal_type === "personal")
      .map((g) => ({
        id: String(g.id),
        title: String(g.title),
        completed: Boolean(g.is_completed),
        checkins: tables.goal_checkins
          .filter((c) => c.goal_id === g.id)
          .map((c) => String(c.checkin_date)),
        weekly: Number(g.weekly_commitment),
        steps: tables.goal_milestones
          .filter((m) => m.goal_id === g.id)
          .map((m) => ({
            title: String(m.title),
            done: m.status === "completed",
          })),
      })),
  };
}
export function writeSample(s: State) {
  sample = s;
  revision++;
}
const previews = new Map<string, string>();
export const previewDB = {
  storage: {
    from: () => ({
      async upload(path: string, file: File) {
        previews.set(path, URL.createObjectURL(file));
        return { error: null };
      },
      async createSignedUrl(path: string) {
        return { data: { signedUrl: previews.get(path) } };
      },
      async remove(paths: string[]) {
        for (const path of paths) {
          URL.revokeObjectURL(previews.get(path) || "");
          previews.delete(path);
        }
        return { error: null };
      },
    }),
  },
  auth: {
    getUser: async () => ({ data: { user: { id: "demo" } } }),
    getSession: async () => ({ data: { session: null } }),
  },
  async rpc(name: string, args: Record<string, unknown>) {
    if (name !== "hf_save_daily" || args.expected_revision !== revision)
      return { error: true };
    writeSample({
      ...sample,
      ...(args.plan_data as State),
      notes: sample.notes,
    });
    return { data: revision };
  },
  from(name: string) {
    const data = tables[name] || [];
    let rows = data.slice(),
      single = false,
      op = "read",
      values: Row[] = [];
    const query = {
      select() {
        return query;
      },
      in(k: string, ids: unknown[]) {
        rows = rows.filter((r) => ids.includes(r[k]));
        return query;
      },
      limit(n: number) {
        rows = rows.slice(0, n);
        return query;
      },
      order() {
        return query;
      },
      eq(k: string, v: unknown) {
        rows = rows.filter((r) => r[k] === v);
        return query;
      },
      insert(v: Row | Row[]) {
        op = "insert";
        values = Array.isArray(v) ? v : [v];
        return query;
      },
      update(v: Row) {
        op = "update";
        values = [v];
        return query;
      },
      delete() {
        op = "delete";
        return query;
      },
      single() {
        single = true;
        return query;
      },
      maybeSingle() {
        single = true;
        return query;
      },
      then(resolve: (v: unknown) => void) {
        if (name === "hf_daily_plans")
          return resolve({ data: { plan: sample, revision } });
        if (op === "insert") {
          rows = values.map((v) => ({
            id: uid(),
            created_at: new Date().toISOString(),
            ...v,
          }));
          data.unshift(...rows);
        }
        if (op === "delete")
          tables[name] = data.filter((r) => !rows.includes(r));
        if (op === "update") rows.forEach((r) => Object.assign(r, values[0]));
        resolve({ data: structuredClone(single ? rows[0] || null : rows) });
      },
    };
    return query;
  },
};
