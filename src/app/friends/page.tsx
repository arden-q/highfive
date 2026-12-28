"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Search, UserPlus, UserCheck } from "lucide-react";
import { createClient } from "@/lib/supabase";
import PageHeader from "@/components/PageHeader";

type FriendProfile = {
  id: string;
  username: string | null;
  display_name: string | null;
  bio: string | null;
  avatar_url: string | null;
};

type FollowRow = {
  follower_id: string;
  following_id: string;
};

export default function FriendsPage() {
  const supabase = useMemo(() => createClient(), []);

  const [meId, setMeId] = useState<string | null>(null);
  const [profiles, setProfiles] = useState<FriendProfile[]>([]);
  const [follows, setFollows] = useState<FollowRow[]>([]);
  const [query, setQuery] = useState("");
  const [tab, setTab] = useState<"Discover" | "Following" | "Followers">("Discover");
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState("");

  const loadData = useCallback(async () => {
    setError("");
    setLoading(true);

    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      setMeId(null);
      setProfiles([]);
      setFollows([]);
      setLoading(false);
      return;
    }

    setMeId(user.id);

    const [profilesRes, followsRes] = await Promise.all([
      supabase
        .from("profiles")
        .select("id, username, display_name, bio, avatar_url")
        .order("display_name", { ascending: true }),

      supabase.from("follows").select("follower_id, following_id"),
    ]);

    if (profilesRes.error) setError(profilesRes.error.message);
    else setProfiles((profilesRes.data || []) as FriendProfile[]);

    if (followsRes.error) setError(followsRes.error.message);
    else setFollows((followsRes.data || []) as FollowRow[]);

    setLoading(false);
  }, [supabase]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const followingSet = useMemo(() => {
    const set = new Set<string>();
    if (!meId) return set;
    for (const f of follows) {
      if (f.follower_id === meId) set.add(f.following_id);
    }
    return set;
  }, [follows, meId]);

  const followerSet = useMemo(() => {
    const set = new Set<string>();
    if (!meId) return set;
    for (const f of follows) {
      if (f.following_id === meId) set.add(f.follower_id);
    }
    return set;
  }, [follows, meId]);

  async function toggleFollow(targetId: string) {
    if (!meId || targetId === meId) return;
    setBusyId(targetId);
    setError("");

    const isFollowing = followingSet.has(targetId);

    if (isFollowing) {
      const { error: delError } = await supabase
        .from("follows")
        .delete()
        .eq("follower_id", meId)
        .eq("following_id", targetId);

      if (delError) setError(delError.message);
      else {
        setFollows((prev) =>
          prev.filter(
            (f) => !(f.follower_id === meId && f.following_id === targetId)
          )
        );
      }
    } else {
      const { error: insError } = await supabase
        .from("follows")
        .insert({ follower_id: meId, following_id: targetId });

      if (insError) setError(insError.message);
      else {
        setFollows((prev) => [
          ...prev,
          { follower_id: meId, following_id: targetId },
        ]);
      }
    }

    setBusyId(null);
  }

  const visiblePeople = useMemo(() => {
    const q = query.trim().toLowerCase();

    return profiles.filter((person) => {
      if (person.id === meId) return false;
      if (tab === "Following" && !followingSet.has(person.id)) return false;
      if (tab === "Followers" && !followerSet.has(person.id)) return false;

      if (!q) return true;
      const nameMatch = (person.display_name || "").toLowerCase().includes(q);
      const userMatch = (person.username || "").toLowerCase().includes(q);
      const bioMatch = (person.bio || "").toLowerCase().includes(q);
      return nameMatch || userMatch || bioMatch;
    });
  }, [profiles, meId, tab, followingSet, followerSet, query]);

  return (
    <main className="min-h-screen bg-hf-bg px-5 py-8 pb-24 text-hf-text">
      <div className="mx-auto max-w-2xl">
        <PageHeader
          title="Friends"
          subtitle="Find friends and celebrate progress together."
        />

        {error && (
          <div className="mb-4 rounded-2xl border border-hf-border bg-[var(--hf-danger-bg)] p-4 text-sm text-[var(--hf-danger)]">
            {error}
          </div>
        )}

        {loading ? (
          <div className="rounded-3xl border border-hf-border bg-hf-card p-8 text-center text-sm text-hf-secondary">
            Loading people...
          </div>
        ) : !meId ? (
          <div className="rounded-3xl border border-hf-border bg-hf-card p-8 text-center">
            <p className="text-sm text-hf-secondary">
              Sign in to find and follow friends on Highfive.
            </p>
            <Link
              href="/login"
              className="mt-4 inline-block rounded-full bg-hf-primary px-5 py-2 text-sm font-semibold text-white hover:bg-hf-primary-hover"
            >
              Sign in
            </Link>
          </div>
        ) : (
          <>
            <div className="relative mb-4">
              <Search className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-hf-secondary" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search by name or @username..."
                className="w-full rounded-2xl border border-hf-border bg-hf-card py-3 pl-10 pr-4 text-sm text-hf-text placeholder:text-hf-secondary/70 outline-none focus:border-hf-primary"
              />
            </div>

            <div className="mb-5 flex gap-2 border-b border-hf-border pb-3">
              {(
                [
                  { key: "Discover", label: "Discover" },
                  {
                    key: "Following",
                    label: `Following (${followingSet.size})`,
                  },
                  {
                    key: "Followers",
                    label: `Followers (${followerSet.size})`,
                  },
                ] as const
              ).map((item) => (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => setTab(item.key)}
                  className={`rounded-full px-4 py-1.5 text-xs font-semibold whitespace-nowrap shrink-0 transition ${
                    tab === item.key
                      ? "bg-hf-primary text-white"
                      : "bg-hf-surface text-hf-secondary hover:text-hf-text"
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>

            {visiblePeople.length === 0 ? (
              <div className="rounded-3xl border border-hf-border bg-hf-card p-8 text-center text-sm text-hf-secondary">
                No members match this view yet.
              </div>
            ) : (
              <div className="space-y-3">
                {visiblePeople.map((person) => {
                  const isFollowing = followingSet.has(person.id);
                  const busy = busyId === person.id;
                  const personName =
                    person.display_name || person.username || "Highfive member";

                  return (
                    <div
                      key={person.id}
                      className="flex items-center justify-between gap-3 rounded-3xl border border-hf-border bg-hf-card p-4"
                    >
                      <Link
                        href={`/profile/${person.id}`}
                        className="flex min-w-0 flex-1 items-center gap-3 hover:opacity-90"
                      >
                        <div className="grid h-11 w-11 shrink-0 place-items-center overflow-hidden rounded-full border border-hf-border bg-hf-surface text-sm font-bold text-hf-primary">
                          {person.avatar_url ? (
                            <img
                              src={person.avatar_url}
                              alt={personName}
                              className="h-full w-full object-cover"
                            />
                          ) : (
                            personName.charAt(0).toUpperCase()
                          )}
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-bold text-hf-text">
                            {personName}
                          </p>
                          <p className="truncate text-xs text-hf-secondary">
                            @{person.username || "username"}
                          </p>
                          {person.bio && (
                            <p className="mt-1 line-clamp-1 text-xs text-hf-secondary">
                              {person.bio}
                            </p>
                          )}
                        </div>
                      </Link>

                      <button
                        type="button"
                        onClick={() => toggleFollow(person.id)}
                        disabled={busy}
                        className={`inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-semibold whitespace-nowrap shrink-0 transition ${
                          isFollowing
                            ? "border border-hf-border bg-hf-surface text-hf-deep hover:bg-hf-surface-hover"
                            : "bg-hf-primary text-white hover:bg-hf-primary-hover"
                        }`}
                      >
                        {isFollowing ? (
                          <>
                            <UserCheck className="h-3.5 w-3.5" />
                            <span>Following</span>
                          </>
                        ) : (
                          <>
                            <UserPlus className="h-3.5 w-3.5" />
                            <span>Follow</span>
                          </>
                        )}
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </>
        )}
      </div>
    </main>
  );
}
