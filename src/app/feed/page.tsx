"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase";

type Profile = {
  id: string;
  display_name: string | null;
  username: string | null;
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
            .select("id, display_name, username")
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

  return (
    <main className="min-h-screen bg-hf-bg px-5 py-8 pb-24 text-hf-text">
      <div className="mx-auto max-w-2xl">
        <header className="mb-8 flex items-center justify-between">
          <div>
            <h1 className="text-3xl font-bold tracking-tight">
              Feed <span className="text-hf-primary">✳</span>
            </h1>
            <p className="mt-1 text-sm text-hf-secondary">
              Completed competition goals from you and your friends.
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
          <p className="mb-4 rounded-2xl bg-red-50 p-4 text-sm text-red-700">
            {error}
          </p>
        )}

        {loading ? (
          <div className="rounded-3xl bg-hf-card p-8 text-center text-sm text-hf-secondary">
            Loading feed...
          </div>
        ) : posts.length === 0 ? (
          <div className="rounded-3xl border border-dashed border-hf-border bg-hf-card p-10 text-center">
            <p className="text-3xl">✳</p>
            <h2 className="mt-3 font-bold">No wins posted yet</h2>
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

              return (
                <article
                  key={post.id}
                  className="rounded-3xl border border-hf-border bg-hf-card p-5"
                >
                  <div className="mb-3 flex items-start justify-between gap-2">
                    <Link
                      href={
                        post.user_id === userId
                          ? "/profile"
                          : `/profile/${post.user_id}`
                      }
                      className="block hover:opacity-80"
                    >
                      <p className="font-bold">
                        {post.profile?.display_name ||
                          post.profile?.username ||
                          "Highfive member"}
                      </p>
                      {post.profile?.username && (
                        <p className="text-xs text-hf-secondary">
                          @{post.profile.username}
                        </p>
                      )}
                      <p className="mt-1 text-xs text-[#a0aaa1]">
                        {timeAgo(post.created_at)}
                      </p>
                    </Link>

                    {post.user_id === userId ? (
                      <button
                        onClick={() => deletePost(post.id)}
                        className="text-xs text-[#a0aaa1] hover:text-red-500"
                      >
                        Delete
                      </button>
                    ) : (
                      <div className="flex gap-3">
                        <button
                          onClick={() => reportPost(post.id, post.user_id)}
                          className="text-xs text-[#a0aaa1] hover:text-[#92794e]"
                        >
                          Report
                        </button>
                        <button
                          onClick={() => blockUser(post.user_id)}
                          className="text-xs text-[#a0aaa1] hover:text-red-500"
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
                            <a
                              key={proof.id}
                              href={proof.signedUrl}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex items-center gap-2 rounded-xl bg-hf-bg px-4 py-2.5 text-xs font-semibold text-hf-primary hover:bg-hf-surface"
                            >
                              📸 Open HEIC proof →
                            </a>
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
                                  className="max-h-96 w-full rounded-2xl bg-hf-bg object-cover"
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

                  <div className="border-t border-[#f3f1ec] pt-3">
                    <button
                      onClick={() => toggleHighfive(post.id)}
                      className={`rounded-full px-4 py-1.5 text-xs font-semibold transition ${
                        reacted
                          ? "bg-hf-surface text-[#43835e]"
                          : "bg-hf-surface text-[#777c70] hover:bg-hf-surface hover:text-hf-primary"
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
