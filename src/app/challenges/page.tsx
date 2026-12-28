"use client";

import { Suspense, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import { createClient } from "@/lib/supabase";

type ChallengeGoal = {
  id: string;
  user_id: string;
  title: string;
  challenge_id: string;
  is_completed: boolean;
  display_name: string;
  username: string | null;
};

function ChallengesContent() {
  const supabase = useMemo(() => createClient(), []);
  const searchParams = useSearchParams();
  const joinId = searchParams.get("join");

  const [userId, setUserId] = useState<string | null>(null);
  const [title, setTitle] = useState("");
  const [joinCode, setJoinCode] = useState(joinId || "");
  const [activeChallengeId, setActiveChallengeId] = useState<string | null>(
    joinId
  );
  const [entries, setEntries] = useState<ChallengeGoal[]>([]);
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    supabase.auth.getUser().then(({ data: { user } }) => {
      if (user) setUserId(user.id);
    });
  }, [supabase]);

  async function loadChallenge(challengeId: string) {
    setLoading(true);
    setError("");

    const { data: goalsData, error: goalsErr } = await supabase
      .from("goals")
      .select("id, user_id, title, challenge_id, is_completed")
      .eq("challenge_id", challengeId);

    if (goalsErr) {
      setError(goalsErr.message);
      setLoading(false);
      return;
    }

    const rows = goalsData || [];
    const userIds = [...new Set(rows.map((r) => r.user_id))];
    const profileMap: Record<
      string,
      { display_name: string | null; username: string | null }
    > = {};

    if (userIds.length > 0) {
      const { data: profiles } = await supabase
        .from("profiles")
        .select("id, display_name, username")
        .in("id", userIds);

      for (const p of profiles || []) {
        profileMap[p.id] = {
          display_name: p.display_name,
          username: p.username,
        };
      }
    }

    setEntries(
      rows.map((r) => ({
        ...r,
        display_name:
          profileMap[r.user_id]?.display_name ||
          profileMap[r.user_id]?.username ||
          "Member",
        username: profileMap[r.user_id]?.username || null,
      }))
    );
    setActiveChallengeId(challengeId);
    setLoading(false);
  }

  useEffect(() => {
    if (joinId) loadChallenge(joinId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [joinId]);

  async function createChallenge() {
    if (!userId || !title.trim()) return;
    setError("");
    setMessage("");

    const newChallengeId = crypto.randomUUID();
    const { error: insErr } = await supabase.from("goals").insert({
      user_id: userId,
      title: title.trim(),
      detail: "Friend challenge",
      category: "Personal",
      goal_type: "competition",
      is_completed: false,
      challenge_id: newChallengeId,
    });

    if (insErr) {
      setError(insErr.message);
      return;
    }

    setTitle("");
    setJoinCode(newChallengeId);
    setMessage("Challenge created! Share the code or link with friends.");
    await loadChallenge(newChallengeId);
  }

  async function joinChallenge() {
    if (!userId || !joinCode.trim()) return;
    setError("");
    setMessage("");

    const code = joinCode.trim();
    const { data: existing } = await supabase
      .from("goals")
      .select("id, title")
      .eq("challenge_id", code)
      .limit(1);

    const challengeTitle =
      existing && existing.length > 0 ? existing[0].title : "Friend Challenge";

    const { error: insErr } = await supabase.from("goals").insert({
      user_id: userId,
      title: challengeTitle,
      detail: "Friend challenge",
      category: "Personal",
      goal_type: "competition",
      is_completed: false,
      challenge_id: code,
    });

    if (insErr) {
      setError(insErr.message);
      return;
    }

    setMessage("Joined! Upload proof from your dashboard to finish.");
    await loadChallenge(code);
  }

  function copyInviteLink() {
    if (!activeChallengeId) return;
    const url = `${window.location.origin}/challenges?join=${activeChallengeId}`;
    navigator.clipboard.writeText(url);
    setMessage("Invite link copied!");
  }

  return (
    <main className="min-h-screen bg-hf-bg px-5 py-8 pb-24 text-hf-text">
      <div className="mx-auto max-w-2xl">
        <header className="mb-8 flex items-center justify-between">
          <div>
            <h1 className="text-3xl font-bold tracking-tight">
              Challenges <span className="text-hf-primary">✳</span>
            </h1>
            <p className="mt-1 text-sm text-hf-secondary">
              Do a competition goal together with friends.
            </p>
          </div>
          <Link
            href="/"
            className="text-sm font-semibold text-[#777c70] hover:text-hf-text"
          >
            ← Dashboard
          </Link>
        </header>

        {error && (
          <p className="mb-4 rounded-xl bg-[#fceeee] p-3 text-sm text-[#b94c4c]">
            {error}
          </p>
        )}
        {message && (
          <p className="mb-4 rounded-xl bg-[#eaf4eb] p-3 text-sm text-[#43835e]">
            {message}
          </p>
        )}

        <section className="mb-5 rounded-3xl border border-hf-border bg-hf-card p-5">
          <h2 className="text-base font-bold">Start a new challenge</h2>
          <div className="mt-3 flex gap-2">
            <input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g., Read 20 pages today"
              className="flex-1 rounded-xl border border-hf-border bg-hf-bg px-4 py-2.5 text-sm outline-none focus:border-hf-primary"
            />
            <button
              onClick={createChallenge}
              disabled={!title.trim()}
              className="rounded-xl bg-hf-primary px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50"
            >
              Create
            </button>
          </div>
        </section>

        <section className="mb-6 rounded-3xl border border-hf-border bg-hf-card p-5">
          <h2 className="text-base font-bold">Join a friend&apos;s challenge</h2>
          <div className="mt-3 flex gap-2">
            <input
              value={joinCode}
              onChange={(e) => setJoinCode(e.target.value)}
              placeholder="Paste challenge code..."
              className="flex-1 rounded-xl border border-hf-border bg-hf-bg px-4 py-2.5 text-sm outline-none focus:border-hf-primary"
            />
            <button
              onClick={joinChallenge}
              disabled={!joinCode.trim()}
              className="rounded-xl bg-hf-surface px-4 py-2.5 text-sm font-semibold text-hf-primary disabled:opacity-50"
            >
              Join
            </button>
          </div>
        </section>

        {activeChallengeId && (
          <section className="rounded-3xl border border-hf-border bg-hf-card p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-base font-bold">Challenge leaderboard</h2>
              <button
                onClick={copyInviteLink}
                className="rounded-full bg-hf-surface px-3.5 py-1.5 text-xs font-semibold text-[#557059]"
              >
                Copy invite link
              </button>
            </div>
            <p className="mt-1 text-[11px] text-hf-secondary">
              Code: {activeChallengeId}
            </p>

            {loading ? (
              <p className="mt-4 text-sm text-hf-secondary">Loading...</p>
            ) : entries.length === 0 ? (
              <p className="mt-4 text-sm text-hf-secondary">
                No entries visible yet.
              </p>
            ) : (
              <div className="mt-4 space-y-2">
                {entries.map((entry) => (
                  <div
                    key={entry.id}
                    className="flex items-center justify-between rounded-2xl bg-[#f5f4ec] px-4 py-3 text-sm"
                  >
                    <Link
                      href={`/profile/${entry.user_id}`}
                      className="font-semibold hover:underline"
                    >
                      {entry.display_name}
                      {entry.username ? ` (@${entry.username})` : ""}
                    </Link>
                    <span
                      className={`rounded-full px-3 py-1 text-xs font-semibold ${
                        entry.is_completed
                          ? "bg-hf-surface text-[#43835e]"
                          : "bg-hf-surface text-[#92794e]"
                      }`}
                    >
                      {entry.is_completed ? "✓ Proof uploaded" : "In progress"}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </section>
        )}
      </div>
    </main>
  );
}

export default function ChallengesPage() {
  return (
    <Suspense
      fallback={
        <main className="min-h-screen bg-hf-bg px-5 py-12 text-center text-sm text-hf-secondary">
          Loading challenges...
        </main>
      }
    >
      <ChallengesContent />
    </Suspense>
  );
}
