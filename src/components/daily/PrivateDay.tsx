"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase";
import App from "./App";
import { syncDevice } from "./device";
import { ownerStore } from "./ownerStore";
import type { State } from "./model";
import { LockKeyhole } from "lucide-react";

type Ready = {
  owner: string;
  name: string;
  garden: { completed: number; growing: number };
  initial: State;
  save: (data: State) => Promise<void>;
};

export default function PrivateDay({ journal = false }: { journal?: boolean }) {
  const [ready, setReady] = useState<Ready | null>(null);
  const [message, setMessage] = useState("Opening your day…");
  const [retry, again] = useState(0);

  useEffect(() => {
    const db = createClient();
    let active = true;
    let owner = "";
    let generation = 0;

    function clear(text: string) {
      if (!active) return;
      setReady(null);
      setMessage(text);
    }

    async function open(id: string, run: number) {
      const current = () => active && generation === run && owner === id;
      try {
        const { data, error } = await db.auth.getUser();
        if (!current()) return;
        if (error || data.user?.id !== id) {
          clear("Sign in to open your private planner.");
          return;
        }

        const [store, g, m, profile, checks] = await Promise.all([
          ownerStore((name, args) => db.rpc(name, args), id),
          db
            .from("goals")
            .select(
              "id,title,weekly_commitment,is_completed,goal_type,detail,challenge_id",
            )
            .eq("user_id", id),
          db
            .from("goal_milestones")
            .select("goal_id,title,status")
            .eq("user_id", id),
          db.from("profiles").select("display_name").eq("id", id).limit(1),
          db
            .from("goal_checkins")
            .select("goal_id,checkin_date")
            .eq("user_id", id)
            .order("checkin_date", { ascending: false })
            .limit(1000),
        ]);

        if (!current()) return;
        if (g.error) throw new Error("Goals unavailable");

        const goalRows = g.data || [];
        const milestoneRows = m.error ? [] : m.data || [];
        const checkinRows = checks.error ? [] : checks.data || [];

        const plants = goalRows.filter(
          (x) =>
            !(
              x.goal_type === "competition" &&
              x.challenge_id &&
              x.detail === "Group challenge"
            ),
        );
        const completed = plants.filter((x) => x.is_completed).length;

        const goals = goalRows
          .filter((x) => x.goal_type === "personal")
          .map((x) => ({
            id: x.id,
            title: x.title,
            completed: !!x.is_completed,
            checkins: checkinRows
              .filter((c) => c.goal_id === x.id)
              .map((c) => c.checkin_date),
            weekly: x.weekly_commitment ?? 0,
            steps: milestoneRows
              .filter((y) => y.goal_id === x.id)
              .map((y) => ({ title: y.title, done: y.status === "completed" })),
          }));

        void syncDevice(id, store.initial.items);

        setReady({
          owner: id,
          name: profile.data?.[0]?.display_name?.trim().split(/\s+/)[0] || "",
          garden: { completed, growing: Math.max(0, plants.length - completed) },
          initial: {
            ...store.initial,
            goals,
            light:
              typeof document !== "undefined" &&
              document.documentElement.classList.contains("light"),
          },
          async save(state) {
            if (owner !== id) throw new Error("Session changed");
            await store.save({ ...state, goals: [], light: false });
            if (owner === id) void syncDevice(id, state.items);
          },
        });
      } catch {
        if (current()) {
          clear(
            "Couldn’t open your planner. Check your connection and the private planner database setup.",
          );
        }
      }
    }

    function applyUser(nextId: string) {
      if (!active) return;
      if (!nextId) {
        owner = "";
        generation++;
        clear("Sign in to open your private planner.");
        return;
      }
      if (nextId === owner) return;
      owner = nextId;
      const run = ++generation;
      clear("Opening your day…");
      void open(nextId, run);
    }

    void db.auth.getUser().then(({ data }) => {
      if (active && data.user?.id) {
        applyUser(data.user.id);
      }
    });

    const {
      data: { subscription },
    } = db.auth.onAuthStateChange((_event, session) => {
      applyUser(session?.user.id ?? "");
    });

    return () => {
      active = false;
      generation++;
      subscription.unsubscribe();
    };
  }, [retry]);

  if (ready) {
    return (
      <App
        key={ready.owner}
        owner={ready.owner}
        name={ready.name}
        garden={ready.garden}
        initial={ready.initial}
        save={ready.save}
        journal={journal}
      />
    );
  }

  return (
    <main className="mx-auto mt-16 w-full max-w-md p-6 text-hf-text">
      <LockKeyhole className="text-hf-primary" />
      <h1 className="mt-4 text-3xl font-bold">
        {journal ? "Journal" : "Today"}
      </h1>
      <p role="status" className="my-4 text-hf-secondary">
        {message}
      </p>
      {message.startsWith("Sign") ? (
        <div className="flex gap-5 text-hf-primary">
          <Link href="/login">Log in</Link>
          <Link href="/signup">Create account</Link>
        </div>
      ) : (
        message.startsWith("Couldn") && (
          <button
            className="text-hf-primary"
            onClick={() => again((n) => n + 1)}
          >
            Try again
          </button>
        )
      )}
    </main>
  );
}