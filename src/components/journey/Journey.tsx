"use client";
import { useState, useEffect, useRef, type ReactNode } from "react";
import {
  Gift,
  ArrowUpRight,
  CalendarPlus,
  Heart,
  Trophy,
  ChevronRight,
  Check,
  Mail,
  Users,
  RotateCcw,
  X,
  Share2,
  Flag,
  CheckCircle2,
} from "lucide-react";
import type { Goal, GoalMilestone } from "@/types/goals";
import { fmt, key, shift, type State } from "../daily/model";
import { addActions, recover, type Keepsake } from "./plans";
import { createClient } from "@/lib/supabase";
import { achievementCard } from "./card";
import { PartnerList, type Partners } from "./Partners";

type Props = {
  goal: Goal;
  steps: GoalMilestone[];
  plan: State | null;
  busy: boolean;
  checked: boolean;
  sessions: number;
  partners: Partners;
  save: (data: State) => Promise<void>;
  update: (updates: Partial<Goal>) => Promise<boolean>;
  finish: () => Promise<void>;
  check: () => void;
  open: () => void;
  remove: () => void;
};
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
    const d = ref.current!;
    d.showModal();
    return () => d.close();
  }, []);
  return (
    <dialog
      ref={ref}
      className="j-sheet"
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
      aria-label={title}
    >
      <header>
        <h2>{title}</h2>
        <button aria-label="Close" onClick={close}>
          <X />
        </button>
      </header>
      {children}
    </dialog>
  );
}
async function snapshot(file: File) {
  if (file.size > 16000000 || !/^image\/(jpeg|png|webp)$/.test(file.type))
    throw Error("Choose a JPEG, PNG or WebP up to 16 MB.");
  const image = await createImageBitmap(file);
  const scale = Math.min(1, 360 / Math.max(image.width, image.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(image.width * scale));
  canvas.height = Math.max(1, Math.round(image.height * scale));
  canvas.getContext("2d")!.drawImage(image, 0, 0, canvas.width, canvas.height);
  image.close();
  const url = canvas.toDataURL("image/jpeg", 0.68);
  if (url.length > 100000) throw Error("Try a smaller photo.");
  return url;
}
function Photos({ data }: { data: Keepsake }) {
  return (
    <div className="j-photos">
      {(["startPhoto", "finishPhoto"] as const).map((k) =>
        data[k]?.startsWith("data:image/jpeg;base64,") ? (
          <figure key={k}>
            <img alt={k === "startPhoto" ? "Before" : "After"} src={data[k]} />
            <figcaption>{k === "startPhoto" ? "Before" : "After"}</figcaption>
          </figure>
        ) : null,
      )}
    </div>
  );
}
export default function Journey({
  goal: g,
  steps,
  plan,
  busy,
  checked,
  sessions,
  partners,
  save,
  update,
  finish,
  check,
  open,
  remove,
}: Props) {
  const [view, setView] = useState(""),
    [error, warn] = useState(""),
    [working, wait] = useState(false),
    [message, tell] = useState("");
  const info = plan?.keepsakes?.[g.id] || {};
  const [draft, edit] = useState<Keepsake>(info);
  const done = steps.filter((m) => m.status === "completed"),
    next = steps.find((m) => m.status !== "completed");
  const pct = steps.length ? Math.round((done.length / steps.length) * 100) : 0;
  const today = key(),
    won = g.is_completed;
  const linked = (plan?.items || []).filter((i) => i.goal === g.id && !i.event);
  const late = linked.filter((x) => x.day < today && !x.done);
  const nextTitle =
    g.next_action || next?.title || "Take one small step toward " + g.title;
  const [action, write] = useState(nextTitle),
    [day, pick] = useState(today),
    [target, due] = useState(g.target_date || ""),
    [pace, rate] = useState(g.weekly_commitment || 3);
  const [include, toggle] = useState(false);
  const [attach, photo] = useState(false);
  const [copy, copied] = useState(false);
  const matches = partners.pairs.filter(
    (p) => p.mine && p.goal === g.id && p.accepted,
  );
  const cheers = matches.filter((p) => p.cheer);
  const over = !!g.target_date && g.target_date < today;
  function show(name: string) {
    warn("");
    tell("");
    setView(name);
    edit(info);
    write(nextTitle);
    pick(today);
    rate(g.weekly_commitment || 3);
    due(g.target_date || "");
    toggle(false);
    photo(false);
    copied(false);
  }
  async function run(fn: () => Promise<void>) {
    if (working) return;
    wait(true);
    warn("");
    try {
      await fn();
    } catch (e) {
      warn(e instanceof Error ? e.message : "Could not save. Please retry.");
    } finally {
      wait(false);
    }
  }
  function saveInfo(changes: Keepsake) {
    if (!plan) throw Error("Open Today to check your planner connection.");
    return save({ ...plan, keepsakes: { ...plan.keepsakes, [g.id]: changes } });
  }
  const shareText = [
    won
      ? "I reached my goal: " + g.title
      : "Would you be my accountability partner for “" +
        g.title +
        "”? Check in with me this week.",
    steps.length
      ? done.length + " of " + steps.length + " milestones reached"
      : "",
    won && include
      ? [
          info.before && "Before: " + info.before,
          info.after && "After: " + info.after,
          info.lesson && "What I learned: " + info.lesson,
        ]
          .filter(Boolean)
          .join("\n")
      : "",
  ]
    .filter(Boolean)
    .join("\n");
  const [posted, markPosted] = useState(false);
  async function publish() {
    if (
      !won ||
      attach ||
      posted ||
      !window.confirm(
        "Publish the preview text on your feed and profile? Other people may see it.",
      )
    )
      return;
    const client = createClient();
    const {
      data: { user },
    } = await client.auth.getUser();
    if (!user || user.id !== g.user_id) throw Error("Sign in again to post.");
    const { error } = await client
      .from("feed_posts")
      .insert({ user_id: user.id, goal_id: null, content: shareText });
    if (error)
      throw Error(
        "Your achievement is still private. Check your posting permissions.",
      );
    markPosted(true);
  }
  async function share() {
    const files: File[] = [];
    if (won && attach)
      for (const [i, url] of [info.startPhoto, info.finishPhoto].entries())
        if (url?.startsWith("data:image/jpeg;base64,"))
          files.push(
            new File(
              [await (await fetch(url)).blob()],
              i ? "after.jpg" : "before.jpg",
              { type: "image/jpeg" },
            ),
          );
    const payload = { text: shareText, ...(files.length ? { files } : {}) };
    if (
      navigator.share &&
      (!navigator.canShare || navigator.canShare(payload))
    ) {
      try {
        await navigator.share(payload);
      } catch (e) {
        if ((e as Error).name !== "AbortError") throw e;
      }
    } else if (files.length)
      throw Error(
        "This device cannot share images. Deselect photos to copy the text.",
      );
    else if (navigator.clipboard) {
      await navigator.clipboard.writeText(shareText);
      copied(true);
    } else throw Error("Select the preview text and copy it manually.");
  }
  const canAdd =
    !!plan &&
    !linked.some(
      (x) =>
        x.day === today &&
        x.title.trim().toLowerCase() === nextTitle.trim().toLowerCase(),
    );
  return (
    <article
      id={"achievement-" + g.id}
      className={"journey " + (won ? "won" : "")}
    >
      <div className="j-top">
        <span>
          {won ? <Trophy size={16} /> : <Flag size={15} />}
          {won ? "Achieved" : g.category || "Personal"}
        </span>
        <small>
          {won
            ? g.completed_at
              ? fmt(key(new Date(g.completed_at)), {
                  year: "numeric",
                  month: "short",
                  day: "numeric",
                })
              : "Completed"
            : over
              ? "Review deadline"
              : g.target_date
                ? "By " + fmt(g.target_date)
                : "Open date"}
        </small>
      </div>
      <button className="j-title" onClick={open}>
        {g.title}
        <ChevronRight size={19} />
      </button>
      {g.why_it_matters && <p className="j-why">{g.why_it_matters}</p>}
      {g.detail && <small>{g.detail}</small>}
      {steps.length > 0 && (
        <>
          <div className="j-count">
            <span>
              {done.length} of {steps.length} milestones
            </span>
            <b>{pct}%</b>
          </div>
          <div
            className="j-track"
            aria-label="Milestone progress"
            role="progressbar"
            aria-valuenow={pct}
          >
            {steps.map((s) => (
              <i key={s.id} data-status={s.status} />
            ))}
          </div>
        </>
      )}
      <div className="j-count">
        <small>
          {sessions}
          {g.weekly_commitment ? "/" + g.weekly_commitment : ""} sessions this
          week
        </small>
        <small>
          {linked.filter((x) => x.done).length}{" "}
          {linked.filter((x) => x.done).length === 1 ? "action" : "actions"}{" "}
          done
        </small>
      </div>
      {!won && (
        <div className="j-next">
          <small>Next action</small>
          <strong>{nextTitle}</strong>
          <button
            disabled={working || busy || !plan || !canAdd}
            onClick={() =>
              run(async () => {
                await save({
                  ...plan!,
                  items: addActions(plan!.items, g, [
                    { title: nextTitle, day: today },
                  ]),
                });
                tell("Added to Today");
              })
            }
          >
            <CalendarPlus size={16} />
            {!plan
              ? "Planner unavailable"
              : canAdd
                ? "Add to Today"
                : "In Today"}
          </button>
        </div>
      )}
      {info.reward && (
        <p className="j-gift">
          <Gift size={17} />
          {won
            ? info.claimed
              ? "Celebrated · "
              : "Reward unlocked · "
            : "Reward · "}
          {info.reward}
        </p>
      )}
      {!won && info.letter && (
        <small className="j-gift">
          <Mail size={15} />
          Message waiting at the finish
        </small>
      )}
      {won && (
        <>
          {info.letter && (
            <div className="j-letter">
              <b>From your past self</b>
              <p>{info.letter}</p>
            </div>
          )}
          {info.reward && !info.claimed && (
            <button
              className="j-link"
              disabled={working}
              onClick={() => run(() => saveInfo({ ...info, claimed: true }))}
            >
              I celebrated <Check size={16} />
            </button>
          )}
          <Photos data={info} />
          {info.before && <p>Before · {info.before}</p>}
          {info.after && <p>After · {info.after}</p>}
          {info.lesson && <p>What I learned · {info.lesson}</p>}
          {done.length > 0 && (
            <details>
              <summary>Milestone timeline</summary>
              {done
                .slice()
                .sort((a, b) =>
                  (a.completed_at || "").localeCompare(b.completed_at || ""),
                )
                .map((m) => (
                  <p key={m.id}>
                    {m.completed_at
                      ? fmt(key(new Date(m.completed_at))) + " · "
                      : ""}
                    {m.title}
                  </p>
                ))}
            </details>
          )}
        </>
      )}
      {cheers.map((p) => (
        <p key={p.id} className="j-gift">
          <Heart size={15} />@{p.friend} · {p.cheer}
        </p>
      ))}
      {!won && (late.length > 0 || over) && (
        <button className="j-link" onClick={() => show("Adjust my plan")}>
          <RotateCcw size={15} />
          {late.length
            ? late.length + " overdue actions"
            : "Target date passed"}{" "}
          · Adjust plan
        </button>
      )}
      {message && <p role="status">{message}</p>}
      <div className="j-buttons">
        {won ? (
          <button onClick={() => show("Share achievement")}>
            <Share2 />
            Share
          </button>
        ) : (
          <button disabled={busy || checked} onClick={check}>
            <CheckCircle2 />
            {checked ? "Checked in" : "Check in"}
          </button>
        )}
        <button onClick={open}>Journey</button>
        <button onClick={() => show("Goal options")}>More</button>
      </div>
      {!view && error && <p role="alert">{error}</p>}
      {view && (
        <Sheet
          title={view}
          close={() => {
            if (!working) show("");
          }}
        >
          <div className="j-tools">
            {view === "Goal options" && (
              <>
                <button onClick={() => show("My story")} disabled={!plan}>
                  <Gift />
                  Reward, photos & reflection
                </button>
                <button onClick={() => show("Accountability")}>
                  <Users />
                  Accountability {matches.length ? "· " + matches.length : ""}
                </button>
                {!won && (
                  <button onClick={() => show("Adjust my plan")}>
                    <RotateCcw />
                    Adjust my plan
                  </button>
                )}
                <button
                  onClick={() => show(won ? "Reopen goal" : "Finish goal")}
                >
                  <Trophy />
                  {won ? "Reopen goal" : "Finish goal"}
                </button>
                <button
                  className="j-remove"
                  disabled={busy}
                  onClick={() => {
                    if (
                      confirm(
                        "Delete this personal goal and its milestones? Planner tasks will remain.",
                      )
                    )
                      remove();
                  }}
                >
                  Delete goal
                </button>
              </>
            )}
            {(view === "Finish goal" || view === "Reopen goal") && (
              <>
                <p>{g.title}</p>
                <p>
                  {won
                    ? "Move this back to My goals?"
                    : "Confirm that you reached your outcome. " +
                      (steps.length > done.length
                        ? "Unfinished milestones will stay unchecked. "
                        : "") +
                      "Your achievement stays private unless you share it."}
                </p>
                <button disabled={busy} onClick={finish}>
                  {won ? "Move to My goals" : "Confirm achievement"}
                </button>
              </>
            )}
            {view === "My story" && (
              <>
                <p>
                  Private to your planner. Photos are saved as small snapshots.
                </p>
                {(
                  ["reward", "before", "after", "lesson", "letter"] as const
                ).map((k, i) =>
                  k === "letter" && (won || info.letter) ? null : (
                    <label key={k}>
                      {
                        [
                          "My reward",
                          "Starting point",
                          "Final outcome",
                          "What I learned",
                          "Message to unlock at completion",
                        ][i]
                      }
                      <textarea
                        maxLength={k === "letter" ? 1200 : 250}
                        value={draft[k] || ""}
                        onChange={(e) =>
                          edit({ ...draft, [k]: e.target.value })
                        }
                      />
                    </label>
                  ),
                )}
                <Photos data={draft} />
                {(["startPhoto", "finishPhoto"] as const).map((k, i) => (
                  <div key={k}>
                    <label>
                      {i ? "After" : "Before"} photo
                      <input
                        type="file"
                        disabled={working}
                        accept="image/jpeg,image/png,image/webp"
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          if (file)
                            void run(async () => {
                              const url = await snapshot(file);
                              edit((old) => ({ ...old, [k]: url }));
                            });
                        }}
                      />
                    </label>
                    {draft[k] && (
                      <button
                        onClick={() => edit({ ...draft, [k]: undefined })}
                      >
                        Remove photo
                      </button>
                    )}
                  </div>
                ))}
                <button
                  disabled={working}
                  onClick={() =>
                    run(async () => {
                      await saveInfo(draft);
                      show("");
                    })
                  }
                >
                  Save story
                </button>
              </>
            )}
            {view === "Adjust my plan" && (
              <>
                <label>
                  Smaller next action
                  <input
                    value={action}
                    onChange={(e) => write(e.target.value)}
                  />
                </label>
                <label>
                  Sessions per week
                  <select
                    value={pace}
                    onChange={(e) => rate(Number(e.target.value))}
                  >
                    {[1, 2, 3, 4, 5, 6, 7].map((n) => (
                      <option key={n}>{n}</option>
                    ))}
                  </select>
                </label>
                <label>
                  Target date
                  <input
                    type="date"
                    value={target}
                    onChange={(e) => due(e.target.value)}
                  />
                </label>
                {!!late.length && (
                  <>
                    <label className="j-check">
                      <input
                        type="checkbox"
                        checked={include}
                        onChange={(e) => toggle(e.target.checked)}
                      />
                      Reschedule {late.length} overdue actions
                    </label>
                    {include && (
                      <>
                        <label>
                          Restart from
                          <input
                            type="date"
                            min={today}
                            value={day}
                            onChange={(e) => pick(e.target.value)}
                          />
                        </label>
                        <p>
                          Spread over {Math.ceil(late.length / pace)} weeks.
                          Start times will clear. Deadlines stay unchanged.
                        </p>
                      </>
                    )}
                  </>
                )}
                <button
                  disabled={
                    working || !action.trim() || (include && day < today)
                  }
                  onClick={() =>
                    run(async () => {
                      if (
                        !(await update({
                          target_date: target || null,
                          next_action: action.trim(),
                          weekly_commitment: pace,
                        }))
                      )
                        throw Error("Could not save goal changes.");
                      if (include && plan)
                        try {
                          await save({
                            ...plan,
                            items: recover(plan.items, g.id, day, today, pace),
                          });
                        } catch {
                          throw Error(
                            "Goal saved. Couldn’t move tasks. Refresh before retrying.",
                          );
                        }
                      show("");
                      tell("Plan updated");
                    })
                  }
                >
                  Save plan
                </button>
              </>
            )}
            {view === "Accountability" && (
              <PartnerList actions={partners} goal={g.id} />
            )}
            {(view === "Share achievement" || view === "Accountability") && (
              <>
                {won && (
                  <>
                    <label className="j-check">
                      <input
                        type="checkbox"
                        checked={include}
                        onChange={(e) => toggle(e.target.checked)}
                      />
                      Include before, after and lessons
                    </label>
                    {(info.startPhoto || info.finishPhoto) && (
                      <label className="j-check">
                        <input
                          type="checkbox"
                          checked={attach}
                          onChange={(e) => photo(e.target.checked)}
                        />
                        Include photos
                      </label>
                    )}
                  </>
                )}
                <p>Share preview</p>
                <div className="j-letter">
                  {shareText}
                  {attach && <Photos data={info} />}
                </div>
                <button disabled={working} onClick={() => run(share)}>
                  <Share2 />
                  {copy
                    ? "Copied"
                    : won
                      ? "Share or copy"
                      : "Invite by message"}
                </button>
                {won && !attach && (
                  <button
                    disabled={working}
                    onClick={() => run(() => achievementCard(shareText))}
                  >
                    Export achievement card
                  </button>
                )}
                {won && !attach && (
                  <button
                    disabled={working || posted}
                    onClick={() => run(publish)}
                  >
                    {posted ? "Posted to Feed" : "Post text to Feed"}
                  </button>
                )}
                <p>
                  Nothing is posted automatically. A message doesn’t grant
                  access to your account.
                </p>
              </>
            )}
            {error && <p role="alert">{error}</p>}
          </div>
        </Sheet>
      )}
    </article>
  );
}
