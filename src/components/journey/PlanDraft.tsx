"use client";
import { useState } from "react";
import { WandSparkles } from "lucide-react";
import { parsePlan, starter } from "./plans";
import { createClient } from "@/lib/supabase";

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
      notice("AI unavailable. Here’s an editable starter plan instead.");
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
