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
  initial: State;
  save: (data: State) => Promise<void>;
};
export default function PrivateDay({ journal = false }: { journal?: boolean }) {
  const [ready, setReady] = useState<Ready | null>(null);
  const [message, setMessage] = useState("Opening your day…");
  const [retry, again] = useState(0);
  useEffect(() => {
    const db = createClient();
    let active = true,
      owner = "",
      generation = 0;
    function clear(text: string) {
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
        const [store, g, m] = await Promise.all([
          ownerStore((name, args) => db.rpc(name, args), id),
          db
            .from("goals")
            .select("id,title,weekly_commitment")
            .eq("user_id", id)
            .eq("goal_type", "personal"),
          db
            .from("goal_milestones")
            .select("goal_id,title,status")
            .eq("user_id", id),
        ]);
        if (!current()) return;
        if (g.error || m.error) throw Error("Goals unavailable");
        const goals = g.data.map((x) => ({
          id: x.id,
          title: x.title,
          weekly: x.weekly_commitment ?? 0,
          steps: m.data
            .filter((y) => y.goal_id === x.id)
            .map((y) => ({ title: y.title, done: y.status === "completed" })),
        }));
        void syncDevice(id, store.initial.items);
        setReady({
          owner: id,
          initial: {
            ...store.initial,
            goals,
            light: document.documentElement.classList.contains("light"),
          },
          async save(state) {
            if (owner !== id) throw Error("Session changed");
            await store.save({ ...state, goals: [], light: false });
            if (owner === id) void syncDevice(id, state.items);
          },
        });
      } catch {
        if (current())
          clear(
            "Couldn’t open your planner. Check your connection and the private planner database setup.",
          );
      }
    }
    const {
      data: { subscription },
    } = db.auth.onAuthStateChange((_event, session) => {
      if (!active) return;
      const next = session?.user.id ?? "";
      if (!next) {
        owner = "";
        generation++;
        clear("Sign in to open your private planner.");
        return;
      }
      if (next === owner) return;
      owner = next;
      const run = ++generation;
      clear("Opening your day…");
      setTimeout(() => {
        if (active && run === generation) void open(next, run);
      }, 0);
    });
    return () => {
      active = false;
      generation++;
      subscription.unsubscribe();
    };
  }, [retry]);
  if (ready)
    return (
      <App
        key={ready.owner}
        owner={ready.owner}
        initial={ready.initial}
        save={ready.save}
        journal={journal}
      />
    );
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
