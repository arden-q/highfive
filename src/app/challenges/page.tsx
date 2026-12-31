"use client";

import { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { AppHeader } from "@/components/BottomNav";
import Link from "next/link";
import {
  ChevronDown,
  ChevronUp,
  Flame,
  Plus,
  Trash2,
  Trophy,
  Users,
  X,
} from "lucide-react";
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

type GroupItem = {
  title: string;
  challenge_id: string;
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
  const [groups, setGroups] = useState<GroupItem[]>([]);
  const [countsByGroup, setCountsByGroup] = useState<Record<string, number>>(
    {},
  );
  const [leaderboard, setLeaderboard] = useState<LeaderboardRow[]>([]);
  const [title, setTitle] = useState("");
  const [joinCode, setJoinCode] = useState(joinId || "");
  const [activeChallengeId, setActiveChallengeId] = useState<string | null>(
    joinId,
  );
  const [boardMinimized, setBoardMinimized] = useState(false);
  const [showCreateBox, setShowCreateBox] = useState(false);
  const [entries, setEntries] = useState<ChallengeGoal[]>([]);
  const [loadingBoard, setLoadingBoard] = useState(true);
  const [loadingEntries, setLoadingEntries] = useState(false);
  const [busyGroupId, setBusyGroupId] = useState<string | null>(null);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  const refreshGroupCounts = useCallback(
    async (groupList: GroupItem[]) => {
      if (groupList.length === 0) {
        setCountsByGroup({});
        return;
      }

      const ids = groupList.map((g) => g.challenge_id);
      const { data } = await supabase
        .from("goals")
        .select("challenge_id")
        .in("challenge_id", ids);

      const nextCounts: Record<string, number> = {};
      for (const id of ids) {
        nextCounts[id] = 0;
      }
      for (const row of data || []) {
        if (row.challenge_id) {
          nextCounts[row.challenge_id] = (nextCounts[row.challenge_id] || 0) + 1;
        }
      }
      setCountsByGroup(nextCounts);
    },
    [supabase],
  );

  const upsertGroup = useCallback(
    (group: GroupItem) => {
      setGroups((prev) => {
        const filtered = prev.filter(
          (g) => g.challenge_id !== group.challenge_id,
        );
        const updated = [group, ...filtered];
        void refreshGroupCounts(updated);
        return updated;
      });
    },
    [refreshGroupCounts],
  );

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
      new Set([user.id, ...(followRows || []).map((f) => f.following_id)]),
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

    if (profilesRes.error || checkinsRes.error) {
      setError(profilesRes.error?.message || checkinsRes.error?.message || "");
      setLoadingBoard(false);
      return;
    }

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
        streak: calculateStreak(
          datesByUser.get(id) || new Set<string>(),
          today,
        ),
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
      setBoardMinimized(false);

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
          id: r.id,
          user_id: r.user_id,
          title: r.title,
          challenge_id: r.challenge_id || challengeId,
          is_completed: Boolean(r.is_completed),
          display_name:
            profileMap.get(r.user_id)?.display_name ||
            profileMap.get(r.user_id)?.username ||
            "Member",
          username: profileMap.get(r.user_id)?.username || null,
        })),
      );
      setActiveChallengeId(challengeId);
      setJoinCode(challengeId);
      setCountsByGroup((prev) => ({ ...prev, [challengeId]: rows.length }));
      setLoadingEntries(false);
    },
    [supabase],
  );

  useEffect(() => {
    void loadLeaderboard();
  }, [loadLeaderboard]);

  useEffect(() => {
    if (!userId) return;
    let active = true;

    void (async () => {
      const { data } = await supabase
        .from("goals")
        .select("title, challenge_id")
        .eq("user_id", userId)
        .eq("goal_type", "competition")
        .not("challenge_id", "is", null)
        .order("created_at", { ascending: false });

      if (!active || !data) return;

      const uniqueGroups = Array.from(
        new Map(
          data
            .filter((g): g is { title: string; challenge_id: string } =>
              Boolean(g.challenge_id),
            )
            .map((g) => [
              g.challenge_id,
              { title: g.title, challenge_id: g.challenge_id },
            ]),
        ).values(),
      );

      setGroups(uniqueGroups);
      void refreshGroupCounts(uniqueGroups);

      if (joinId) {
        void loadChallenge(joinId);
      } else if (uniqueGroups.length === 0) {
        setShowCreateBox(true);
      }
    })();

    return () => {
      active = false;
    };
  }, [userId, joinId, loadChallenge, refreshGroupCounts, supabase]);

  async function createGroupChallenge() {
    if (!userId || !title.trim()) return;
    setError("");
    setMessage("");

    const trimmedTitle = title.trim();
    const newChallengeId = crypto.randomUUID();

    const { error: insErr } = await supabase.from("goals").insert({
      user_id: userId,
      title: trimmedTitle,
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
    setShowCreateBox(false);
    upsertGroup({ title: trimmedTitle, challenge_id: newChallengeId });
    setMessage("Competition created! Share the invite link with friends.");
    await loadChallenge(newChallengeId);
  }

  async function joinGroupChallenge() {
    if (!userId || !joinCode.trim()) return;
    setError("");
    setMessage("");

    const code = joinCode.trim();
    const existingGroup = groups.find((g) => g.challenge_id === code);
    if (existingGroup) {
      setShowCreateBox(false);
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

    setShowCreateBox(false);
    upsertGroup({ title: challengeTitle, challenge_id: code });
    setMessage("Joined competition.");
    await loadChallenge(code);
  }

  async function removeGroupChallenge(challengeId: string) {
    if (!userId) return;
    setBusyGroupId(challengeId);
    setError("");
    setMessage("");

    const { error: delErr } = await supabase
      .from("goals")
      .delete()
      .eq("user_id", userId)
      .eq("challenge_id", challengeId);

    setBusyGroupId(null);

    if (delErr) {
      setError(delErr.message);
      return;
    }

    const remaining = groups.filter((g) => g.challenge_id !== challengeId);
    setGroups(remaining);
    void refreshGroupCounts(remaining);
    setMessage("Removed competition.");

    if (activeChallengeId === challengeId) {
      setActiveChallengeId(null);
      setEntries([]);
    }
  }

  async function copyInviteLink() {
    if (!activeChallengeId || typeof window === "undefined") return;
    const origin =
      window.location.protocol === "capacitor:"
        ? process.env.NEXT_PUBLIC_SITE_URL
        : window.location.origin;

    if (!origin) {
      setMessage("Share this challenge code: " + activeChallengeId);
      return;
    }

    const url = `${origin}/challenges?join=${activeChallengeId}`;
    try {
      await navigator.clipboard.writeText(url);
      setMessage("Invite link copied!");
    } catch {
      setMessage("Share this link: " + url);
    }
  }

  const activeGroup = groups.find(
    (g) => g.challenge_id === activeChallengeId,
  );
  const listGroups = groups.filter((g) => g.challenge_id !== activeChallengeId);

  return (
    <main className="min-h-screen bg-hf-bg px-5 py-8 pb-24 text-hf-text">
      <div className="mx-auto max-w-2xl">
        <AppHeader />

        <div className="mb-5 flex items-center justify-between gap-3">
          <h1 className="text-[clamp(27px,8vw,34px)] font-bold">
            Competitions
          </h1>
          <button
            type="button"
            onClick={() => setShowCreateBox((prev) => !prev)}
            className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-hf-primary px-4 py-2 text-xs font-semibold text-white hover:bg-hf-primary-hover"
          >
            <Plus className="h-3.5 w-3.5" />
            {showCreateBox ? "Close form" : "New / Join"}
          </button>
        </div>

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

        {showCreateBox && (
          <section className="mb-6 space-y-4 rounded-3xl border border-hf-border bg-hf-card p-5">
            <div>
              <div className="flex items-center gap-2">
                <Users className="h-4 w-4 text-hf-primary" />
                <h2 className="text-base font-bold text-hf-text">
                  Create a competition
                </h2>
              </div>
              <div className="mt-3 flex gap-2">
                <input
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g., 7-day study sprint"
                  className="flex-1 rounded-xl border border-hf-border bg-hf-surface px-4 py-2.5 text-sm text-hf-text placeholder:text-hf-secondary/70 outline-none focus:border-hf-primary"
                />
                <button
                  type="button"
                  onClick={() => void createGroupChallenge()}
                  disabled={!title.trim() || !userId}
                  className="rounded-xl bg-hf-primary px-4 py-2.5 text-sm font-semibold text-white hover:bg-hf-primary-hover disabled:opacity-50"
                >
                  Create
                </button>
              </div>
            </div>

            <div className="border-t border-hf-border pt-4">
              <h2 className="text-sm font-bold text-hf-text">
                Or join with a code
              </h2>
              <div className="mt-2.5 flex gap-2">
                <input
                  value={joinCode}
                  onChange={(e) => setJoinCode(e.target.value)}
                  placeholder="Paste competition code..."
                  className="flex-1 rounded-xl border border-hf-border bg-hf-surface px-4 py-2.5 text-sm text-hf-text placeholder:text-hf-secondary/70 outline-none focus:border-hf-primary"
                />
                <button
                  type="button"
                  onClick={() => void joinGroupChallenge()}
                  disabled={!joinCode.trim() || !userId}
                  className="rounded-xl bg-hf-surface px-4 py-2.5 text-sm font-semibold text-hf-text hover:bg-hf-surface-hover disabled:opacity-50"
                >
                  Join
                </button>
              </div>
            </div>
          </section>
        )}

        {activeChallengeId && (
          <section className="mb-6 rounded-3xl border border-hf-border bg-hf-card p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-bold text-hf-text">
                  {activeGroup?.title || "Competition"} ({entries.length})
                </h2>
                <p className="mt-0.5 text-[11px] text-hf-secondary">
                  Code: {activeChallengeId}
                </p>
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => void copyInviteLink()}
                  className="rounded-full bg-hf-surface px-3 py-1.5 text-xs font-semibold text-hf-primary hover:bg-hf-surface-hover"
                >
                  Copy link
                </button>

                <button
                  type="button"
                  onClick={() => setBoardMinimized((prev) => !prev)}
                  className="inline-flex items-center gap-1 rounded-full bg-hf-surface px-3 py-1.5 text-xs font-semibold text-hf-text hover:bg-hf-surface-hover"
                >
                  {boardMinimized ? (
                    <>
                      <ChevronDown className="h-3.5 w-3.5" />
                      Expand
                    </>
                  ) : (
                    <>
                      <ChevronUp className="h-3.5 w-3.5" />
                      Minimize
                    </>
                  )}
                </button>

                <button
                  type="button"
                  aria-label="Close competition board"
                  onClick={() => {
                    setActiveChallengeId(null);
                    setBoardMinimized(false);
                  }}
                  className="inline-flex h-8 w-8 items-center justify-center rounded-full text-hf-secondary hover:bg-hf-surface hover:text-hf-text"
                >
                  <X className="h-4 w-4" />
                </button>

                <button
                  type="button"
                  aria-label="Delete competition"
                  disabled={busyGroupId === activeChallengeId}
                  onClick={() => void removeGroupChallenge(activeChallengeId)}
                  className="inline-flex h-8 w-8 items-center justify-center rounded-full text-hf-secondary hover:bg-[var(--hf-danger-bg)] hover:text-[var(--hf-danger)] disabled:opacity-40"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            </div>

            {!boardMinimized && (
              <div className="mt-4 space-y-4">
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
                  <p className="text-sm text-hf-secondary">Loading...</p>
                ) : entries.length === 0 ? (
                  <p className="text-sm text-hf-secondary">
                    No entries visible yet.
                  </p>
                ) : (
                  <div className="space-y-2">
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
                          {entry.is_completed
                            ? "Proof uploaded"
                            : "In progress"}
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
              </div>
            )}
          </section>
        )}

        {listGroups.length > 0 && (
          <section className="mb-6">
            <h2 className="mb-2.5 text-sm font-semibold text-hf-secondary">
              Your competitions ({listGroups.length})
            </h2>
            <div className="space-y-2">
              {listGroups.map((g) => {
                const memberCount = countsByGroup[g.challenge_id] ?? 1;

                return (
                  <div
                    key={g.challenge_id}
                    className="flex items-center justify-between gap-3 rounded-2xl border border-hf-border bg-hf-card px-4 py-3 transition hover:bg-hf-surface"
                  >
                    <button
                      type="button"
                      onClick={() => void loadChallenge(g.challenge_id)}
                      className="min-w-0 flex-1 text-left"
                    >
                      <p className="truncate text-sm font-bold text-hf-text">
                        {g.title}
                      </p>
                      <p className="mt-0.5 text-[11px] text-hf-secondary">
                        Code: {g.challenge_id.slice(0, 8)} · {memberCount}{" "}
                        {memberCount === 1 ? "member" : "members"}
                      </p>
                    </button>

                    <div className="flex shrink-0 items-center gap-2">
                      <button
                        type="button"
                        onClick={() => void loadChallenge(g.challenge_id)}
                        className="rounded-full bg-hf-surface px-3 py-1 text-xs font-semibold text-hf-primary"
                      >
                        Open
                      </button>

                      <button
                        type="button"
                        aria-label={`Delete ${g.title}`}
                        disabled={busyGroupId === g.challenge_id}
                        onClick={() => void removeGroupChallenge(g.challenge_id)}
                        className="inline-flex h-8 w-8 items-center justify-center rounded-full text-hf-secondary hover:bg-[var(--hf-danger-bg)] hover:text-[var(--hf-danger)] disabled:opacity-40"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        )}

        <details className="my-5">
          <summary className="mb-3 cursor-pointer text-hf-secondary">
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