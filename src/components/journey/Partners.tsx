"use client";
import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase";
import { Users, Heart } from "lucide-react";
type Pair = {
  id: string;
  mine: boolean;
  friend: string;
  title: string;
  accepted: boolean;
  finished: boolean;
  reached: number;
  total: number;
  cheer: string;
  goal: string;
};
export function usePartners(owner: string | null) {
  const [pairs, set] = useState<Pair[]>([]),
    [enabled, ready] = useState(false),
    [error, report] = useState(""),
    [busy, wait] = useState(false);
  async function act(op: string, id?: string, value?: string) {
    if (!owner) return;
    report("");
    wait(true);
    try {
      const { data, error } = await createClient().rpc("hf_partners", {
        op,
        ref: id || null,
        detail: value || null,
      });
      if (error) throw Error();
      set(data || []);
      ready(true);
      return true;
    } catch {
      if (op === "list") {
        ready(false);
        set([]);
      } else
        report(
          "Couldn’t update. Check the username and confirm you both follow each other.",
        );
      return false;
    } finally {
      wait(false);
    }
  }
  useEffect(() => {
    if (!owner) {
      set([]);
      ready(false);
      return;
    }
    const refresh = () => {
      void act("list");
    };
    refresh();
    window.addEventListener("focus", refresh);
    return () => window.removeEventListener("focus", refresh);
  }, [owner]);
  return { pairs, enabled, error, busy, act };
}
export type Partners = ReturnType<typeof usePartners>;
export function PartnerList({
  actions,
  goal,
}: {
  actions: Partners;
  goal?: string;
}) {
  const { pairs, enabled, error, busy, act } = actions;
  const [name, type] = useState("");
  if (!enabled)
    return goal ? (
      <p>
        In-app invitations aren’t connected yet. Use the share button to invite
        someone by message.
      </p>
    ) : null;
  const list = pairs.filter((p) =>
    goal ? p.mine && p.goal === goal : !p.mine,
  );
  if (!goal && !list.length) return null;
  return (
    <div className="j-tools">
      {!goal && (
        <h3>
          <Users size={18} /> Friends you support
        </h3>
      )}
      {list.map((p) => (
        <div key={p.id} className="j-preview">
          <b>@{p.friend}</b> · {p.accepted ? "Connected" : "Invitation pending"}
          {!p.mine && (
            <>
              <p>{p.title}</p>
              {p.accepted ? (
                <>
                  <b>
                    {p.finished
                      ? "Achieved"
                      : p.reached + " of " + p.total + " milestones"}
                  </b>
                  <button
                    disabled={busy}
                    onClick={() => act("cheer", p.id, "Keep going!")}
                  >
                    <Heart size={15} />
                    {p.cheer ? "Encouragement sent" : "Send encouragement"}
                  </button>
                </>
              ) : (
                <button disabled={busy} onClick={() => act("accept", p.id)}>
                  Accept
                </button>
              )}
            </>
          )}
          {p.mine && p.cheer && <p>{p.cheer}</p>}
          <button disabled={busy} onClick={() => act("remove", p.id)}>
            {p.accepted
              ? "Disconnect"
              : p.mine
                ? "Cancel invitation"
                : "Decline"}
          </button>
        </div>
      ))}
      {goal && (
        <>
          <label>
            Invite a mutual follower
            <input
              placeholder="@username"
              value={name}
              onChange={(e) => type(e.target.value)}
            />
          </label>
          <p>
            They’ll see your goal title, then milestone counts and completion
            after accepting. Disconnect anytime.
          </p>
          <button
            disabled={!name.trim() || busy}
            onClick={async () => {
              if (await act("invite", goal, name.trim().replace(/^@/, "")))
                type("");
            }}
          >
            Invite partner
          </button>
        </>
      )}
      {error && <p role="alert">{error}</p>}
    </div>
  );
}
