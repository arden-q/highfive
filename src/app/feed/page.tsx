"use client";

import { FormEvent, useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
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
  convertedUrl?: string | null;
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

type CommentRow = {
  id: string;
  post_id: string;
  user_id: string;
  content: string;
  created_at: string;
  profile?: Profile;
};

export default function FeedPage() {
  const supabase = useMemo(() => createClient(), []);
  const [userId, setUserId] = useState<string | null>(null);
  const [currentUserProfile, setCurrentUserProfile] = useState<Profile | null>(null);
  const [posts, setPosts] = useState<FeedPost[]>([]);
  const [reactions, setReactions] = useState<Reaction[]>([]);
  const [comments, setComments] = useState<CommentRow[]>([]);
  const [commentDrafts, setCommentDrafts] = useState<Record<string, string>>({});
  const [submittingCommentPostId, setSubmittingCommentPostId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const objectUrlsRef = useRef<string[]>([]);

  function cleanupObjectUrls() {
    for (const url of objectUrlsRef.current) {
      URL.revokeObjectURL(url);
    }
    objectUrlsRef.current = [];
  }

  useEffect(() => {
    return () => {
      cleanupObjectUrls();
    };
  }, []);

  async function convertHeicToJpegUrl(signedUrl: string): Promise<string | null> {
    try {
      const response = await fetch(signedUrl);
      if (!response.ok) return null;
      const originalBlob = await response.blob();
      const { default: heic2any } = await import("heic2any");
      const converted = await heic2any({
        blob: originalBlob,
        toType: "image/jpeg",
        quality: 0.85,
      });
      const resultBlob = Array.isArray(converted) ? converted[0] : converted;
      if (!resultBlob) return null;
      const objectUrl = URL.createObjectURL(resultBlob);
      objectUrlsRef.current.push(objectUrl);
      return objectUrl;
    } catch {
      return null;
    }
  }

  const loadFeed = useCallback(async () => {
    setLoading(true);
    setError("");
    cleanupObjectUrls();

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
      supabase.from("follows").select("following_id").eq("follower_id", user.id),
      supabase.from("blocked_users").select("blocked_id").eq("blocker_id", user.id),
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
      setComments([]);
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
    const goalIds = rawPosts
      .map((p) => p.goal_id)
      .filter((id): id is string => Boolean(id));
    const postIds = rawPosts.map((p) => p.id);

    const [proofsRes, reactionsRes, commentsRes] = await Promise.all([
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
      postIds.length > 0
        ? supabase
            .from("post_comments")
            .select("id, post_id, user_id, content, created_at")
            .in("post_id", postIds)
            .order("created_at", { ascending: true })
        : Promise.resolve({ data: [] }),
    ]);

    const rawComments = (commentsRes.data || []) as CommentRow[];
    const allProfileIds = [
      ...new Set([
        user.id,
        ...rawPosts.map((p) => p.user_id),
        ...rawComments.map((c) => c.user_id),
      ]),
    ];

    const profilesRes =
      allProfileIds.length > 0
        ? await supabase
            .from("profiles")
            .select("id, display_name, username, avatar_url, focusing_until, focusing_label")
            .in("id", allProfileIds)
        : { data: [] };

    const profileMap: Record<string, Profile> = {};
    for (const p of (profilesRes.data || []) as Profile[]) {
      profileMap[p.id] = p;
    }
    setCurrentUserProfile(profileMap[user.id] || null);

    const signedProofs: Proof[] = await Promise.all(
      (proofsRes.data || []).map(async (proof) => {
        const { data } = await supabase.storage
          .from("goal-proofs")
          .createSignedUrl(proof.storage_path, 3600);
        const signedUrl = data?.signedUrl || "";
        const isHeic = /\.(heic|heif)$/i.test(proof.storage_path);
        const convertedUrl =
          signedUrl && proof.media_type === "image" && isHeic
            ? await convertHeicToJpegUrl(signedUrl)
            : null;

        return {
          ...proof,
          media_type: proof.media_type as "image" | "video",
          signedUrl,
          convertedUrl,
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
    setComments(
      rawComments.map((c) => ({
        ...c,
        profile: profileMap[c.user_id],
      }))
    );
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

  async function handleAddComment(e: FormEvent, postId: string) {
    e.preventDefault();
    if (!userId) return;
    const trimmed = (commentDrafts[postId] || "").trim();
    if (!trimmed) return;

    setSubmittingCommentPostId(postId);
    setError("");

    const { data, error: insertError } = await supabase
      .from("post_comments")
      .insert({
        post_id: postId,
        user_id: userId,
        content: trimmed,
      })
      .select("id, post_id, user_id, content, created_at")
      .single();

    if (insertError || !data) {
      setError(insertError?.message || "Could not post comment.");
      setSubmittingCommentPostId(null);
      return;
    }

    setComments((prev) => [
      ...prev,
      {
        ...(data as CommentRow),
        profile: currentUserProfile || undefined,
      },
    ]);
    setCommentDrafts((prev) => ({ ...prev, [postId]: "" }));
    setSubmittingCommentPostId(null);
  }

  async function handleDeleteComment(commentId: string) {
    if (!userId) return;
    const { error: deleteError } = await supabase
      .from("post_comments")
      .delete()
      .eq("id", commentId)
      .eq("user_id", userId);

    if (deleteError) {
      setError(deleteError.message);
      return;
    }

    setComments((prev) => prev.filter((c) => c.id !== commentId));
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
      setComments((prev) => prev.filter((c) => c.post_id !== postId));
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
        <header className="mb-8 flex flex-col gap-3 border-b border-hf-border pb-6 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <h1 className="inline-flex items-center gap-2 text-3xl font-bold tracking-tight text-hf-text">
              Feed
              <span
                aria-hidden="true"
                className="inline-block h-2.5 w-2.5 rounded-full bg-hf-primary"
              />
            </h1>
            <p className="mt-1 text-sm text-hf-secondary">
              Completed competition goals from you and your friends.
            </p>
          </div>

          <Link
            href="/challenges"
            className="inline-flex w-fit shrink-0 items-center whitespace-nowrap rounded-full border border-hf-border bg-hf-card px-4 py-2 text-xs font-semibold text-hf-primary transition hover:bg-hf-surface"
          >
            Competitions →
          </Link>
        </header>

        {error && (
          <p className="mb-4 rounded-2xl border border-hf-border bg-[var(--hf-danger-bg)] p-4 text-sm text-[var(--hf-danger)]">
            {error}
          </p>
        )}

        {loading ? (
          <div className="rounded-3xl border border-hf-border bg-hf-card p-8 text-center text-sm text-hf-secondary">
            Loading feed...
          </div>
        ) : posts.length === 0 ? (
          <div className="rounded-3xl border border-dashed border-hf-border bg-hf-card p-10 text-center">
            <span
              aria-hidden="true"
              className="mx-auto inline-block h-3 w-3 rounded-full bg-hf-primary"
            />
            <h2 className="mt-3 font-bold text-hf-text">No wins posted yet</h2>
            <p className="mt-1 text-sm text-hf-secondary">
              Complete a competition goal with proof or follow friends to see
              their wins here.
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            {posts.map((post) => {
              const count = reactions.filter((r) => r.post_id === post.id).length;
              const reacted = reactions.some(
                (r) => r.post_id === post.id && r.user_id === userId
              );
              const postComments = comments.filter((c) => c.post_id === post.id);
              const focusMinsLeft = getFocusMinutesLeft(post.profile?.focusing_until);
              const displayName =
                post.profile?.display_name ||
                post.profile?.username ||
                "Member";
              const profileHref =
                post.user_id === userId ? "/profile" : `/profile/${post.user_id}`;

              return (
                <article
                  key={post.id}
                  className="rounded-3xl border border-hf-border bg-hf-card p-5"
                >
                  <div className="mb-3 flex items-start justify-between gap-2">
                    <Link
                      href={profileHref}
                      className="flex min-w-0 items-center gap-3 hover:opacity-85"
                    >
                      <div className="grid h-10 w-10 shrink-0 place-items-center overflow-hidden rounded-full border border-hf-border bg-hf-surface text-sm font-bold text-hf-primary">
                        {post.profile?.avatar_url ? (
                          <img
                            src={post.profile.avatar_url}
                            alt={displayName}
                            className="h-full w-full object-cover"
                          />
                        ) : (
                          displayName.charAt(0).toUpperCase()
                        )}
                      </div>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="truncate font-bold text-hf-text">
                            {displayName}
                          </p>
                          {focusMinsLeft !== null && (
                            <span className="inline-flex items-center gap-1 rounded-full bg-hf-surface px-2.5 py-0.5 text-[11px] font-semibold text-hf-primary">
                              <span
                                aria-hidden="true"
                                className="h-1.5 w-1.5 rounded-full bg-hf-primary"
                              />
                              Focusing · {focusMinsLeft}m left
                            </span>
                          )}
                        </div>
                        <p className="truncate text-xs text-hf-secondary">
                          {post.profile?.username
                            ? `@${post.profile.username}`
                            : "Member"}{" "}
                          · {timeAgo(post.created_at)}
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
                        const isHeic = /\.(heic|heif)$/i.test(proof.storage_path);
                        const imageSrc =
                          proof.media_type === "image"
                            ? isHeic
                              ? proof.convertedUrl || null
                              : proof.signedUrl || null
                            : null;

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

                        return (
                          <div key={proof.id} className="space-y-1.5">
                            {proof.media_type === "image" ? (
                              imageSrc ? (
                                <a
                                  href={proof.signedUrl}
                                  target="_blank"
                                  rel="noreferrer"
                                >
                                  <img
                                    src={imageSrc}
                                    alt="Competition proof"
                                    className="max-h-96 w-full rounded-2xl bg-hf-surface object-cover"
                                  />
                                </a>
                              ) : (
                                <p className="rounded-xl bg-hf-surface px-3 py-2 text-xs text-hf-secondary">
                                  Could not render HEIC inline in this browser.
                                </p>
                              )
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
                              {isHeic ? "Open original HEIC proof →" : "Open full proof →"}
                            </a>
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {/* Highfive reaction only */}
                  <div className="border-t border-hf-border pt-3">
                    <button
                      type="button"
                      onClick={() => toggleHighfive(post.id)}
                      className={`inline-flex items-center gap-2 rounded-full px-4 py-1.5 text-xs font-semibold transition ${
                        reacted
                          ? "bg-hf-primary text-white"
                          : "bg-hf-surface text-hf-secondary hover:bg-hf-surface-hover hover:text-hf-text"
                      }`}
                    >
                      <span
                        aria-hidden="true"
                        className={`h-2 w-2 rounded-full ${
                          reacted ? "bg-white" : "bg-hf-primary"
                        }`}
                      />
                      {count} {count === 1 ? "Highfive" : "Highfives"}
                    </button>
                  </div>

                  {/* Comments */}
                  <div className="mt-3 space-y-2.5 border-t border-hf-border pt-3">
                    {postComments.length > 0 && (
                      <div className="space-y-2">
                        {postComments.map((comment) => {
                          const commenterName =
                            comment.profile?.display_name ||
                            comment.profile?.username ||
                            "Member";
                          return (
                            <div
                              key={comment.id}
                              className="flex items-start justify-between gap-2 rounded-2xl bg-hf-surface px-3.5 py-2.5 text-xs"
                            >
                              <div className="min-w-0">
                                <span className="font-bold text-hf-text">
                                  {commenterName}
                                </span>{" "}
                                <span className="text-hf-secondary">
                                  · {timeAgo(comment.created_at)}
                                </span>
                                <p className="mt-0.5 whitespace-pre-wrap text-hf-text">
                                  {comment.content}
                                </p>
                              </div>
                              {comment.user_id === userId && (
                                <button
                                  type="button"
                                  onClick={() => handleDeleteComment(comment.id)}
                                  className="shrink-0 text-[11px] text-hf-secondary hover:text-[var(--hf-danger)]"
                                >
                                  Delete
                                </button>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    )}

                    <form
                      onSubmit={(e) => handleAddComment(e, post.id)}
                      className="flex items-center gap-2"
                    >
                      <input
                        type="text"
                        maxLength={500}
                        value={commentDrafts[post.id] || ""}
                        onChange={(e) =>
                          setCommentDrafts((prev) => ({
                            ...prev,
                            [post.id]: e.target.value,
                          }))
                        }
                        placeholder="Add a comment..."
                        className="min-w-0 flex-1 rounded-full border border-hf-border bg-hf-bg px-3.5 py-2 text-xs text-hf-text placeholder:text-hf-secondary focus:border-hf-primary focus:outline-none"
                      />
                      <button
                        type="submit"
                        disabled={
                          submittingCommentPostId === post.id ||
                          !(commentDrafts[post.id] || "").trim()
                        }
                        className="shrink-0 rounded-full bg-hf-primary px-4 py-2 text-xs font-semibold text-white transition hover:opacity-90 disabled:opacity-40"
                      >
                        {submittingCommentPostId === post.id ? "Posting..." : "Post"}
                      </button>
                    </form>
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