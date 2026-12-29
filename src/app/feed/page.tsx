"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Trophy } from "lucide-react";
import { createClient } from "@/lib/supabase";

type Profile = {
  id: string;
  display_name: string | null;
  username: string | null;
  avatar_url?: string | null;
  focusing_until?: string | null;
  focusing_label?: string | null;
};

type Proof = {
  id: string;
  goal_id: string;
  storage_path: string;
  media_type: "image" | "video";
  signedUrl: string;
};

type FeedPost = {
  id: string;
  user_id: string;
  goal_id: string | null;
  content: string;
  created_at: string;
  profile?: Profile;
  proofs: Proof[];
};

type Reaction = {
  post_id: string;
  user_id: string;
};

function HeicProofImage({
  signedUrl,
  alt,
}: {
  signedUrl: string;
  alt: string;
}) {
  const [renderedSrc, setRenderedSrc] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let active = true;
    let objectUrlToRevoke: string | null = null;

    async function convertHeic() {
      try {
        const res = await fetch(signedUrl);
        if (!res.ok) throw new Error("Failed to fetch HEIC");
        const blob = await res.blob();

        const heic2anyModule = await import("heic2any");
        const convert = heic2anyModule.default;
        const converted = await convert({
          blob,
          toType: "image/jpeg",
          quality: 0.85,
        });

        const resultBlob = Array.isArray(converted) ? converted[0] : converted;
        if (!resultBlob) throw new Error("Empty converted blob");

        const url = URL.createObjectURL(resultBlob);
        objectUrlToRevoke = url;
        if (active) {
          setRenderedSrc(url);
        }
      } catch {
        if (active) {
          setFailed(true);
        }
      }
    }

    convertHeic();

    return () => {
      active = false;
      if (objectUrlToRevoke) {
        URL.revokeObjectURL(objectUrlToRevoke);
      }
    };
  }, [signedUrl]);

  if (failed) {
    return (
      <a
        href={signedUrl}
        target="_blank"
        rel="noreferrer"
        className="inline-flex items-center gap-2 rounded-xl bg-hf-surface px-4 py-2.5 text-xs font-semibold text-hf-primary hover:bg-hf-surface-hover"
      >
        Open HEIC image →
      </a>
    );
  }

  if (!renderedSrc) {
    return (
      <div className="flex h-48 w-full items-center justify-center rounded-2xl bg-hf-surface text-xs text-hf-secondary">
        Rendering HEIC...
      </div>
    );
  }

  return (
    <a href={signedUrl} target="_blank" rel="noreferrer">
      <img
        src={renderedSrc}
        alt={alt}
        className="max-h-96 w-full rounded-2xl bg-hf-surface object-cover"
      />
    </a>
  );
}

