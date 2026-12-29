"use client";
import { useCallback, useEffect, useState } from "react";
import { createClient } from "@/lib/supabase";

type Round = { opens: string; ends: string; closes: string };
type Pledge = {
  member: string;
  commitment: string;
  evidence: string | null;
  withdrawn: boolean;
};
type Ballot = { subject: string; voter: string; decision: string };
const field = "w-full rounded-xl bg-hf-surface p-3 text-base text-hf-text";
const action =
  "rounded-xl bg-hf-surface px-3 py-3 text-sm font-semibold text-hf-primary disabled:opacity-50";
const stamp = (value: string) =>
  new Date(value).toLocaleString([], {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
function result(votes: Ballot[]) {
  const yes = votes.filter((v) => v.decision === "met").length,
    no = votes.filter((v) => v.decision === "missed").length;
  return (
    (yes + no === 0
      ? "No decision"
      : yes === no
        ? "Tied · discuss together"
        : yes > no
          ? "Commitment met"
          : "Commitment not met") +
    " · " +
    yes +
    " met, " +
    no +
    " missed, " +
    (votes.length - yes - no) +
    " abstained"
  );
}
export default function PeerReview({
  code,
  me,
  people,
}: {
  code: string;
  me: string;
  people: { user_id: string; display_name: string }[];
}) {
  const [db] = useState(() => createClient());
  const [loadedAt, setLoadedAt] = useState(0);
  const [round, setRound] = useState<Round | null>(null),
    [list, peopleSet] = useState<Pledge[]>([]),
    [votes, voteSet] = useState<Ballot[]>([]);
  const [promise, commit] = useState(""),
    [proof, record] = useState("");
  const [state, status] = useState("Loading…"),
    [now, tick] = useState(() => Date.now());
  const load = useCallback(async () => {
    try {
      const requestedAt = Date.now();
      const [r, p, v] = await Promise.all([
        db.from("hf_rounds").select("*").eq("code", code).maybeSingle(),
        db.from("hf_pledges").select("*").eq("code", code),
        db.from("hf_ballots").select("*").eq("code", code),
      ]);
      if (r.error || p.error || v.error) throw Error();
      setLoadedAt(requestedAt);
      setRound(r.data);
      peopleSet(p.data);
      voteSet(v.data);
      record(p.data.find((x) => x.member === me)?.evidence || "");
      tick(Date.now());
      status("");
    } catch {
      status("Review unavailable. Check your connection and review setup.");
    }
  }, [code, db, me]);
  useEffect(() => {
    const t = setTimeout(() => void load(), 0);
    const clock = setInterval(() => tick(Date.now()), 15000);
    return () => {
      clearTimeout(t);
      clearInterval(clock);
    };
  }, [load]);
  async function change(request: PromiseLike<{ error: unknown }>) {
    status("Saving…");
    try {
      const { error } = await request;
      if (error) throw Error();
      await load();
    } catch {
      status("Could not save. Check the deadline and refresh.");
    }
  }
  const mine = list.find((x) => x.member === me);
  const phase = !round
    ? "setup"
    : now < Date.parse(round.opens)
      ? "review"
      : now < Date.parse(round.ends)
        ? "work"
        : now < Date.parse(round.closes)
          ? "vote"
          : "closed";
  const busy = state === "Saving…" || state === "Loading…";
  if (!round) return null;
  return (
    <details className="mt-5 border-t border-hf-border pt-4 text-sm">
      <summary className="cursor-pointer font-semibold text-hf-primary">
        Original single-goal round
      </summary>
      <div className="mt-3 space-y-3">
        <p className="text-hf-secondary">
          Review each person against their own promise. A brief description of
          effort is enough. Never include private journal text.
        </p>
        {state && <p role="status">{state}</p>}
        {round && (
          <>
            <p>
              Start {stamp(round.opens)} · Proof due {stamp(round.ends)} ·
              Voting closes {stamp(round.closes)}
            </p>
            {phase === "review" && !mine && (
              <>
                <textarea
                  className={field}
                  placeholder="What will you do, how often, and what will count as proof?"
                  maxLength={600}
                  value={promise}
                  onChange={(e) => commit(e.target.value)}
                />
                <button
                  className={action}
                  disabled={!promise.trim() || busy}
                  onClick={() => {
                    if (
                      confirm(
                        "Share and lock this commitment with the group?\n\n" +
                          promise,
                      )
                    )
                      void change(
                        db
                          .from("hf_pledges")
                          .insert({ code, commitment: promise.trim() }),
                      );
                  }}
                >
                  Review & lock commitment
                </button>
              </>
            )}
            {mine && !mine.withdrawn && phase === "work" && (
              <>
                <textarea
                  maxLength={1200}
                  className={field}
                  placeholder="What did you do? Describe your effort for the group."
                  value={proof}
                  onChange={(e) => record(e.target.value)}
                />
                <button
                  className={action}
                  disabled={!proof.trim() || busy}
                  onClick={() =>
                    void change(
                      db
                        .from("hf_pledges")
                        .update({ evidence: proof.trim() })
                        .eq("code", code)
                        .eq("member", me)
                        .select()
                        .single(),
                    )
                  }
                >
                  Share effort with group
                </button>
              </>
            )}
            {mine && !mine.withdrawn && ["review", "work"].includes(phase) && (
              <button
                className={action}
                disabled={busy}
                onClick={() => {
                  if (
                    confirm(
                      "Withdraw from this review? You will be excluded from voting and results. Your original promise stays visible. This cannot be undone.",
                    )
                  )
                    void change(
                      db
                        .from("hf_pledges")
                        .update({ withdrawn: true, evidence: null })
                        .eq("code", code)
                        .eq("member", me)
                        .select()
                        .single(),
                    );
                }}
              >
                Withdraw without a result
              </button>
            )}
            {phase === "vote" && (
              <p>
                Votes are final. Other participants can access ballots only
                after close. Abstentions do not affect the majority.
              </p>
            )}
            {list.map((x) => {
              const ballots = votes.filter((v) => v.subject === x.member);
              return (
                <div
                  key={x.member}
                  className="space-y-2 rounded-2xl border border-hf-border p-4 break-words"
                >
                  <strong>
                    {x.member === me
                      ? "You"
                      : people.find((y) => y.user_id === x.member)
                          ?.display_name || "Group member"}
                  </strong>
                  <p>{x.commitment}</p>
                  {x.withdrawn ? (
                    <p>Withdrawn</p>
                  ) : (
                    <>
                      <p className="text-hf-secondary">
                        {x.evidence || "No written proof yet"}
                      </p>
                      {phase === "vote" &&
                        mine &&
                        !mine.withdrawn &&
                        x.member !== me &&
                        (ballots.some((b) => b.voter === me) ? (
                          <p>Vote recorded</p>
                        ) : (
                          <div className="flex flex-wrap gap-2">
                            {["met", "missed", "abstain"].map((decision) => (
                              <button
                                key={decision}
                                className={action}
                                disabled={busy}
                                onClick={() => {
                                  if (
                                    confirm(
                                      "Submit final vote — " + decision + "?",
                                    )
                                  )
                                    void change(
                                      db.from("hf_ballots").insert({
                                        code,
                                        subject: x.member,
                                        decision,
                                      }),
                                    );
                                }}
                              >
                                {decision}
                              </button>
                            ))}
                          </div>
                        ))}
                      {phase === "closed" && mine && !mine.withdrawn && (
                        <p>
                          {loadedAt >= Date.parse(round.closes)
                            ? result(ballots)
                            : "Voting closed. Refresh review for results."}
                        </p>
                      )}
                    </>
                  )}
                </div>
              );
            })}
          </>
        )}
        <button disabled={busy} className={action} onClick={() => void load()}>
          Refresh review
        </button>
      </div>
    </details>
  );
}
