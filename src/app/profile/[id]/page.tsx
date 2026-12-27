"use client";

import { Suspense, useEffect, useMemo, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { createClient } from "@/lib/supabase";

type Profile = {
  id: string;
  username: string | null;
  display_name: string | null;
  bio: string | null;
  avatar_url: string | null;
};

type Post = {
  id: string;
  user_id: string;
  content: string;
  created_at: string;
};

type Reaction = {
  post_id: string;
  user_id: string;
};

function UserProfileContent() {
  const params = useParams();
  const targetId = typeof params?.id === "string" ? params.id : "";
  const supabase = useMemo(() => createClient(), []);

  const [currentUserId, setCurrentUserId] = useState("");
  const [profile, setProfile] = useState<Profile | null>(null);
  const [posts, setPosts] = useState<Post[]>([]);
  const [reactions, setReactions] = useState<Reaction[]>([]);
  const [followersCount, setFollowersCount] = useState(0);
  const [followingCount, setFollowingCount] = useState(0);
  const [isFollowing, setIsFollowing] = useState(false);
  const [busyFollow, setBusyFollow] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!targetId) return;
    let active = true;

    async function load() {
      setLoading(true);
      setError("");

      const {
        data: { user },
      } = await supabase.auth.getUser();

      if (!active) return;

      const viewerId = user?.id ?? "";
      setCurrentUserId(viewerId);

      const [profileResult, followersResult, followingResult, postsResult] =
        await Promise.all([
          supabase
            .from("profiles")
            .select("id, username, display_name, bio, avatar_url")
            .eq("id", targetId)
            .maybeSingle(),

          supabase
            .from("follows")
            .select("id", { count: "exact", head: true })
            .eq("following_id", targetId),

          supabase
            .from("follows")
            .select("id", { count: "exact", head: true })
            .eq("follower_id", targetId),

          supabase
            .from("feed_posts")
            .select("id, user_id, content, created_at")
            .eq("user_id", targetId)
            .order("created_at", { ascending: false }),
        ]);

      if (!active) return;

      if (profileResult.error) {
        setError(profileResult.error.message);
        setLoading(false);
        return;
      }

      if (!profileResult.data) {
        setError("Profile not found.");
        setLoading(false);
        return;
      }

      setProfile(profileResult.data as Profile);
      setFollowersCount(followersResult.count ?? 0);
      setFollowingCount(followingResult.count ?? 0);

      const userPosts = (postsResult.data || []) as Post[];
      setPosts(userPosts);

      if (userPosts.length > 0) {
        const { data: reactionData } = await supabase
          .from("post_highfives")
          .select("post_id, user_id")
          .in(
            "post_id",
            userPosts.map((p) => p.id)
          );

        if (active) {
          setReactions((reactionData || []) as Reaction[]);
        }
      }

      if (viewerId && viewerId !== targetId) {
        const { data: followRow } = await supabase
          .from("follows")
          .select("id")
          .eq("follower_id", viewerId)
          .eq("following_id", targetId)
          .maybeSingle();

        if (active) {
          setIsFollowing(Boolean(followRow));
        }
      }

      setLoading(false);
    }

    load();

    return () => {
      active = false;
    };
  }, [supabase, targetId]);

  async function toggleFollow() {
    if (!currentUserId || currentUserId === targetId || busyFollow) return;

    setBusyFollow(true);
    setError("");

    if (isFollowing) {
      const { error: deleteError } = await supabase
        .from("follows")
        .delete()
        .eq("follower_id", currentUserId)
        .eq("following_id", targetId);

      if (deleteError) {
        setError(deleteError.message);
      } else {
        setIsFollowing(false);
        setFollowersCount((c) => Math.max(0, c - 1));
      }
    } else {
      const { error: insertError } = await supabase.from("follows").insert({
        follower_id: currentUserId,
        following_id: targetId,
      });

      if (insertError) {
        setError(insertError.message);
      } else {
        setIsFollowing(true);
        setFollowersCount((c) => c + 1);
      }
    }

    setBusyFollow(false);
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

  if (loading) {
    return (
      <main className="min-h-screen bg-[#f8f6ef] px-4 py-8 text-[#373b35]">
        <div className="mx-auto max-w-2xl rounded-3xl bg-[#fffefa] p-8 text-center text-sm text-[#85877d] shadow-sm">
          Loading profile...
        </div>
      </main>
    );
  }

  if (!profile) {
    return (
      <main className="min-h-screen bg-[#f8f6ef] px-4 py-8 text-[#373b35]">
        <div className="mx-auto max-w-2xl rounded-3xl bg-[#fffefa] p-8 text-center shadow-sm">
          <p className="font-bold">{error || "Profile not found."}</p>
          <Link
            href="/friends"
            className="mt-4 inline-block rounded-full bg-[#eae6f8] px-5 py-2 text-sm font-semibold text-[#7165b5]"
          >
            ← Back to Friends
          </Link>
        </div>
      </main>
    );
  }

  const isSelf = currentUserId === profile.id;

  return (
    <main className="min-h-screen bg-[#f8f6ef] px-4 py-8 text-[#373b35]">
      <div className="mx-auto max-w-2xl rounded-3xl bg-[#fffefa] p-6 shadow-sm sm:p-8">
        <div className="flex items-center justify-between border-b border-[#f0eee6] pb-4">
          <Link href="/friends" className="text-sm font-semibold text-[#777c70]">
            ← Friends
          </Link>
          <span className="text-xl font-bold text-[#8276c9]">highfive ✋</span>
        </div>

        <section className="flex flex-wrap items-center gap-6 py-7">
          <div className="flex h-24 w-24 shrink-0 items-center justify-center overflow-hidden rounded-full border-4 border-[#f3f0e7] bg-gradient-to-br from-[#b8d5c0] to-[#c9bdf0] text-3xl font-bold text-white">
            {profile.avatar_url ? (
              <img
                src={profile.avatar_url}
                alt={profile.display_name || "Profile picture"}
                className="h-full w-full object-cover"
              />
            ) : (
              (profile.display_name || profile.username || "?")
                .charAt(0)
                .toUpperCase()
            )}
          </div>

          <div className="min-w-[200px] flex-1">
            <h1 className="text-2xl font-bold">
              {profile.display_name || "Highfive member"}
            </h1>
            <p className="text-sm text-[#92918b]">
              @{profile.username || "username"}
            </p>
            {profile.bio && (
              <p className="mt-2 text-sm leading-relaxed text-[#65695f]">
                {profile.bio}
              </p>
            )}

            <div className="mt-4">
              {isSelf ? (
                <Link
                  href="/profile"
                  className="inline-block rounded-xl bg-[#eae6f8] px-4 py-2 text-xs font-bold text-[#7165b5]"
                >
                  ✎ Edit Profile
                </Link>
              ) : (
                <button
                  onClick={toggleFollow}
                  disabled={!currentUserId || busyFollow}
                  className={`rounded-xl px-5 py-2 text-xs font-bold disabled:opacity-50 ${
                    isFollowing
                      ? "bg-[#eae6f8] text-[#7165b5]"
                      : "bg-[#9184cf] text-white"
                  }`}
                >
                  {busyFollow ? "..." : isFollowing ? "Following" : "Follow"}
                </button>
              )}
            </div>
          </div>
        </section>

        {error && (
          <p className="mb-4 rounded-xl bg-red-50 p-3 text-sm text-red-700">
            {error}
          </p>
        )}

        <section className="mb-7 flex items-center justify-around rounded-2xl bg-[#f5f4ec] py-4">
          <div className="flex flex-1 flex-col items-center">
            <strong className="text-xl text-[#7468b9]">{posts.length}</strong>
            <span className="text-xs text-[#85877d]">Posts</span>
          </div>
          <div className="h-8 w-px bg-[#e3e1d8]" />
          <div className="flex flex-1 flex-col items-center">
            <strong className="text-xl text-[#7468b9]">{followersCount}</strong>
            <span className="text-xs text-[#85877d]">Followers</span>
          </div>
          <div className="h-8 w-px bg-[#e3e1d8]" />
          <div className="flex flex-1 flex-col items-center">
            <strong className="text-xl text-[#7468b9]">{followingCount}</strong>
            <span className="text-xs text-[#85877d]">Following</span>
          </div>
        </section>

        <h2 className="mb-3 text-base font-bold text-[#484c43]">Posts</h2>

        {posts.length === 0 ? (
          <div className="rounded-2xl bg-[#f5f4ec] p-8 text-center text-sm text-[#92918b]">
            No posts shared yet.
          </div>
        ) : (
          <div className="space-y-3">
            {posts.map((post) => {
              const count = reactions.filter(
                (r) => r.post_id === post.id
              ).length;

              return (
                <article
                  key={post.id}
                  className="rounded-2xl bg-[#f5f4ec] p-4"
                >
                  <p className="text-xs text-[#92918b]">
                    {timeAgo(post.created_at)}
                  </p>
                  <p className="my-2 whitespace-pre-wrap break-words text-sm leading-6">
                    {post.content}
                  </p>
                  <div className="border-t border-[#e8e5dc] pt-2 text-xs font-bold text-[#64836a]">
                    ✳ {count} {count === 1 ? "Highfive" : "Highfives"}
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

export default function UserProfilePage() {
  return (
    <Suspense
      fallback={
        <main className="min-h-screen bg-[#f8f6ef] px-4 py-8 text-[#373b35]">
          <div className="mx-auto max-w-2xl rounded-3xl bg-[#fffefa] p-8 text-center text-sm text-[#85877d] shadow-sm">
            Loading profile...
          </div>
        </main>
      }
    >
      <UserProfileContent />
    </Suspense>
  );
}