export default function FeedPage() {
  const supabase = useMemo(() => createClient(), []);
  const [userId, setUserId] = useState<string | null>(null);
  const [posts, setPosts] = useState<FeedPost[]>([]);
  const [reactions, setReactions] = useState<Reaction[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const loadFeed = useCallback(async () => {
    setLoading(true);
    setError("");

    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      setError("Please sign in to view your feed.");
      setLoading(false);
      return;
    }

    setUserId(user.id);

    const [followRes, blockRes] = await Promise.all([
      supabase
        .from("follows")
        .select("following_id")
        .eq("follower_id", user.id),
      supabase
        .from("blocked_users")
        .select("blocked_id")
        .eq("blocker_id", user.id),
    ]);

    if (followRes.error) setError(followRes.error.message);
    const followedIds = (followRes.data || []).map((f) => f.following_id);
    const blockedIds = new Set((blockRes.data || []).map((b) => b.blocked_id));

    const allowedUserIds = [...new Set([user.id, ...followedIds])].filter(
      (id) => !blockedIds.has(id)
    );

    if (allowedUserIds.length === 0) {
      setPosts([]);
      setReactions([]);
      setLoading(false);
      return;
    }

    const { data: postRows, error: postError } = await supabase
      .from("feed_posts")
      .select("id, user_id, goal_id, content, created_at")
      .in("user_id", allowedUserIds)
      .order("created_at", { ascending: false })
      .limit(50);

    if (postError) {
      setError(postError.message);
      setLoading(false);
      return;
    }

    const rawPosts = postRows || [];
    const authorIds = [...new Set(rawPosts.map((p) => p.user_id))];
    const goalIds = rawPosts
      .map((p) => p.goal_id)
      .filter((id): id is string => Boolean(id));
    const postIds = rawPosts.map((p) => p.id);

    const [profilesRes, proofsRes, reactionsRes] = await Promise.all([
      authorIds.length > 0
        ? supabase
            .from("profiles")
            .select(
              "id, display_name, username, avatar_url, focusing_until, focusing_label"
            )
            .in("id", authorIds)
        : Promise.resolve({ data: [] }),
      goalIds.length > 0
        ? supabase
            .from("goal_proofs")
            .select("id, goal_id, storage_path, media_type")
            .in("goal_id", goalIds)
        : Promise.resolve({ data: [] }),
      postIds.length > 0
        ? supabase
            .from("post_highfives")
            .select("post_id, user_id")
            .in("post_id", postIds)
        : Promise.resolve({ data: [] }),
    ]);

    const profileMap: Record<string, Profile> = {};
    for (const p of (profilesRes.data || []) as Profile[]) {
      profileMap[p.id] = p;
    }

    const signedProofs: Proof[] = await Promise.all(
      (proofsRes.data || []).map(async (proof) => {
        const { data } = await supabase.storage
          .from("goal-proofs")
          .createSignedUrl(proof.storage_path, 3600);
        return {
          ...proof,
          media_type: proof.media_type as "image" | "video",
          signedUrl: data?.signedUrl || "",
        };
      })
    );

    const proofsByGoal: Record<string, Proof[]> = {};
    for (const p of signedProofs) {
      if (!proofsByGoal[p.goal_id]) proofsByGoal[p.goal_id] = [];
      proofsByGoal[p.goal_id].push(p);
    }

    setPosts(
      rawPosts.map((post) => ({
        ...post,
        profile: profileMap[post.user_id],
        proofs: post.goal_id ? proofsByGoal[post.goal_id] || [] : [],
      }))
    );
    setReactions((reactionsRes.data || []) as Reaction[]);
    setLoading(false);
  }, [supabase]);

  useEffect(() => {
    loadFeed();
  }, [loadFeed]);

  async function toggleHighfive(postId: string) {
    if (!userId) return;
    const hasReacted = reactions.some(
      (r) => r.post_id === postId && r.user_id === userId
    );

    if (hasReacted) {
      const { error } = await supabase
        .from("post_highfives")
        .delete()
        .eq("post_id", postId)
        .eq("user_id", userId);
      if (!error) {
        setReactions((prev) =>
          prev.filter((r) => !(r.post_id === postId && r.user_id === userId))
        );
      }
    } else {
      const { error } = await supabase
        .from("post_highfives")
        .insert({ post_id: postId, user_id: userId });
      if (!error) {
        setReactions((prev) => [...prev, { post_id: postId, user_id: userId }]);
      }
    }
  }

  async function deletePost(postId: string) {
    if (!userId) return;
    const { error } = await supabase
      .from("feed_posts")
      .delete()
      .eq("id", postId)
      .eq("user_id", userId);
    if (!error) {
      setPosts((prev) => prev.filter((p) => p.id !== postId));
      setReactions((prev) => prev.filter((r) => r.post_id !== postId));
    }
  }

  async function reportPost(postId: string, reportedUserId: string) {
    if (!userId) return;
    const reason = window.prompt(
      "Why are you reporting this post? (e.g., inappropriate, spam, harassment)"
    );
    if (!reason?.trim()) return;

    const { error } = await supabase.from("content_reports").insert({
      reporter_id: userId,
      reported_user_id: reportedUserId,
      post_id: postId,
      reason: reason.trim(),
    });

    if (error) setError(error.message);
    else alert("Thanks for reporting. We'll review this post.");
  }

  async function blockUser(targetUserId: string) {
    if (!userId || targetUserId === userId) return;
    const confirmed = window.confirm(
      "Block this user? Their posts will be hidden from your feed."
    );
    if (!confirmed) return;

    const { error } = await supabase.from("blocked_users").insert({
      blocker_id: userId,
      blocked_id: targetUserId,
    });

    if (error) {
      setError(error.message);
      return;
    }

    setPosts((current) => current.filter((p) => p.user_id !== targetUserId));
  }

  function timeAgo(date: string) {
    const seconds = Math.floor((Date.now() - new Date(date).getTime()) / 1000);
    if (seconds < 60) return "Just now";
    if (seconds < 3600) return `${Math.floor(seconds / 60)}m ago`;
    if (seconds < 86400) return `${Math.floor(seconds / 3600)}h ago`;
    return `${Math.floor(seconds / 86400)}d ago`;
  }

  function getFocusMinutesLeft(focusingUntil?: string | null) {
    if (!focusingUntil) return null;
    const diffMs = new Date(focusingUntil).getTime() - Date.now();
    if (diffMs <= 0) return null;
    return Math.ceil(diffMs / 60000);
  }

  return (
    <main className="min-h-screen bg-hf-bg px-5 py-8 pb-24 text-hf-text">
      <div className="mx-auto max-w-2xl">
        <header className="mb-6 flex items-start justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-3xl font-bold tracking-tight text-hf-text">
                Feed
              </h1>
              <span
                aria-hidden="true"
                className="inline-block h-2.5 w-2.5 rounded-full bg-hf-primary"
              />
            </div>
            <p className="mt-1 text-sm text-hf-secondary">
              Wins and live focus from you and your friends.
            </p>
          </div>
          <Link
            href="/challenges"
            className="inline-flex shrink-0 items-center gap-2 rounded-full bg-hf-primary px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:opacity-95"
          >
            <Trophy size={16} aria-hidden="true" />
            <span>Competitions</span>
            <span aria-hidden="true">→</span>
          </Link>
        </header>
        {error && (
          <p className="mb-4 rounded-2xl border border-hf-border bg-[var(--hf-danger-bg)] p-4 text-sm text-[var(--hf-danger)]">
            {error}
          </p>
        )}

        {/* Today's Highfives strip */}
        {!loading &&
          userId &&
          posts.length > 0 &&
          (() => {
            const seen = new Set<string>();
            const todayMs = Date.now() - 24 * 60 * 60 * 1000;
            const activePeople = posts
              .filter((post) => {
                if (seen.has(post.user_id)) return false;
                const isRecent = new Date(post.created_at).getTime() >= todayMs;
                if (isRecent) seen.add(post.user_id);
                return isRecent;
              })
              .slice(0, 12);

            if (activePeople.length === 0) return null;

            return (
              <section className="mb-5 rounded-3xl border border-hf-border bg-hf-card p-4">
                <div className="mb-3 flex items-center justify-between">
                  <p className="text-xs font-bold uppercase tracking-wider text-hf-primary">
                    Today&apos;s Highfives
                  </p>
                  <span className="text-xs text-hf-secondary">
                    {activePeople.length} active
                  </span>
                </div>
                <div className="flex gap-3 overflow-x-auto pb-1">
                  {activePeople.map((post) => {
                    const name =
                      post.profile?.display_name ||
                      post.profile?.username ||
                      "Member";
                    const href =
                      post.user_id === userId
                        ? "/profile"
                        : `/profile/${post.user_id}`;

                    return (
                      <Link
                        key={post.user_id}
                        href={href}
                        className="flex w-16 shrink-0 flex-col items-center gap-1.5 text-center transition hover:opacity-85"
                      >
                        <div className="rounded-full bg-gradient-to-tr from-[#398beb] to-[#174a85] p-[2.5px]">
                          <div className="grid h-12 w-12 place-items-center overflow-hidden rounded-full border-2 border-hf-card bg-hf-surface text-sm font-bold text-hf-primary">
                            {post.profile?.avatar_url ? (
                              <img
                                src={post.profile.avatar_url}
                                alt={name}
                                className="h-full w-full object-cover"
                              />
                            ) : (
                              name.charAt(0).toUpperCase()
                            )}
                          </div>
                        </div>
                        <span className="w-full truncate text-[11px] font-medium text-hf-text">
                          {name.split(" ")[0]}
                        </span>
                      </Link>
                    );
                  })}
                </div>
              </section>
            );
          })()}

        {loading ? (
          <div className="rounded-3xl border border-hf-border bg-hf-card p-8 text-center text-sm text-hf-secondary">
            Loading feed...
          </div>
        ) : posts.length === 0 ? (
          <div className="rounded-3xl border border-dashed border-hf-border bg-hf-card p-10 text-center">
            <p className="text-3xl text-hf-primary">✳</p>
            <h2 className="mt-3 font-bold text-hf-text">No wins posted yet</h2>
            <p className="mt-1 text-sm text-hf-secondary">
              Complete a competition goal with proof or follow friends to see
              their wins here.
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            {posts.map((post) => {
              const count = reactions.filter(
                (r) => r.post_id === post.id
              ).length;
              const reacted = reactions.some(
                (r) => r.post_id === post.id && r.user_id === userId
              );
              const focusMinsLeft = getFocusMinutesLeft(
                post.profile?.focusing_until
              );
              const profileHref =
                post.user_id === userId
                  ? "/profile"
                  : `/profile/${post.user_id}`;
              const displayName =
                post.profile?.display_name?.trim() ||
                post.profile?.username ||
                "Member";
              const initialSource = displayName;

              return (
                <article
                  key={post.id}
                  className="rounded-3xl border border-hf-border bg-hf-card p-5"
                >
                  <div className="mb-3 flex items-start justify-between gap-2">
                    <Link
                      href={profileHref}
                      className="flex items-start gap-3 transition hover:opacity-85"
                    >
                      <div className="grid h-10 w-10 shrink-0 place-items-center overflow-hidden rounded-full border border-hf-border bg-hf-surface text-xs font-bold text-hf-primary">
                        {post.profile?.avatar_url ? (
                          <img
                            src={post.profile.avatar_url}
                            alt={displayName}
                            className="h-full w-full object-cover"
                          />
                        ) : (
                          initialSource.charAt(0).toUpperCase()
                        )}
                      </div>

                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-bold text-hf-text">
                            {displayName}
                          </span>
                          {focusMinsLeft !== null && (
                            <span className="inline-flex items-center gap-1 rounded-full bg-hf-surface px-2.5 py-0.5 text-[11px] font-semibold text-hf-primary">
                              <span className="h-1.5 w-1.5 rounded-full bg-hf-primary" />
                              Focusing now · {focusMinsLeft}m left
                            </span>
                          )}
                        </div>
                        {post.profile?.username && (
                          <p className="text-xs text-hf-secondary">
                            @{post.profile.username}
                          </p>
                        )}
                        <p className="mt-1 text-xs text-hf-secondary/80">
                          {timeAgo(post.created_at)}
                        </p>
                      </div>
                    </Link>

                    {post.user_id === userId ? (
                      <button
                        type="button"
                        onClick={() => deletePost(post.id)}
                        className="text-xs text-hf-secondary hover:text-[var(--hf-danger)]"
                      >
                        Delete
                      </button>
                    ) : (
                      <div className="flex gap-3">
                        <button
                          type="button"
                          onClick={() => reportPost(post.id, post.user_id)}
                          className="text-xs text-hf-secondary hover:text-hf-text"
                        >
                          Report
                        </button>
                        <button
                          type="button"
                          onClick={() => blockUser(post.user_id)}
                          className="text-xs text-hf-secondary hover:text-[var(--hf-danger)]"
                        >
                          Block
                        </button>
                      </div>
                    )}
                  </div>

                  <p className="mb-4 whitespace-pre-wrap text-sm leading-relaxed text-hf-text">
                    {post.content}
                  </p>

                  {post.proofs.length > 0 && (
                    <div className="mb-4 space-y-2">
                      {post.proofs.map((proof) => {
                        const isHeic = proof.storage_path
                          .toLowerCase()
                          .endsWith(".heic");

                        if (!proof.signedUrl) {
                          return (
                            <p
                              key={proof.id}
                              className="text-xs text-hf-secondary"
                            >
                              Proof uploaded. Preview unavailable.
                            </p>
                          );
                        }

                        if (proof.media_type === "image" && isHeic) {
                          return (
                            <HeicProofImage
                              key={proof.id}
                              signedUrl={proof.signedUrl}
                              alt="Competition proof"
                            />
                          );
                        }

                        return (
                          <div key={proof.id} className="space-y-1.5">
                            {proof.media_type === "image" ? (
                              <a
                                href={proof.signedUrl}
                                target="_blank"
                                rel="noreferrer"
                              >
                                <img
                                  src={proof.signedUrl}
                                  alt="Competition proof"
                                  className="max-h-96 w-full rounded-2xl bg-hf-surface object-cover"
                                />
                              </a>
                            ) : (
                              <video
                                src={proof.signedUrl}
                                controls
                                className="max-h-96 w-full rounded-2xl bg-black"
                              />
                            )}
                            <a
                              href={proof.signedUrl}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-block text-xs font-semibold text-hf-primary hover:underline"
                            >
                              Open full proof →
                            </a>
                          </div>
                        );
                      })}
                    </div>
                  )}

                  <div className="border-t border-hf-border pt-3">
                    <button
                      type="button"
                      onClick={() => toggleHighfive(post.id)}
                      className={`rounded-full px-4 py-1.5 text-xs font-semibold transition ${
                        reacted
                          ? "bg-hf-primary text-white"
                          : "bg-hf-surface text-hf-secondary hover:bg-hf-surface-hover hover:text-hf-text"
                      }`}
                    >
                      ✳ {count} {count === 1 ? "Highfive" : "Highfives"}
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>
    </main>
  );
}