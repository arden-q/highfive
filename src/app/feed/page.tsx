"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase";

type Proof = {
  id: string;
  goal_id: string;
  storage_path: string;
  media_type: "image" | "video";
  signedUrl: string;
};

type GoalInfo = {
  id: string;
  title: string;
  detail: string | null;
  category: string | null;
  goal_type: "personal" | "competition";
};

type Post = {
  id: string;
  user_id: string;
  goal_id: string | null;
  content: string;
  created_at: string;
  profile?: {
    username: string | null;
    display_name: string | null;
  };
  goal?: GoalInfo;
  proofs: Proof[];
};

type Reaction = {
  post_id: string;
  user_id: string;
};

export default function FeedPage() {
  const supabase = useMemo(() => createClient(), []);
  const [posts, setPosts] = useState<Post[]>([]);
  const [reactions, setReactions] = useState<Reaction[]>([]);
  const [userId, setUserId] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  async function loadFeed() {
    setLoading(true);
    setError("");

    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      setError("Please sign in to view your feed.");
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

    const followedIds = (followRows || []).map((row) => row.following_id);
    const allowedUserIds = [...new Set([user.id, ...followedIds])];

    const { data: postData, error: postError } = await supabase
      .from("feed_posts")
      .select("id, user_id, goal_id, content, created_at")
      .in("user_id", allowedUserIds)
      .not("goal_id", "is", null)
      .order("created_at", { ascending: false });

    if (postError) {
      setError(postError.message);
      setLoading(false);
      return;
    }

    const rows = postData || [];
    const userIds = [...new Set(rows.map((post) => post.user_id))];
    const goalIds = [
      ...new Set(
        rows
          .map((post) => post.goal_id)
          .filter((id): id is string => Boolean(id))
      ),
    ];

    const profileMap: Record<string, Post["profile"]> = {};
    if (userIds.length) {
      const { data: profiles } = await supabase
        .from("profiles")
        .select("id, username, display_name")
        .in("id", userIds);

      for (const profile of profiles || []) {
        profileMap[profile.id] = {
          username: profile.username,
          display_name: profile.display_name,
        };
      }
    }

    const goalMap: Record<string, GoalInfo> = {};
    if (goalIds.length) {
      const { data: goalsData } = await supabase
        .from("goals")
        .select("id, title, detail, category, goal_type")
        .in("id", goalIds);

      for (const goal of goalsData || []) {
        goalMap[goal.id] = goal as GoalInfo;
      }
    }

    const proofMap: Record<string, Proof[]> = {};
    if (goalIds.length) {
      const { data: proofsData } = await supabase
        .from("goal_proofs")
        .select("id, goal_id, storage_path, media_type")
        .in("goal_id", goalIds);

      const loadedProofs = await Promise.all(
        (proofsData || []).map(async (proof) => {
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

      for (const proof of loadedProofs) {
        if (!proofMap[proof.goal_id]) proofMap[proof.goal_id] = [];
        proofMap[proof.goal_id].push(proof);
      }
    }

    setPosts(
      rows.map((post) => ({
        ...post,
        profile: profileMap[post.user_id],
        goal: post.goal_id ? goalMap[post.goal_id] : undefined,
        proofs: post.goal_id ? proofMap[post.goal_id] || [] : [],
      }))
    );

    if (rows.length) {
      const { data: reactionData, error: reactionError } = await supabase
        .from("post_highfives")
        .select("post_id, user_id")
        .in(
          "post_id",
          rows.map((post) => post.id)
        );

      if (reactionError) {
        setError(reactionError.message);
      } else {
        setReactions(reactionData || []);
      }
    } else {
      setReactions([]);
    }

    setLoading(false);
  }

  useEffect(() => {
    loadFeed();
  }, []);

  async function toggleHighfive(postId: string) {
    if (!userId) return;

    const alreadyHighfived = reactions.some(
      (r) => r.post_id === postId && r.user_id === userId
    );

    if (alreadyHighfived) {
      const { error } = await supabase
        .from("post_highfives")
        .delete()
        .eq("post_id", postId)
        .eq("user_id", userId);

      if (error) {
        setError(error.message);
        return;
      }

      setReactions((current) =>
        current.filter(
          (r) => !(r.post_id === postId && r.user_id === userId)
        )
      );
    } else {
      const { error } = await supabase.from("post_highfives").insert({
        post_id: postId,
        user_id: userId,
      });

      if (error) {
        setError(error.message);
        return;
      }

      setReactions((current) => [
        ...current,
        { post_id: postId, user_id: userId },
      ]);
    }
  }

  function timeAgo(date: string) {
    const seconds = Math.floor(
      (Date.now() - new Date(date).getTime()) / 1000
    );

    if (seconds < 60) return "Just now";
    if (seconds < 3600) return `${Math.floor(seconds / 60)}m ago`;
    if (seconds < 86400) return `${Math.floor(seconds / 3600)}h ago`;
    return `${Math.floor(seconds / 86400)}d ago`;
  }

  return (
    <main className="min-h-screen bg-[#f8f8f3] px-4 py-8 text-[#34443a]">
      <div className="mx-auto max-w-2xl">
        <header className="mb-8 flex items-center justify-between">
          <div>
            <h1 className="text-3xl font-bold">
              highfive <span className="text-[#9bb89e]">✳</span>
            </h1>
            <p className="mt-1 text-sm text-[#89938b]">
              Completed competition goals from you and friends.
            </p>
          </div>
          <Link
            href="/"
            className="text-sm font-semibold text-[#777c70] hover:text-[#34443a]"
          >
            ← Dashboard
          </Link>
        </header>

        {error && (
          <p className="mb-4 rounded-xl bg-red-50 p-3 text-sm text-red-700">
            {error}
          </p>
        )}

        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-xl font-bold">Competition feed</h2>
          <button
            onClick={loadFeed}
            className="text-sm font-semibold text-[#829e86]"
          >
            Refresh
          </button>
        </div>

        {loading ? (
          <p className="py-10 text-center text-sm text-[#89938b]">
            Loading feed...
          </p>
        ) : posts.length === 0 ? (
          <div className="rounded-3xl border border-[#e8ebe3] bg-white p-10 text-center">
            <p className="text-lg font-bold">No completed challenges yet ✳</p>
            <p className="mt-2 text-sm text-[#89938b]">
              Complete a competition goal with proof, or follow friends to see
              their wins here.
            </p>
            <Link
              href="/"
              className="mt-5 inline-block rounded-full bg-[#e8eee7] px-5 py-2 text-sm font-semibold"
            >
              Go to goals →
            </Link>
          </div>
        ) : (
          <div className="space-y-4">
            {posts.map((post) => {
              const postReactions = reactions.filter(
                (r) => r.post_id === post.id
              );
              const liked = postReactions.some(
                (r) => r.user_id === userId
              );

              return (
                <article
                  key={post.id}
                  className="rounded-3xl border border-[#e8ebe3] bg-white p-5 shadow-sm"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <Link
                        href={`/profile/${post.user_id}`}
                        className="hover:underline"
                      >
                        <p className="font-bold">
                          {post.profile?.display_name ||
                            post.profile?.username ||
                            "Highfive member"}
                        </p>
                        {post.profile?.username && (
                          <p className="text-xs text-[#89938b]">
                            @{post.profile.username}
                          </p>
                        )}
                      </Link>
                      <p className="mt-1 text-xs text-[#a0aaa1]">
                        {timeAgo(post.created_at)}
                      </p>
                    </div>

                    <span className="rounded-full bg-[#fff0ce] px-3 py-1 text-xs font-semibold text-[#92794e]">
                      Competition
                    </span>
                  </div>

                  <div className="my-4">
                    <h3 className="text-base font-bold text-[#34443a]">
                      {post.goal?.title || post.content}
                    </h3>
                    {post.goal?.detail && (
                      <p className="mt-1 text-sm text-[#78847a]">
                        {post.goal.detail}
                      </p>
                    )}
                    {post.goal?.category && (
                      <span className="mt-2 inline-block rounded-full bg-[#eee9f7] px-3 py-0.5 text-xs font-semibold text-[#7468B9]">
                        {post.goal.category}
                      </span>
                    )}
                  </div>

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
                                                className="text-xs text-[#929990]"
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
                                                className="inline-flex items-center gap-2 rounded-xl bg-[#faf9f6] px-4 py-2.5 text-xs font-semibold text-[#7468B9] hover:bg-[#eee9f7]"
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
                                                    className="max-h-96 w-full rounded-2xl bg-[#faf9f6] object-cover"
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
                                                className="inline-block text-xs font-semibold text-[#7468B9] hover:underline"
                                              >
                                                Open full proof →
                                              </a>
                                            </div>
                                          );
                                        })}
                                      </div>
                                    )}

                  <div className="flex items-center justify-between border-t border-[#f0f1ec] pt-3">
                    <button
                      onClick={() => toggleHighfive(post.id)}
                      className={`rounded-full px-4 py-2 text-sm font-semibold ${
                        liked
                          ? "bg-[#e8eee7] text-[#64836a]"
                          : "bg-[#f5f5f0] text-[#78847a] hover:bg-[#e8eee7]"
                      }`}
                    >
                      {liked ? "✳ Highfived" : "✳ Highfive"}
                    </button>

                    <span className="text-sm text-[#89938b]">
                      {postReactions.length}{" "}
                      {postReactions.length === 1 ? "Highfive" : "Highfives"}
                    </span>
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
