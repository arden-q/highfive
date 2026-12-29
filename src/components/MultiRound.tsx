"use client";
import { useState, useCallback, useEffect } from "react";
import { createClient } from "@/lib/supabase";
import { compressImageFile } from "@/lib/compressImage";
import { key, week, shift, uid } from "./daily/model";
import "./round.css";

type Round = { id: string; opens: string; ends: string };
type Entry = { member: string; targets: string[]; withdrawn: boolean };
type Proof = {
  member: string;
  slot: number;
  note: string;
  missed: boolean;
  media: string | null;
};
type Ballot = {
  voter: string;
  subject: string;
  slot: number;
  decision: string;
};
type Draft = { note: string; file?: File; missed: boolean };
type Peer = { user_id: string; display_name: string };
const stamp = (v: string | number) =>
  new Date(v).toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
const closeAt = (r: Round) => Date.parse(r.ends) + 86400000;
const blank = (): Draft => ({ note: "", missed: false });
const bucket = "hf-round-proof";
function outcome(rows: Ballot[]) {
  const yes = rows.filter((x) => x.decision === "Met").length,
    no = rows.filter((x) => x.decision === "Missed").length;
  return (
    (yes + no === 0
      ? "No decision"
      : yes === no
        ? "Tie · discuss together"
        : yes > no
          ? "Met"
          : "Missed") +
    " · " +
    yes +
    " met, " +
    no +
    " missed, " +
    (rows.length - yes - no) +
    " abstained"
  );
}
function Attachment({ path }: { path: string }) {
  const [url, show] = useState(""),
    [error, fail] = useState(false);
  return (
    <>
      {url &&
        (/\.(mov|webm|mp4)$/.test(path) ? (
          <video controls playsInline src={url} />
        ) : (
          <img alt="Goal proof" src={url} />
        ))}
      <button
        className="link"
        onClick={async () => {
          const { data, error } = await createClient()
            .storage.from(bucket)
            .createSignedUrl(path, 300);
          fail(!!error);
          show(data?.signedUrl || "");
        }}
      >
        {url ? "Renew media link" : "View attachment"}
      </button>
      {error && <p role="alert">Attachment unavailable.</p>}
    </>
  );
}
export default function MultiRound({
  code,
  me,
  people,
}: {
  code: string;
  me: string;
  people: Peer[];
}) {
  const [db] = useState(() => createClient());
  const [rounds, setRounds] = useState<Round[]>([]),
    [chosen, choose] = useState(""),
    [entries, setEntries] = useState<Entry[]>([]),
    [proofs, setProofs] = useState<Proof[]>([]),
    [votes, setVotes] = useState<Ballot[]>([]);
  const [start, setStart] = useState(week(key())[0]),
    [end, setEnd] = useState(week(key())[6]),
    [custom, customize] = useState(false);
  const [targets, edit] = useState([""]),
    [review, confirming] = useState(false),
    [drafts, change] = useState<Record<number, Draft>>({});
  const [busy, wait] = useState(true),
    [error, fail] = useState(""),
    [loadedAt, stampLoad] = useState(0);
  const r = rounds.find((x) => x.id === chosen),
    mine = entries.find((e) => e.member === me);
  const load = useCallback(
    async (id?: string) => {
      wait(true);
      fail("");
      try {
        const at = Date.now();
        const { data, error } = await db
          .from("hf_contests")
          .select("id,opens,ends")
          .eq("code", code)
          .order("opens", { ascending: false });
        if (error) throw error;
        const rid = id ?? data[0]?.id ?? "new";
        const [a, b, c] =
          rid === "new"
            ? Array(3).fill({ data: [] })
            : await Promise.all([
                db.from("hf_entries").select("*").eq("contest", rid),
                db.from("hf_evidence").select("*").eq("contest", rid),
                db.from("hf_choices").select("*").eq("contest", rid),
              ]);
        if (a.error || b.error || c.error) throw Error();
        setRounds(data);
        choose(rid);
        setEntries(a.data);
        setProofs(b.data);
        setVotes(c.data);
        stampLoad(at);
      } catch {
        fail(
          "Couldn’t load competitions. Check the connection and multi-goal database setup.",
        );
      } finally {
        wait(false);
      }
    },
    [code, db],
  );
  useEffect(() => {
    const t = setTimeout(() => void load(), 0);
    return () => clearTimeout(t);
  }, [load]);
  async function run(action: () => Promise<string | void>) {
    wait(true);
    fail("");
    try {
      const id = await action();
      await load(id || chosen);
    } catch (e) {
      fail(
        e instanceof Error && e.message.startsWith("Proof:")
          ? e.message
          : "Couldn’t save. Check the deadline and permissions, then refresh.",
      );
      wait(false);
    }
  }
  function reset(id: string) {
    if (
      (targets.some((t) => t.trim()) || Object.keys(drafts).length) &&
      !confirm("Switch rounds and discard unsaved drafts?")
    )
      return;
    edit([""]);
    confirming(false);
    change({});
    void load(id);
  }
  async function submit() {
    if (!mine) return;
    const rows = [];
    for (let i = 0; i < mine.targets.length; i++) {
      const d = drafts[i] || blank();
      let media = null;
      if (d.file && !d.missed) {
        const file = await compressImageFile(d.file);
        const ext: Record<string, string> = {
          "image/jpeg": "jpg",
          "image/webp": "webp",
          "image/png": "png",
          "video/mp4": "mp4",
          "video/webm": "webm",
          "video/quicktime": "mov",
        };
        if (!ext[file.type] || file.size > 52428800)
          throw Error(
            "Proof: choose a JPG, PNG, WebP, MOV, WebM or MP4 up to 50 MB.",
          );
        media =
          chosen +
          "/" +
          me +
          "/" +
          (i + 1) +
          "/" +
          uid() +
          "." +
          ext[file.type];
        const up = await db.storage
          .from(bucket)
          .upload(media, file, { upsert: false });
        if (up.error)
          throw Error(
            "Proof: upload failed. Check media storage settings or use written proof.",
          );
      }
      rows.push({
        contest: chosen,
        slot: i + 1,
        note: d.missed ? "" : d.note.trim(),
        missed: d.missed,
        media,
      });
    }
    const { error } = await db.from("hf_evidence").insert(rows);
    if (error) throw error;
    change({});
  }
  const open = r && loadedAt >= Date.parse(r.opens),
    ended = r && loadedAt >= Date.parse(r.ends),
    closed = r && loadedAt >= closeAt(r);
  const submitted = proofs.some((x) => x.member === me);
  const complete = mine?.targets.every(
    (_, i) => drafts[i]?.missed || drafts[i]?.file || drafts[i]?.note.trim(),
  );
  const clean = targets.map((t) => t.trim());
  const ready =
    clean.every(Boolean) &&
    new Set(clean.map((t) => t.toLowerCase())).size === clean.length;
  const windows = ["This week", "Next week", "Custom"];
  return (
    <section className="rounds" style={{ padding: "16px 0 24px" }}>
      <div className="split">
        <h2>Group competitions</h2>
        <button
          className="link"
          disabled={busy}
          onClick={() => void load(chosen || undefined)}
        >
          Refresh
        </button>
      </div>
      {error && <p role="alert">{error}</p>}
      {busy && <p role="status">Updating…</p>}
      {rounds.length > 0 && (
        <select
          aria-label="Round"
          disabled={busy}
          value={chosen}
          onChange={(e) => reset(e.target.value)}
        >
          {rounds.map((x) => (
            <option key={x.id} value={x.id}>
              {stamp(x.opens)} – {stamp(Date.parse(x.ends) - 1)}
            </option>
          ))}
          <option value="new">＋ Schedule another round</option>
        </select>
      )}
      {chosen === "new" && (
        <article>
          <h3>Choose a time period</h3>
          <div className="switches">
            {windows.map((w, i) => (
              <button
                key={w}
                aria-pressed={
                  i === 2
                    ? custom
                    : !custom && start === shift(week(key())[0], i * 7)
                }
                onClick={() => {
                  customize(i === 2);
                  if (i < 2) {
                    const d = shift(week(key())[0], 7 * i);
                    setStart(d);
                    setEnd(shift(d, 6));
                  }
                }}
              >
                {w}
              </button>
            ))}
          </div>
          <div className="dates">
            <label>
              Start date
              <input
                type="date"
                value={start}
                onChange={(e) => {
                  customize(true);
                  setStart(e.target.value);
                }}
              />
            </label>
            <label>
              End date
              <input
                type="date"
                min={start}
                value={end}
                onChange={(e) => {
                  customize(true);
                  setEnd(e.target.value);
                }}
              />
            </label>
          </div>
          <p>
            The group shares these dates in your local time zone. The deadline
            is midnight after the final day. Voting lasts another 24 hours.
          </p>
          <button
            className="primary"
            disabled={busy || !start || !end || end < start || end < key()}
            onClick={() =>
              void run(async () => {
                const { data, error } = await db
                  .from("hf_contests")
                  .insert({
                    code,
                    opens: new Date(start + "T00:00:00").toISOString(),
                    ends: new Date(shift(end, 1) + "T00:00:00").toISOString(),
                  })
                  .select("id")
                  .single();
                if (error) throw error;
                return data.id;
              })
            }
          >
            Set dates & create goals →
          </button>
        </article>
      )}
      {r && (
        <>
          <section className="banner">
            <h2>
              {closed
                ? "Results"
                : ended
                  ? "Peer voting"
                  : mine
                    ? "Proof for each goal"
                    : "Create your goals"}
            </h2>
            <p style={{ color: "white" }}>
              {stamp(r.opens)} – {stamp(Date.parse(r.ends) - 1)}
            </p>
            <span>Voting closes {stamp(closeAt(r))}</span>
          </section>
          {!mine && !ended && (
            <>
              <div className="split">
                <h3>{review ? "Review goals" : "My goals"}</h3>
                {!review && (
                  <button
                    className="link"
                    onClick={() => edit([...targets, ""])}
                  >
                    ＋ Add goal
                  </button>
                )}
              </div>
              {targets.map((t, i) => (
                <article className="edit" key={i}>
                  <b>{i + 1}</b>
                  {review ? (
                    <span>{t}</span>
                  ) : (
                    <>
                      <textarea
                        aria-label={"Goal " + (i + 1)}
                        value={t}
                        maxLength={400}
                        placeholder="What will you do, and how often?"
                        onChange={(e) =>
                          edit(
                            targets.map((v, j) =>
                              i === j ? e.target.value : v,
                            ),
                          )
                        }
                      />
                      {targets.length > 1 && (
                        <button
                          aria-label={"Remove goal " + (i + 1)}
                          onClick={() =>
                            edit(targets.filter((_, j) => j !== i))
                          }
                        >
                          ×
                        </button>
                      )}
                    </>
                  )}
                </article>
              ))}
              <p>
                Use distinct goals. Locking shares them with the group and
                prevents edits. You can withdraw before the deadline.
              </p>
              {review ? (
                <>
                  <button
                    className="primary"
                    disabled={busy || !ready}
                    onClick={() =>
                      void run(async () => {
                        const { error } = await db
                          .from("hf_entries")
                          .insert({ contest: chosen, targets: clean });
                        if (error) throw error;
                        edit([""]);
                        confirming(false);
                      })
                    }
                  >
                    Lock my goals
                  </button>
                  <button
                    className="link"
                    disabled={busy}
                    onClick={() => confirming(false)}
                  >
                    Edit goals
                  </button>
                </>
              ) : (
                <button
                  className="primary"
                  disabled={!ready || busy}
                  onClick={() => confirming(true)}
                >
                  Review commitments →
                </button>
              )}
            </>
          )}
          {mine?.withdrawn && <p>Withdrawn · no result</p>}
          {mine && !mine.withdrawn && !ended && (
            <>
              {!open && <p>Refresh when the round starts to submit proof.</p>}
              {submitted ? (
                <p>Your proof has been submitted.</p>
              ) : (
                open && (
                  <>
                    <p>
                      Describe each effort, attach media, or mark it missed.
                      Submissions are final and visible to active participants.
                    </p>
                    {mine.targets.map((t, i) => {
                      const d = drafts[i] || blank();
                      function update(x: Partial<Draft>) {
                        change({ ...drafts, [i]: { ...d, ...x } });
                      }
                      return (
                        <article key={i}>
                          <h3>
                            {i + 1}. {t}
                          </h3>
                          {!d.missed && (
                            <>
                              <textarea
                                aria-label={"Proof for goal " + (i + 1)}
                                maxLength={1600}
                                value={d.note}
                                placeholder="What did you do?"
                                onChange={(e) =>
                                  update({ note: e.target.value })
                                }
                              />
                              <label className="attach">
                                {d.file?.name || "＋ Photo or video"}
                                <input
                                  type="file"
                                  accept="image/jpeg,image/png,image/webp,video/quicktime,video/mp4,video/webm"
                                  onChange={(e) =>
                                    update({ file: e.target.files?.[0] })
                                  }
                                />
                              </label>
                              {d.file && (
                                <button
                                  className="link"
                                  onClick={() => update({ file: undefined })}
                                >
                                  Remove file
                                </button>
                              )}
                            </>
                          )}
                          <label className="entry">
                            <input
                              type="checkbox"
                              checked={d.missed}
                              onChange={(e) =>
                                update({ missed: e.target.checked })
                              }
                            />
                            I missed this goal
                          </label>
                        </article>
                      );
                    })}
                    <button
                      className="primary"
                      disabled={busy || !complete}
                      onClick={() => {
                        if (
                          confirm("Submit proof for every goal? This is final.")
                        )
                          void run(submit);
                      }}
                    >
                      Submit all proof
                    </button>
                  </>
                )
              )}
              <button
                className="link"
                disabled={busy}
                onClick={() => {
                  if (confirm("Withdraw from this round permanently?"))
                    void run(async () => {
                      const { error } = await db
                        .from("hf_entries")
                        .update({ withdrawn: true })
                        .eq("contest", chosen)
                        .eq("member", me)
                        .select()
                        .single();
                      if (error) throw error;
                      change({});
                    });
                }}
              >
                Withdraw without a result
              </button>
            </>
          )}
          {ended && !closed && (
            <p>
              Votes are final. Judge each commitment separately. Other
              participants can access ballots only after close.
            </p>
          )}
          {entries
            .filter((e) => !e.withdrawn)
            .map((e) => {
              const active = mine && !mine.withdrawn;
              const items = e.targets.map((target, i) => {
                const proof = proofs.find(
                  (x) => x.member === e.member && x.slot === i + 1,
                );
                const rows = votes.filter(
                  (v) => v.subject === e.member && v.slot === i + 1,
                );
                const voted = rows.find((v) => v.voter === me);
                const result = !proof
                  ? "No proof"
                  : proof.missed
                    ? "Marked missed"
                    : outcome(rows);
                return { target, proof, rows, voted, result };
              });
              return (
                <article key={e.member}>
                  <h3>
                    {e.member === me
                      ? "You"
                      : people.find((x) => x.user_id === e.member)
                          ?.display_name || "Group member"}
                    {closed && active
                      ? " · " +
                        items.filter((x) => x.result.startsWith("Met")).length +
                        " of " +
                        items.length +
                        " goals met"
                      : ""}
                  </h3>
                  {items.map(({ target, proof, voted, result }, i) => (
                    <div className="space-y-2" key={i}>
                      <strong>
                        {i + 1}. {target}
                      </strong>
                      {active && (
                        <>
                          {proof?.media && (
                            <Attachment key={proof.media} path={proof.media} />
                          )}
                          <p>
                            {proof?.missed
                              ? "Marked missed"
                              : (proof?.note ?? "No proof submitted")}
                          </p>
                          {closed ? (
                            <strong>{result}</strong>
                          ) : (
                            ended &&
                            proof &&
                            !proof.missed &&
                            e.member !== me &&
                            (voted ? (
                              <p>Your vote · {voted.decision}</p>
                            ) : (
                              <div className="switches">
                                {["Met", "Missed", "Abstain"].map(
                                  (decision) => (
                                    <button
                                      disabled={busy}
                                      key={decision}
                                      onClick={() => {
                                        if (
                                          confirm(
                                            "Cast final vote — " +
                                              decision +
                                              "?",
                                          )
                                        )
                                          void run(async () => {
                                            const { error } = await db
                                              .from("hf_choices")
                                              .insert({
                                                contest: chosen,
                                                subject: e.member,
                                                slot: i + 1,
                                                decision,
                                              });
                                            if (error) throw error;
                                          });
                                      }}
                                    >
                                      {decision}
                                    </button>
                                  ),
                                )}
                              </div>
                            ))
                          )}
                        </>
                      )}
                    </div>
                  ))}
                </article>
              );
            })}
          <p>Refresh when a deadline passes or another member submits proof.</p>
        </>
      )}
    </section>
  );
}
