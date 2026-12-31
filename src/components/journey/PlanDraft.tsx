"use client";
import { useState } from "react";
import { Capacitor, registerPlugin } from "@capacitor/core";
import { WandSparkles, ChevronDown } from "lucide-react";
import { parsePlan, starter, type Template } from "./plans";
import { createClient } from "@/lib/supabase";

const ApplePlan = registerPlugin<{
  draft(options: { title: string }): Promise<{ text: string }>;
}>("GoalPlanner");
type Draft = ReturnType<typeof parsePlan>;
type LocalAI = {
  availability: () => Promise<string>;
  create: () => Promise<{
    prompt: (text: string) => Promise<string>;
    destroy: () => void;
  }>;
};
export function PlanDraft({
  title,
  apply,
}: {
  title: string;
  apply: (draft: Draft) => void;
}) {
  const [draft, set] = useState<Draft>(),
    [working, busy] = useState(false),
    [message, notice] = useState("");
  async function suggest() {
    busy(true);
    notice("");
    set(undefined);
    try {
      if (Capacitor.getPlatform() === "ios") {
        try {
          const local = await ApplePlan.draft({ title: title.slice(0, 180) });
          set(parsePlan(local.text));
          notice("On-device AI draft · Review before using");
          return;
        } catch {
          /* Try the configured service if on-device generation isn't available. */
        }
      }
      const model = (window as Window & { LanguageModel?: LocalAI })
        .LanguageModel;
      if (model && (await model.availability()) === "available") {
        const session = await model.create();
        try {
          set(
            parsePlan(
              await session.prompt(
                "Draft a goal plan. Return only JSON with milestones and actions, each an array of three short strings. Actions are for week one. Goal: " +
                  JSON.stringify(title.slice(0, 180)),
              ),
            ),
          );
        } finally {
          session.destroy();
        }
      } else {
        const token = (await createClient().auth.getSession()).data.session
          ?.access_token;
        const base =
          location.protocol === "capacitor:"
            ? process.env.NEXT_PUBLIC_SITE_URL
            : "";
        if (
          !token ||
          (location.protocol === "capacitor:" && !base?.startsWith("https://"))
        )
          throw Error();
        const res = await fetch((base || "") + "/api/goal-plan", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: "Bearer " + token,
          },
          body: JSON.stringify({ title: title.slice(0, 180) }),
          signal: AbortSignal.timeout(18000),
        });
        if (!res.ok) throw Error();
        set(parsePlan(await res.text()));
      }
      notice("AI draft · Review before using");
    } catch {
      notice("AI unavailable. This editable plan uses a template.");
      set(starter(title));
    } finally {
      busy(false);
    }
  }
  return (
    <div className="j-tools">
      <button disabled={!title.trim() || working} onClick={suggest}>
        <WandSparkles size={16} />
        {working ? "Drafting…" : "Suggest with AI"}
      </button>
      <p>
        Uses only the goal title, on device when available or through the
        configured AI service.
      </p>
      {draft && (
        <div className="j-preview">
          <b>{message}</b>
          <p>Milestones</p>
          {draft.milestones.map((x, i) => (
            <div key={i}>
              {i + 1}. {x}
            </div>
          ))}
          <p>First week</p>
          {draft.actions.map((x, i) => (
            <div key={i}>· {x}</div>
          ))}
          <button
            onClick={() => {
              apply(draft);
              set(undefined);
            }}
          >
            Use this plan
          </button>{" "}
          <button onClick={() => set(undefined)}>Dismiss</button>
        </div>
      )}
    </div>
  );
}

export function QuickPlan({ start }: { start: (t: Template) => void }) {
  const [title, write] = useState("");
  return (
    <details className="quick-plan">
      <summary>
        <span>
          <WandSparkles size={19} />
        </span>
        <div>
          <strong>Plan with AI</strong>
          <small>Turn a goal into steps for this week</small>
        </div>
        <ChevronDown size={17} />
      </summary>
      <div>
        <input
          aria-label="Goal idea"
          maxLength={180}
          placeholder="What do you want to achieve?"
          value={title}
          onChange={(e) => write(e.target.value)}
        />
        <PlanDraft
          key={title}
          title={title}
          apply={(draft) => {
            const base = starter(title);
            start({
              ...base,
              title: title.trim(),
              actions: draft.actions,
              milestones: draft.milestones,
              weekly: draft.actions.length,
            });
          }}
        />
      </div>
    </details>
  );
}
