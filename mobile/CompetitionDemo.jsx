import HighfiveLogo from "@/components/HighfiveLogo";
import React, { useState } from "react";
import "@/components/round.css";
export default function CompetitionDemo() {
  const day = (date, n = 0) => {
    const d = new Date(date + "T12:00:00Z");
    d.setUTCDate(d.getUTCDate() + n);
    return d.toISOString().slice(0, 10);
  };
  const monday = (n = 0) => {
    const d = new Date();
    d.setMinutes(d.getMinutes() - d.getTimezoneOffset());
    return day(d.toISOString().slice(0, 10), n - ((d.getUTCDay() + 6) % 7));
  };
  const label = (d) =>
    new Date(d + "T12:00:00").toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
      year: "numeric",
    });
  const peers = [
    [
      "Maya",
      "Run three times",
      "I ran 3 km on Monday, Wednesday and Saturday.",
      "Met",
    ],
    [
      "Maya",
      "Stretch after each run",
      "I stretched after two of the three runs.",
      "Missed",
    ],
    [
      "Leo",
      "Practice piano for 20 minutes",
      "I played scales for 25 minutes and recorded my last five.",
      "Met",
    ],
    [
      "Leo",
      "Learn a new piece",
      "I worked on the opening eight bars.",
      "Abstain",
    ],
  ];
  const goal = (title = "") => ({
    title,
    proof: "",
    miss: false,
    media: "",
    video: false,
  });
  const create = (example = false) => ({
    name: example ? "Weekly challenge" : "",
    start: monday(),
    end: monday(6),
    period: "This week",
    stage: 0,
    review: false,
    goals: example
      ? [goal("Practice squash footwork three times"), goal("Read 50 pages")]
      : [goal()],
    votes: peers.map(() => ""),
    likes: peers.map(() => false),
  });
  const [rounds, set] = useState(() => [create(true)]),
    [index, pick] = useState(0),
    [feed, show] = useState(false);
  const r = rounds[index],
    gs = r.goals,
    p = r.stage;
  const patch = (data) =>
    set((prev) => prev.map((x, i) => (i === index ? { ...x, ...data } : x)));
  const edit = (i, data) =>
    patch({ goals: gs.map((x, j) => (i === j ? { ...x, ...data } : x)) });
  const go = (data) => {
    patch(data);
    show(false);
    window.scrollTo(0, 0);
  };
  const add = (x) => {
    set([...rounds, x]);
    pick(rounds.length);
    show(false);
    window.scrollTo(0, 0);
  };
  const periods = ["This week", "Next week", "Custom"],
    stages = ["Goals", "Proof", "Vote", "Results"];
  const valid = r.start && r.end && r.start <= r.end;
  const days = valid
    ? 1 + (Date.parse(r.end) - Date.parse(r.start)) / 86400000
    : 0;
  const titles = gs.map((g) => g.title.trim().toLowerCase()),
    duplicate =
      new Set(titles.filter(Boolean)).size !== titles.filter(Boolean).length;
  const has = (g) => !!(g.miss || g.proof.trim() || g.media),
    proofs = gs.filter(has).length;
  const media = (g) =>
    !g.media || g.miss ? null : g.video ? (
      <video controls playsInline src={g.media} />
    ) : (
      <img src={g.media} alt={"Proof for " + g.title} />
    );
  const segments = (options, active, select) => (
    <div className="switches">
      {options.map((x) => (
        <button key={x} aria-pressed={x === active} onClick={() => select(x)}>
          {x}
        </button>
      ))}
    </div>
  );
  const result = (title, proof, votes, id, attachment = null) => {
    const yes = votes.filter((x) => x === "Met").length,
      no = votes.filter((x) => x === "Missed").length;
    const status =
      yes + no === 0
        ? "No decision"
        : yes === no
          ? "Tie"
          : yes > no
            ? "Met"
            : "Missed";
    return {
      met: status === "Met",
      view: (
        <details key={id}>
          <summary>
            <div className="split">
              <strong>{title}</strong>
              <em className={status === "Met" ? "green" : ""}>{status}</em>
            </div>
            <small>
              {yes} met · {no} missed · {2 - yes - no} abstained ⌄
            </small>
          </summary>
          <p>{proof}</p>
          {attachment}
        </details>
      ),
    };
  };
  const names = ["You", "Maya", "Leo"];
  return (
    <main className="rounds">
      <div className="brand-row"><HighfiveLogo/></div>
      <header className="split">
        <h1>Competitions</h1>
        <button className="sub" onClick={() => add(create())}>
          ＋ New
        </button>
      </header>
      {rounds.length > 1 && (
        <select
          aria-label="Switch competition"
          value={index}
          onChange={(e) => {
            pick(+e.target.value);
            show(false);
          }}
        >
          {rounds.map((x, i) => (
            <option key={i} value={i}>
              {i + 1}. {x.name || "New competition"} ·{" "}
              {x.out ? "Withdrawn" : stages[x.stage]}
            </option>
          ))}
        </select>
      )}
      <section className="banner">
        <div className="split">
          <span>You, Maya & Leo</span>
          <button onClick={() => show(!feed)}>
            {feed ? "Back to round" : "Round updates"} →
          </button>
        </div>
        <h2>{r.name || "New competition"}</h2>
        <span>
          {valid
            ? label(r.start) +
              " – " +
              label(r.end) +
              " · " +
              days +
              (days === 1 ? " day" : " days")
            : "Choose your dates"}
        </span>
        <ol>
          {stages.map((x, i) => (
            <li
              key={x}
              aria-current={p === i ? "step" : undefined}
              className={i <= p ? "lit" : ""}
            >
              <b>{i < p ? "✓" : i + 1}</b>
              {x}
            </li>
          ))}
        </ol>
      </section>
      {feed ? (
        <>
          <h2>Round feed</h2>
          {p >= 2 &&
            gs.map((g, i) => (
              <article key={i}>
                <strong>You · {g.title}</strong>
                <p>{g.miss ? "Marked missed" : g.proof}</p>
                {media(g)}
              </article>
            ))}
          {peers.map(([n, t, d], i) => (
            <article key={i}>
              <strong>
                {n} · {t}
              </strong>
              <p>{d}</p>
              <button
                className="sub"
                onClick={() =>
                  patch({ likes: r.likes.map((v, j) => (i === j ? !v : v)) })
                }
              >
                {r.likes[i] ? "✓ Highfived" : "Highfive"}
              </button>
            </article>
          ))}
        </>
      ) : r.out ? (
        <article>You withdrew without a result.</article>
      ) : p === 0 && !r.review ? (
        <>
          <h2>Create your goals</h2>
          <article>
            <label>
              Competition name
              <input
                maxLength={80}
                placeholder="Name your challenge"
                value={r.name}
                onChange={(e) => patch({ name: e.target.value })}
              />
            </label>
            <label>Time period</label>
            {segments(periods, r.period, (x) => {
              let start = monday(x === "Next week" ? 7 : 0);
              patch(
                x === "Custom"
                  ? { period: x }
                  : { period: x, start, end: day(start, 6) },
              );
            })}
            {r.period === "Custom" && (
              <div className="dates">
                <label>
                  Start date
                  <input
                    type="date"
                    value={r.start}
                    onChange={(e) => patch({ start: e.target.value })}
                  />
                </label>
                <label>
                  End date
                  <input
                    type="date"
                    min={r.start}
                    value={r.end}
                    onChange={(e) => patch({ end: e.target.value })}
                  />
                </label>
              </div>
            )}
            {!valid && (
              <p role="alert">Choose an end date on or after the start date.</p>
            )}
          </article>
          <div className="split">
            <h3>Your goals · {gs.length}</h3>
            <button
              className="link"
              onClick={() => patch({ goals: [...gs, goal()] })}
            >
              ＋ Add goal
            </button>
          </div>
          {gs.map((g, i) => (
            <article className="edit" key={i}>
              <b>{i + 1}</b>
              <textarea
                rows={2}
                aria-label={"Goal " + (i + 1)}
                maxLength={400}
                placeholder="What will you do, and how often?"
                value={g.title}
                onChange={(e) => edit(i, { title: e.target.value })}
              />
              {gs.length > 1 && (
                <button
                  aria-label={"Remove goal " + (i + 1)}
                  onClick={() => patch({ goals: gs.filter((_, j) => i !== j) })}
                >
                  ×
                </button>
              )}
            </article>
          ))}
          {duplicate && <p role="alert">Give each goal a different target.</p>}
          <button
            className="primary"
            disabled={
              !valid || !r.name.trim() || !titles.every(Boolean) || duplicate
            }
            onClick={() => go({ review: true })}
          >
            Review {gs.length} {gs.length === 1 ? "goal" : "goals"} →
          </button>
        </>
      ) : p === 0 ? (
        <>
          <h2>Review commitments</h2>
          <p>Check your dates and goals. They lock together when you start.</p>
          {names.map((n) => (
            <article key={n}>
              <h3>{n}</h3>
              {(n === "You"
                ? gs.map((g) => g.title)
                : peers.filter((x) => x[0] === n).map((x) => x[1])
              ).map((t, i) => (
                <div className="entry" key={i}>
                  <b>{i + 1}</b>
                  {t}
                </div>
              ))}
            </article>
          ))}
          <button
            className="primary"
            onClick={() => go({ stage: 1, review: false })}
          >
            Lock goals & start
          </button>
          <button className="link" onClick={() => go({ review: false })}>
            ← Edit dates and goals
          </button>
        </>
      ) : p === 1 ? (
        <>
          <div className="split">
            <h2>Proof for each goal</h2>
            <strong>
              {proofs}/{gs.length}
            </strong>
          </div>
          <p>
            Write what you did, attach a photo or video, or mark a goal missed.
            Only submitted proof goes to the practice feed.
          </p>
          {gs.map((g, i) => (
            <article key={i}>
              <div className="entry">
                <b>{has(g) ? "✓" : i + 1}</b>
                <h3>{g.title}</h3>
              </div>
              {!g.miss && (
                <>
                  <textarea
                    rows={3}
                    aria-label={"Proof for goal " + (i + 1)}
                    placeholder="Describe your effort…"
                    value={g.proof}
                    onChange={(e) => edit(i, { proof: e.target.value })}
                  />
                  {media(g)}
                  {g.media ? (
                    <button
                      className="link"
                      onClick={() => {
                        URL.revokeObjectURL(g.media);
                        edit(i, { media: "" });
                      }}
                    >
                      Remove attachment
                    </button>
                  ) : (
                    <label className="attach">
                      ＋ Photo or video
                      <input
                        type="file"
                        accept="image/*,video/*"
                        aria-label={"Attach proof for goal " + (i + 1)}
                        onChange={(e) => {
                          let f = e.target.files?.[0];
                          if (!f) return;
                          if (!/^(video|image)\//.test(f.type)) {
                            alert("Choose an image or video.");
                            return;
                          }
                          edit(i, {
                            media: URL.createObjectURL(f),
                            video: f.type.startsWith("video/"),
                          });
                        }}
                      />
                    </label>
                  )}
                </>
              )}
              <label className="entry">
                <input
                  type="checkbox"
                  checked={g.miss}
                  onChange={(e) => edit(i, { miss: e.target.checked })}
                />
                I missed this goal
              </label>
            </article>
          ))}
          <button
            className="primary"
            disabled={proofs !== gs.length}
            onClick={() => go({ stage: 2 })}
          >
            Submit proof & vote →
          </button>
          <button
            className="link"
            onClick={() => {
              if (confirm("Withdraw without a result?")) go({ out: true });
            }}
          >
            Withdraw from round
          </button>
        </>
      ) : p === 2 ? (
        <>
          <div className="split">
            <h2>Vote on each goal</h2>
            <strong>
              {r.votes.filter(Boolean).length}/{peers.length}
            </strong>
          </div>
          <p>
            Judge each goal against its own proof. You can’t vote for yourself.
            Abstain if you’re unsure.
          </p>
          {peers.map(([n, t, d], i) => (
            <article key={i}>
              <label>
                {n} · Goal {(i % 2) + 1} of 2
              </label>
              <h3>{t}</h3>
              <p>“{d}”</p>
              {segments(["Met", "Missed", "Abstain"], r.votes[i], (v) =>
                patch({ votes: r.votes.map((a, j) => (i === j ? v : a)) }),
              )}
            </article>
          ))}
          <button
            className="primary"
            disabled={!r.votes.every(Boolean)}
            onClick={() => go({ stage: 3 })}
          >
            Close voting & see results
          </button>
        </>
      ) : (
        <>
          <h2>Round results</h2>
          <p>
            Other players’ votes are simulated. They don’t evaluate your proof.
            Abstentions are excluded from the majority. Tap a goal to view
            proof.
          </p>
          {names.map((n) => {
            let rows =
              n === "You"
                ? gs.map((g, i) =>
                    result(
                      g.title,
                      g.miss ? "Marked missed" : g.proof,
                      g.miss
                        ? ["Missed", "Missed"]
                        : i % 3 === 2
                          ? ["Met", "Missed"]
                          : ["Met", i % 2 ? "Abstain" : "Met"],
                      i,
                      media(g),
                    ),
                  )
                : peers.flatMap(([who, t, d, v], i) =>
                    who === n ? [result(t, d, [v, r.votes[i]], i)] : [],
                  );
            return (
              <article key={n}>
                <div className="split">
                  <h3>{n}</h3>
                  <label>
                    {rows.filter((x) => x.met).length} of {rows.length} goals
                    met
                  </label>
                </div>
                {rows.map((x) => x.view)}
              </article>
            );
          })}
          <button
            className="primary"
            onClick={() =>
              add({
                ...create(),
                period: "Custom",
                name: r.name,
                start: day(r.end, 1),
                end: day(r.end, days),
                goals: gs.map((x) => goal(x.title)),
              })
            }
          >
            Repeat for next period →
          </button>
        </>
      )}
      <small>
        Practice mode · You advance each stage. Attachments stay in this
        browser. Reloading clears the demo.
      </small>
    </main>
  );
}
