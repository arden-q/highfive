"use client";

import { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import { Flame, Trophy, Users } from "lucide-react";
import { createClient } from "@/lib/supabase";
import MultiRound from "@/components/MultiRound";
import PeerReview from "@/components/PeerReview";

type LeaderboardRow = {
  userId: string;
  name: string;
  username: string | null;
  streak: number;
  totalCheckins: number;
  isMe: boolean;
};

type ChallengeGoal = {
  id: string;
  user_id: string;
  title: string;
  challenge_id: string;
  is_completed: boolean;
  display_name: string;
  username: string | null;
};

function getLocalDate(date: Date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function getPreviousDate(dateString: string) {
  const [year, month, day] = dateString.split("-").map(Number);
  const date = new Date(year, month - 1, day);
  date.setDate(date.getDate() - 1);
  return getLocalDate(date);
}

function calculateStreak(dates: Set<string>, today: string) {
  let current = dates.has(today) ? today : getPreviousDate(today);
  if (!dates.has(current)) return 0;

  let streak = 0;
  while (dates.has(current)) {
    streak++;
    current = getPreviousDate(current);
  }
  return streak;
}

function ChallengesContent() {
  const supabase = useMemo(() => createClient(), []);
  const searchParams = useSearchParams();
  const joinId = searchParams.get("join");

  const [userId, setUserId] = useState<string | null>(null);
  const [groups, saveGroups] = useState<
    { title: string; challenge_id: string }[]
  >([]);
  const [leaderboard, setLeaderboard] = useState<LeaderboardRow[]>([]);
  const [title, setTitle] = useState("");
  const [joinCode, setJoinCode] = useState(joinId || "");
  const [activeChallengeId, setActiveChallengeId] = useState<string | null>(
    joinId
  );
  const [entries, setEntries] = useState<ChallengeGoal[]>([]);
  const [loadingBoard, setLoadingBoard] = useState(true);
  const [loadingEntries, setLoadingEntries] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  const loadLeaderboard = useCallback(async () => {
    setLoadingBoard(true);
    setError("");

    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      setUserId(null);
      setLeaderboard([]);
      setLoadingBoard(false);
      return;
    }

    setUserId(user.id);

    const { data: followRows, error: followErr } = await supabase
      .from("follows")
      .select("following_id")
      .eq("follower_id", user.id);

    if (followErr) {
      setError(followErr.message);
      setLoadingBoard(false);
      return;
    }

    const memberIds = Array.from(
      new Set([user.id, ...(followRows || []).map((f) => f.following_id)])
    );

    const [profilesRes, checkinsRes] = await Promise.all([
      supabase
        .from("profiles")
        .select("id, display_name, username")
        .in("id", memberIds),
      supabase
        .from("goal_checkins")
        .select("user_id, checkin_date")
        .in("user_id", memberIds),
    ]);

    if (profilesRes.error) setError(profilesRes.error.message);
    if (checkinsRes.error) setError(checkinsRes.error.message);

    const profileMap = new Map<
      string,
      { display_name: string | null; username: string | null }
    >();
    for (const p of profilesRes.data || []) {
      profileMap.set(p.id, {
        display_name: p.display_name,
        username: p.username,
      });
    }

    const datesByUser = new Map<string, Set<string>>();
    const totalByUser = new Map<string, number>();

    for (const row of checkinsRes.data || []) {
      const set = datesByUser.get(row.user_id) || new Set<string>();
      set.add(row.checkin_date);
      datesByUser.set(row.user_id, set);
      totalByUser.set(row.user_id, (totalByUser.get(row.user_id) || 0) + 1);
    }

    const today = getLocalDate(new Date());
    const rows: LeaderboardRow[] = memberIds.map((id) => {
      const prof = profileMap.get(id);
      return {
        userId: id,
        name: prof?.display_name || prof?.username || "Highfive member",
        username: prof?.username || null,
        streak: calculateStreak(datesByUser.get(id) || new Set<string>(), today),
        totalCheckins: totalByUser.get(id) || 0,
        isMe: id === user.id,
      };
    });

    rows.sort((a, b) => {
      if (b.streak !== a.streak) return b.streak - a.streak;
      return b.totalCheckins - a.totalCheckins;
    });

    setLeaderboard(rows);
    setLoadingBoard(false);
  }, [supabase]);

  const loadChallenge = useCallback(
    async (challengeId: string) => {
      setLoadingEntries(true);
      setError("");

      const { data: goalsData, error: goalsErr } = await supabase
        .from("goals")
        .select("id, user_id, title, challenge_id, is_completed")
        .eq("challenge_id", challengeId);

      if (goalsErr) {
        setError(goalsErr.message);
        setLoadingEntries(false);
        return;
      }

      const rows = goalsData || [];
      const userIds = Array.from(new Set(rows.map((r) => r.user_id)));
      const profileMap = new Map<
        string,
        { display_name: string | null; username: string | null }
      >();

      if (userIds.length > 0) {
        const { data: profiles } = await supabase
          .from("profiles")
          .select("id, display_name, username")
          .in("id", userIds);

        for (const p of profiles || []) {
          profileMap.set(p.id, {
            display_name: p.display_name,
            username: p.username,
          });
        }
      }

      setEntries(
        rows.map((r) => ({
          ...r,
          display_name:
            profileMap.get(r.user_id)?.display_name ||
            profileMap.get(r.user_id)?.username ||
            "Member",
          username: profileMap.get(r.user_id)?.username || null,
        }))
      );
      setActiveChallengeId(challengeId);
      setJoinCode(challengeId);
      setLoadingEntries(false);
    },
    [supabase]
  );

  useEffect(() => {
    loadLeaderboard();
  }, [loadLeaderboard]);

  useEffect(() => {
    if (!userId) return;
    let valid = true;
    void (async () => {
      const { data } = await supabase
        .from("goals")
        .select("title,challenge_id")
        .eq("user_id", userId)
        .eq("goal_type", "competition")
        .not("challenge_id", "is", null)
        .order("created_at", { ascending: false });
      if (!valid || !data) return;
      const list = Array.from(
        new Map(data.map((g) => [g.challenge_id, g])).values()
      );
      saveGroups(list);
      if (!activeChallengeId && list.length) {
        void loadChallenge(list[0].challenge_id);
      } else if (
        activeChallengeId &&
        list.some((g) => g.challenge_id === activeChallengeId) &&
        !entries.length &&
        !loadingEntries
      ) {
        void loadChallenge(activeChallengeId);
      }
    })();
    return () => {
      valid = false;
    };
  }, [userId, activeChallengeId, entries.length, loadingEntries, loadChallenge, supabase]);

  async function createGroupChallenge() {
    if (!userId || !title.trim()) return;
    setError("");
    setMessage("");

    const newChallengeId = crypto.randomUUID();
    const { error: insErr } = await supabase.from("goals").insert({
      user_id: userId,
      title: title.trim(),
      detail: "Group challenge",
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
    setMessage("Group challenge created! Share the invite link with friends.");
    await loadChallenge(newChallengeId);
  }

  async function joinGroupChallenge() {
    if (!userId || !joinCode.trim()) return;
    setError("");
    setMessage("");

    const code = joinCode.trim();
    if (groups.some((g) => g.challenge_id === code)) {
      await loadChallenge(code);
      return;
    }
    const { data: existing } = await supabase
      .from("goals")
      .select("id, title")
      .eq("challenge_id", code)
      .limit(1);

    const challengeTitle =
      existing && existing.length > 0 ? existing[0].title : "Group Challenge";

    const { error: insErr } = await supabase.from("goals").insert({
      user_id: userId,
      title: challengeTitle,
      detail: "Group challenge",
      category: "Personal",
      goal_type: "competition",
      is_completed: false,
      challenge_id: code,
    });

    if (insErr) {
      setError(insErr.message);
      return;
    }

    setMessage("Joined the group. Open a round to lock your goals.");
    await loadChallenge(code);
  }

  function copyInviteLink() {
    if (!activeChallengeId) return;
    const origin =
      location.protocol === "capacitor:"
        ? process.env.NEXT_PUBLIC_SITE_URL
        : window.location.origin;
    if (!origin) {
      setMessage("Share this challenge code: " + activeChallengeId);
      return;
    }
    const url = `${origin}/challenges?join=${activeChallengeId}`;
    navigator.clipboard.writeText(url);
    setMessage("Invite link copied!");
  }

  return (
    <main className="min-h-screen bg-hf-bg px-5 py-8 pb-24 text-hf-text">
      <div className="mx-auto max-w-2xl">
        <header className="mb-8 flex items-start justify-between gap-4">
          <div>
            <h1 className="inline-flex items-center gap-2 text-3xl font-bold tracking-tight text-hf-text">
              Competitions
              <span
                aria-hidden="true"
                className="inline-block h-2.5 w-2.5 rounded-full bg-hf-primary"
              />
            </h1>
            <p className="mt-1 text-sm text-hf-secondary">
              Set your goals, share proof and vote on each commitment.
            </p>
          </div>

          <Link
            href="/feed"
            className="shrink-0 whitespace-nowrap pt-1 text-sm font-semibold text-hf-primary hover:opacity-80"
          >
            Feed →
          </Link>
        </header>

        {error && (
          <p className="mb-4 rounded-2xl border border-hf-border bg-[var(--hf-danger-bg)] p-3.5 text-sm text-[var(--hf-danger)]">
            {error}
          </p>
        )}
        {message && (
          <p className="mb-4 rounded-2xl border border-hf-border bg-hf-surface p-3.5 text-sm font-medium text-hf-primary">
            {message}
          </p>
        )}

        {groups.length > 0 && (
          <label className="mb-4 block text-sm text-hf-secondary">
            Your groups
            <select
              className="mt-2 w-full rounded-xl bg-hf-surface p-3 text-hf-text"
              value={activeChallengeId || ""}
              disabled={loadingEntries}
              onChange={(e) => void loadChallenge(e.target.value)}
            >
              {groups.map((g) => (
                <option key={g.challenge_id} value={g.challenge_id}>
                  {g.title}
                </option>
              ))}
            </select>
          </label>
        )}

        {activeChallengeId && (
          <section className="rounded-3xl border border-hf-border bg-hf-card p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-base font-bold text-hf-text">
                Group board ({entries.length})
              </h2>
              <button
                type="button"
                onClick={copyInviteLink}
                className="rounded-full bg-hf-surface px-3.5 py-1.5 text-xs font-semibold text-hf-primary hover:bg-hf-surface-hover"
              >
                Copy invite link
              </button>
            </div>
            <p className="mt-1 text-[11px] text-hf-secondary">
              Code: {activeChallengeId}
            </p>

            {userId &&
              !loadingEntries &&
              entries.some((entry) => entry.user_id === userId) && (
                <MultiRound
                  key={activeChallengeId + userId}
                  code={activeChallengeId}
                  me={userId}
                  people={entries}
                />
              )}

            {loadingEntries ? (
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
                    className="flex items-center justify-between rounded-2xl border border-hf-border bg-hf-surface px-4 py-3 text-sm"
                  >
                    <Link
                      href={`/profile/${entry.user_id}`}
                      className="font-semibold text-hf-text hover:underline"
                    >
                      {entry.display_name}
                      {entry.username ? ` (@${entry.username})` : ""}
                    </Link>
                    <span
                      className={`rounded-full px-3 py-1 text-xs font-semibold ${
                        entry.is_completed
                          ? "bg-hf-primary text-white"
                          : "bg-hf-card text-hf-secondary"
                      }`}
                    >
                      {entry.is_completed ? "Proof uploaded" : "In progress"}
                    </span>
                  </div>
                ))}
              </div>
            )}

            {userId && entries.some((entry) => entry.user_id === userId) && (
              <PeerReview
                key={activeChallengeId + userId}
                code={activeChallengeId}
                me={userId}
                people={entries}
              />
            )}
          </section>
        )}

        <details
          className="my-5"
          key={groups.length ? "joined" : "first"}
          open={groups.length === 0}
        >
          <summary className="mb-3 font-semibold text-hf-primary">
            Create or join a group
          </summary>
          <section className="mb-5 rounded-3xl border border-hf-border bg-hf-card p-5">
            <div className="flex items-center gap-2">
              <Users className="h-4 w-4 text-hf-primary" />
              <h2 className="text-base font-bold text-hf-text">
                Start a group challenge
              </h2>
            </div>
            <p className="mt-1 text-xs text-hf-secondary">
              Create an open challenge code anyone with the link can join.
            </p>
            <div className="mt-3 flex gap-2">
              <input
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g., 7-day study & proof run"
                className="flex-1 rounded-xl border border-hf-border bg-hf-surface px-4 py-2.5 text-sm text-hf-text placeholder:text-hf-secondary/70 outline-none focus:border-hf-primary"
              />
              <button
                type="button"
                onClick={createGroupChallenge}
                disabled={!title.trim() || !userId}
                className="rounded-xl bg-hf-primary px-4 py-2.5 text-sm font-semibold text-white hover:bg-hf-primary-hover disabled:opacity-50"
              >
                Create
              </button>
            </div>
          </section>

          <section className="mb-6 rounded-3xl border border-hf-border bg-hf-card p-5">
            <h2 className="text-base font-bold text-hf-text">
              Join a group challenge
            </h2>
            <div className="mt-3 flex gap-2">
              <input
                value={joinCode}
                onChange={(e) => setJoinCode(e.target.value)}
                placeholder="Paste challenge code..."
                className="flex-1 rounded-xl border border-hf-border bg-hf-surface px-4 py-2.5 text-sm text-hf-text placeholder:text-hf-secondary/70 outline-none focus:border-hf-primary"
              />
              <button
                type="button"
                onClick={joinGroupChallenge}
                disabled={!joinCode.trim() || !userId}
                className="rounded-xl bg-hf-surface px-4 py-2.5 text-sm font-semibold text-hf-deep hover:bg-hf-surface-hover disabled:opacity-50"
              >
                Join
              </button>
            </div>
          </section>
        </details>

        <details>
          <summary className="mb-3 text-hf-secondary">
            Friends’ activity
          </summary>
          <section className="mb-6 rounded-3xl border border-hf-border bg-hf-card p-5">
            <div className="mb-3 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Trophy className="h-4 w-4 text-hf-primary" />
                <h2 className="text-base font-bold text-hf-text">
                  Streak leaderboard
                </h2>
              </div>
              <Link
                href="/friends"
                className="text-xs font-semibold text-hf-primary hover:underline"
              >
                Manage friends →
              </Link>
            </div>

            {loadingBoard ? (
              <p className="py-4 text-sm text-hf-secondary">
                Loading leaderboard...
              </p>
            ) : !userId ? (
              <p className="py-4 text-sm text-hf-secondary">
                Sign in to see your streak and compare with friends.
              </p>
            ) : (
              <div className="space-y-2">
                {leaderboard.map((row, idx) => (
                  <div
                    key={row.userId}
                    className="flex items-center justify-between gap-3 rounded-2xl border border-hf-border bg-hf-surface px-4 py-3 text-sm"
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <span className="w-5 text-xs font-bold text-hf-secondary">
                        #{idx + 1}
                      </span>
                      <Link
                        href={row.isMe ? "/profile" : `/profile/${row.userId}`}
                        className="truncate font-semibold text-hf-text hover:underline"
                      >
                        {row.name}
                        {row.isMe ? " (You)" : ""}
                      </Link>
                    </div>

                    <div className="flex shrink-0 items-center gap-3">
                      <span className="text-xs text-hf-secondary">
                        {row.totalCheckins} check-ins
                      </span>
                      <span className="inline-flex items-center gap-1 rounded-full bg-hf-card px-3 py-1 text-xs font-bold text-hf-primary">
                        <Flame className="h-3.5 w-3.5" />
                        {row.streak}d
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        </details>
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