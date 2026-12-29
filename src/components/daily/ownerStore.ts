import { initial, key, type Entry, type State } from "./model";
// Optional existing-app integration. Supply the current user's authenticated Supabase RPC wrapper.
type Call = (
  name: string,
  args?: Record<string, unknown>,
) => PromiseLike<{ error: unknown; data: unknown }>;
export async function ownerStore(rpc: Call, userId: string) {
  const { data, error } = await rpc("hf_read_daily");
  if (error || !data) throw Error("Unable to load private planner");
  const payload = data as {
    owner: string;
    revision: number;
    notes: Entry[];
    plan: Omit<State, "notes"> | null;
  };
  if (!userId || payload.owner !== userId || !Array.isArray(payload.notes))
    throw Error("Session mismatch");
  let revision = payload.revision;
  let last = payload.notes;
  const start = { ...(payload.plan ?? initial(key(), false)), notes: last };
  if (!Array.isArray(start.items) || !Array.isArray(start.goals))
    throw Error("Unexpected planner format");
  return {
    initial: start,
    remote: true,
    async save({ notes, ...plan }: State) {
      const prior = new Map(last.map((n) => [n.id, n]));
      const current = new Set(notes.map((n) => n.id));
      const changed = notes.filter((n) => prior.get(n.id) !== n);
      const removed = last.filter((n) => !current.has(n.id)).map((n) => n.id);
      const result = await rpc("hf_save_daily", {
        expected_owner: userId,
        expected_revision: revision,
        plan_data: plan,
        changed_entries: changed,
        removed_entries: removed,
      });
      if (result.error || result.data !== revision + 1)
        throw Error("Private save failed or conflicting version");
      revision++;
      last = notes;
    },
  };
}
