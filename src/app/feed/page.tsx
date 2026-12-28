"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Sparkles, Trash2 } from "lucide-react";
import { createClient } from "@/lib/supabase";
import PageHeader from "@/components/PageHeader";

type ProfileInfo = {
  id: string;
  username: string | null;
  display_name: string | null;
  avatar_url: string | null;
};

type FeedPostRow = {
  id: string;
  user_id: string;
  goal_id: string | null;
  content: string;
  created_at: string;
};

type ProofRow = {
  id: string;
  goal_id: string;
  user_id: string;
  storage_path: string;
  media_type: "image" | "video";
  signedUrl: string;
};

type HighfiveRow = {
  post_id: string;
  user_id: string;
};

type EnrichedPost = FeedPostRow & {
  profile: ProfileInfo | null;
  proofs: ProofRow[];
};

function timeAgo(dateString: string) {
  const seconds = Math.floor((Date.now() - new Date(dateString).getTime()) / 1000);
  if (seconds < 60) return "Just now";
  if (seconds < 3600) return `${Math.floor(seconds / 60)}m ago`;
  if (seconds < 86400) return `${Math.floor(seconds / 3600)}h ago`;
  return `${Math.floor(seconds / 86400)}d ago`;
}

export default function FeedPage() {
  const supabase = useMemo(() => createClient(), []);

  const [userId, setUserId] = useState<string | null>(null);
  const [posts, setPosts] = useState<EnrichedPost[]>([]);
  const [highfives, setHighfives] = useState<HighfiveRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyPostId, setBusyPostId] = useState<string | null>(null);
  const [error, setError] = useState("");

  const loadFeed = useCallback(async () => {
    setError("");
    setLoading(true);

    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      setUserId(null);
      setPosts([]);
      setHighfives([]);
      setLoading(false);
      return;
    }

    setUserId(user.id);

    const { data: followRows, error: followError } = await supabase
      .from("follows")
      .select("following_id")
      .eq("follower_id", user.id);

    if (followError) {
      setError(followError.message);
      setLoading(false);
      return;
    }

    const allowedIds = Array.from(
      new Set([user.id, ...(followRows || []).map((f) => f.following_id)])
    );

    const { data: postRows, error: postsError } = await supabase
      .from("feed_posts")
      .select("id, user_id, goal_id, content, created_at")
      .in("user_id", allowedIds)
      .order("created_at", { ascending: false });

    if (postsError) {
      setError(postsError.message);
      setLoading(false);
      return;
    }

    const rawPosts = (postRows || []) as FeedPostRow[];
    if (rawPosts.length === 0) {
      setPosts([]);
      setHighfives([]);
      setLoading(false);
      return;
    }

    const authorIds = Array.from(new Set(rawPosts.map((p) => p.user_id)));
    const goalIds = Array.from(
      new Set(rawPosts.map((p) => p.goal_id).filter((id): id is string => Boolean(id)))
    );
    const postIds = rawPosts.map((p) => p.id);

    const [profilesRes, proofsRes, highfivesRes] = await Promise.all([
      supabase
        .from("profiles")
        .select("id, username, display_name, avatar_url")
        .in("id", authorIds),

      goalIds.length > 0
        ? supabase
            .from("goal_proofs")
            .select("id, goal_id, user_id, storage_path, media_type")
            .in("goal_id", goalIds)
        : Promise.resolve({ data: [], error: null }),

      supabase
        .from("post_highfives")
        .select("post_id, user_id")
        .in("post_id", postIds),
    ]);

    if (profilesRes.error) setError(profilesRes.error.message);
    if (proofsRes.error) setError(proofsRes.error.message);
    if (highfivesRes.error) setError(highfivesRes.error.message);

    const profileMap = new Map<string, ProfileInfo>();
    for (const p of (profilesRes.data || []) as ProfileInfo[]) {
      profileMap.set(p.id, p);
    }

    const rawProofs = (proofsRes.data || []) as Omit<ProofRow, "signedUrl">[];
    const signedProofs: ProofRow[] = await Promise.all(
      rawProofs.map(async (proof) => {
        const { data: signed } = await supabase.storage
          .from("goal-proofs")
          .createSignedUrl(proof.storage_path, 3600);

        return {
          ...proof,
          signedUrl: signed?.signedUrl || "",
        };
      })
    );

    const proofsByGoal = new Map<string, ProofRow[]>();
    for (const pr of signedProofs) {
      const existing = proofsByGoal.get(pr.goal_id) || [];
      existing.push(pr);
      proofsByGoal.set(pr.goal_id, existing);
    }

    const enriched: EnrichedPost[] = rawPosts.map((post) => ({
      ...post,
      profile: profileMap.get(post.user_id) || null,
      proofs: post.goal_id
        ? (proofsByGoal.get(post.goal_id) || []).filter(
            (pr) => pr.user_id === post.user_id
          )
        : [],
    }));

    setPosts(enriched);
    setHighfives((highfivesRes.data || []) as HighfiveRow[]);
    setLoading(false);
  }, [supabase]);

  useEffect(() => {
    loadFeed();
  }, [loadFeed]);

  async function toggleHighfive(postId: string) {
    if (!userId) return;
    setBusyPostId(postId);
    setError("");

    const existing = highfives.find(
      (h) => h.post_id === postId && h.user_id === userId
    );

    if (existing) {
      const { error: delError } = await supabase
        .from("post_highfives")
        .delete()
        .eq("post_id", postId)
        .eq("user_id", userId);

      if (delError) setError(delError.message);
      else {
        setHighfives((prev) =>
          prev.filter((h) => !(h.post_id === postId && h.user_id === userId))
        );
      }
    } else {
      const { error: insError } = await supabase
        .from("post_highfives")
        .insert({ post_id: postId, user_id: userId });

      if (insError) setError(insError.message);
      else {
        setHighfives((prev) => [...prev, { post_id: postId, user_id: userId }]);
      }
    }

    setBusyPostId(null);
  }

  async function deletePost(postId: string) {
    if (!userId) return;
    setBusyPostId(postId);
    setError("");

    const { error: delError } = await supabase
      .from("feed_posts")
      .delete()
      .eq("id", postId)
      .eq("user_id", userId);

    if (delError) setError(delError.message);
    else {
      setPosts((prev) => prev.filter((p) => p.id !== postId));
      setHighfives((prev) => prev.filter((h) => h.post_id !== postId));
    }

    setBusyPostId(null);
  }

  return (
    <main className="min-h-screen bg-hf-bg px-5 py-8 pb-24 text-hf-text">
      <div className="mx-auto max-w-2xl">
        <PageHeader
          title="Feed"
          subtitle="Completed competition goals from you and your friends."
        />

        {error && (
          <div className="mb-4 rounded-2xl border border-hf-border bg-[var(--hf-danger-bg)] p-4 text-sm text-[var(--hf-danger)]">
            {error}
          </div>
        )}

        {loading ? (
          <div className="rounded-3xl border border-hf-border bg-hf-card p-8 text-center text-sm text-hf-secondary">
            Loading feed...
          </div>
        ) : !userId ? (
          <div className="rounded-3xl border border-hf-border bg-hf-card p-8 text-center">
            <p className="text-sm text-hf-secondary">
              Sign in to see completed competition goals from your friends.
            </p>
            <Link
              href="/login"
              className="mt-4 inline-block rounded-full bg-hf-primary px-5 py-2 text-sm font-semibold text-white hover:bg-hf-primary-hover"
            >
              Sign in
            </Link>
          </div>
        ) : posts.length === 0 ? (
          <div className="rounded-3xl border border-hf-border bg-hf-card p-8 text-center">
            <h2 className="text-base font-bold text-hf-text">
              Nothing in your feed yet
            </h2>
            <p className="mt-1 text-sm text-hf-secondary">
              Follow friends or complete a competition goal with proof to share a win.
            </p>
            <div className="mt-4 flex justify-center gap-3">
              <Link
                href="/friends"
                className="rounded-full bg-hf-surface px-4 py-2 text-xs font-semibold text-hf-deep hover:bg-hf-surface-hover"
              >
                Find friends
              </Link>
              <Link
                href="/"
                className="rounded-full bg-hf-primary px-4 py-2 text-xs font-semibold text-white hover:bg-hf-primary-hover"
              >
                Go to goals
              </Link>
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            {posts.map((post) => {
              const postHighfives = highfives.filter((h) => h.post_id === post.id);
              const hasHighfived = userId
                ? postHighfives.some((h) => h.user_id === userId)
                : false;
              const isOwn = post.user_id === userId;
              const busy = busyPostId === post.id;

              const authorName =
                post.profile?.display_name ||
                post.profile?.username ||
                "Highfive member";
              const profileHref = isOwn ? "/profile" : `/profile/${post.user_id}`;

              return (
                <article
                  key={post.id}
                  className="rounded-3xl border border-hf-border bg-hf-card p-5"
                >
                  <div className="flex items-start justify-between gap-3">
                    <Link
                      href={profileHref}
                      className="flex items-center gap-3 hover:opacity-90"
                    >
                      <div className="grid h-10 w-10 shrink-0 place-items-center overflow-hidden rounded-full border border-hf-border bg-hf-surface text-sm font-bold text-hf-primary">
                        {post.profile?.avatar_url ? (
                          <img
                            src={post.profile.avatar_url}
                            alt={authorName}
                            className="h-full w-full object-cover"
                          />
                        ) : (
                          authorName.charAt(0).toUpperCase()
                        )}
                      </div>
                      <div>
                        <p className="text-sm font-bold text-hf-text">
                          {authorName}
                        </p>
                        <p className="text-xs text-hf-secondary">
                          {post.profile?.username ? `@${post.profile.username} · ` : ""}
                          {timeAgo(post.created_at)}
                        </p>
                      </div>
                    </Link>

                    {isOwn && (
                      <button
                        type="button"
                        onClick={() => deletePost(post.id)}
                        disabled={busy}
                        aria-label="Delete post"
                        className="inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs text-hf-secondary hover:bg-hf-surface hover:text-[var(--hf-danger)]"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        <span>Delete</span>
                      </button>
                    )}
                  </div>

                  <p className="mt-3.5 text-sm leading-relaxed text-hf-text whitespace-pre-wrap">
                    {post.content}
                  </p>

                  {post.proofs.length > 0 && (
                    <div className="mt-3.5 space-y-2.5">
                      {post.proofs.map((proof) => {
                        const isHeic = proof.storage_path
                          .toLowerCase()
                          .endsWith(".heic");

                        return (
                          <div
                            key={proof.id}
                            className="overflow-hidden rounded-2xl border border-hf-border bg-hf-surface p-3"
                          >
                            {!proof.signedUrl ? (
                              <p className="text-xs text-hf-secondary">
                                Proof attached. Preview unavailable.
                              </p>
                            ) : proof.media_type === "image" && isHeic ? (
                              <a
                                href={proof.signedUrl}
                                target="_blank"
                                rel="noreferrer"
                                className="inline-flex items-center gap-2 rounded-xl bg-hf-card px-3.5 py-2 text-xs font-semibold text-hf-primary hover:bg-hf-surface-hover"
                              >
                                Open HEIC proof →
                              </a>
                            ) : proof.media_type === "image" ? (
                              <a
                                href={proof.signedUrl}
                                target="_blank"
                                rel="noreferrer"
                              >
                                <img
                                  src={proof.signedUrl}
                                  alt="Completed competition goal proof"
                                  className="max-h-72 rounded-xl object-contain"
                                />
                              </a>
                            ) : (
                              <video
                                src={proof.signedUrl}
                                controls
                                className="max-h-72 w-full rounded-xl"
                              />
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}

                  <div className="mt-4 flex items-center justify-between border-t border-hf-border pt-3">
                    <button
                      type="button"
                      onClick={() => toggleHighfive(post.id)}
                      disabled={busy || !userId}
                      className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
                        hasHighfived
                          ? "bg-hf-primary text-white"
                          : "bg-hf-surface text-hf-deep hover:bg-hf-surface-hover"
                      }`}
                    >
                      <Sparkles className="h-3.5 w-3.5" />
                      <span>
                        {postHighfives.length}{" "}
                        {postHighfives.length === 1 ? "Highfive" : "Highfives"}
                      </span>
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
