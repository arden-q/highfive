"use client";

import { Suspense, useEffect, useMemo, useState } from "react";
import { useParams } from "next/navigation";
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
  content: string;
  created_at: string;
};

type ProofItem = {
  id: string;
  goal_id: string;
  goal_title: string;
  storage_path: string;
  media_type: "image" | "video";
  signedUrl: string;
};

function UserProfileContent() {
  const params = useParams();
  const targetId = typeof params?.id === "string" ? params.id : "";
  const supabase = useMemo(() => createClient(), []);

  const [meId, setMeId] = useState<string | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [posts, setPosts] = useState<Post[]>([]);
  const [proofs, setProofs] = useState<ProofItem[]>([]);
  const [followersCount, setFollowersCount] = useState(0);
  const [followingCount, setFollowingCount] = useState(0);
  const [isFollowing, setIsFollowing] = useState(false);
  const [tab, setTab] = useState<"Posts" | "Wins" | "About">("Posts");
  const [loading, setLoading] = useState(true);
  const [busyFollow, setBusyFollow] = useState(false);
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
      setMeId(user?.id ?? null);

      const [
        profileRes,
        followersRes,
        followingRes,
        postsRes,
        goalsRes,
        proofsRes,
        followCheckRes,
      ] = await Promise.all([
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
          .select("id, content, created_at")
          .eq("user_id", targetId)
          .order("created_at", { ascending: false }),

        supabase
          .from("goals")
          .select("id, title")
          .eq("user_id", targetId)
          .eq("goal_type", "competition")
          .eq("is_completed", true),

        supabase
          .from("goal_proofs")
          .select("id, goal_id, storage_path, media_type")
          .eq("user_id", targetId),

        user
          ? supabase
              .from("follows")
              .select("id")
              .eq("follower_id", user.id)
              .eq("following_id", targetId)
              .maybeSingle()
          : Promise.resolve({ data: null }),
      ]);

      if (!active) return;

      if (profileRes.error) {
        setError(profileRes.error.message);
        setLoading(false);
        return;
      }

      setProfile((profileRes.data as Profile) || null);
      setFollowersCount(followersRes.count ?? 0);
      setFollowingCount(followingRes.count ?? 0);
      setPosts((postsRes.data || []) as Post[]);
      setIsFollowing(Boolean(followCheckRes?.data));

      if (!proofsRes.error && proofsRes.data) {
        const goalTitleMap: Record<string, string> = {};
        for (const g of goalsRes.data || []) {
          goalTitleMap[g.id] = g.title;
        }

        const loadedProofs = await Promise.all(
          proofsRes.data.map(async (p) => {
            const { data } = await supabase.storage
              .from("goal-proofs")
              .createSignedUrl(p.storage_path, 3600);

            return {
              id: p.id,
              goal_id: p.goal_id,
              goal_title: goalTitleMap[p.goal_id] || "Completed goal",
              storage_path: p.storage_path,
              media_type: p.media_type as "image" | "video",
              signedUrl: data?.signedUrl || "",
            };
          })
        );

        if (active) setProofs(loadedProofs);
      }

      setLoading(false);
    }

    load();
    return () => {
      active = false;
    };
  }, [supabase, targetId]);

  async function toggleFollow() {
    if (!meId || !targetId || meId === targetId) return;
    setBusyFollow(true);
    setError("");

    if (isFollowing) {
      const { error: delError } = await supabase
        .from("follows")
        .delete()
        .eq("follower_id", meId)
        .eq("following_id", targetId);

      if (delError) setError(delError.message);
      else {
        setIsFollowing(false);
        setFollowersCount((c) => Math.max(0, c - 1));
      }
    } else {
      const { error: insError } = await supabase.from("follows").insert({
        follower_id: meId,
        following_id: targetId,
      });

      if (insError) setError(insError.message);
      else {
        setIsFollowing(true);
        setFollowersCount((c) => c + 1);
      }
    }

    setBusyFollow(false);
  }

  if (loading) {
    return (
      <main className="min-h-screen bg-hf-bg px-5 py-12 text-center text-sm text-hf-secondary">
        Loading profile...
      </main>
    );
  }

  if (!profile) {
    return (
      <main className="min-h-screen bg-hf-bg px-5 py-12 text-center text-hf-text">
        <p className="text-sm text-hf-secondary">
          {error || "Profile not found."}
        </p>
        <a
          href="/friends"
          className="mt-4 inline-block rounded-full bg-hf-surface px-5 py-2 text-sm font-semibold"
        >
          ← Back to friends
        </a>
      </main>
    );
  }

  const isMe = meId === profile.id;

  return (
    <main className="min-h-screen bg-hf-bg px-5 py-8 pb-24 text-hf-text">
      <div className="mx-auto max-w-3xl rounded-3xl bg-hf-card p-6 shadow-sm sm:p-8">
        <div className="flex items-center justify-between border-b border-[var(--hf-border)] pb-4">
          <a
            href="/friends"
            className="text-sm font-semibold text-[var(--hf-text-secondary)] hover:text-hf-text"
          >
            ← Friends
          </a>
          <span className="text-xl font-bold text-hf-primary">
            highfive <span className="text-hf-primary">✳</span>
          </span>
        </div>

        <section className="flex flex-wrap items-center gap-6 py-7">
          <div className="grid h-24 w-24 shrink-0 place-items-center overflow-hidden rounded-full border-4 border-[var(--hf-surface)] bg-gradient-to-br from-[#398beb] to-[#174a85] text-3xl font-bold text-white">
            {profile.avatar_url ? (
              <img
                src={profile.avatar_url}
                alt={profile.display_name || "Profile"}
                className="h-full w-full object-cover"
              />
            ) : (
              (profile.display_name || profile.username || "?")
                .charAt(0)
                .toUpperCase()
            )}
          </div>

          <div className="min-w-[200px] flex-1">
            <h1 className="text-2xl font-bold tracking-tight">
              {profile.display_name || "Highfive member"}
            </h1>
            <p className="text-sm text-[var(--hf-text-secondary)]">
              @{profile.username || "username"}
            </p>
            <p className="mt-2 text-sm text-[var(--hf-text-secondary)]">
              {profile.bio || "No bio yet."}
            </p>

            {isMe ? (
              <a
                href="/profile"
                className="mt-3 inline-block rounded-xl bg-hf-surface px-4 py-2 text-xs font-bold text-hf-primary"
              >
                Edit Profile
              </a>
            ) : (
              meId && (
                <button
                  onClick={toggleFollow}
                  disabled={busyFollow}
                  className={`mt-3 rounded-xl px-5 py-2 text-xs font-bold ${
                    isFollowing
                      ? "bg-hf-surface text-hf-primary"
                      : "bg-[var(--hf-primary)] text-white"
                  }`}
                >
                  {busyFollow ? "..." : isFollowing ? "Following" : "Follow"}
                </button>
              )
            )}
          </div>
        </section>

        {error && (
          <p className="mb-4 rounded-xl bg-[#fceeee] p-3 text-xs text-[#b94c4c]">
            {error}
          </p>
        )}

        <section className="mb-6 flex items-center justify-around rounded-2xl bg-[var(--hf-surface)] py-4">
          <div className="text-center">
            <p className="text-xl font-bold text-[var(--hf-primary)]">{proofs.length}</p>
            <p className="text-xs text-hf-secondary">Wins</p>
          </div>
          <div className="h-8 w-px bg-[var(--hf-border)]" />
          <div className="text-center">
            <p className="text-xl font-bold text-[var(--hf-primary)]">{followersCount}</p>
            <p className="text-xs text-hf-secondary">Followers</p>
          </div>
          <div className="h-8 w-px bg-[var(--hf-border)]" />
          <div className="text-center">
            <p className="text-xl font-bold text-[var(--hf-primary)]">{followingCount}</p>
            <p className="text-xs text-hf-secondary">Following</p>
          </div>
        </section>

        <div className="flex gap-6 border-b border-[var(--hf-border)]">
          {(["Posts", "Wins", "About"] as const).map((item) => (
            <button
              key={item}
              onClick={() => setTab(item)}
              className={`border-b-[3px] px-2 pb-3 text-sm font-bold transition ${
                tab === item
                  ? "border-[var(--hf-primary)] text-[var(--hf-primary)]"
                  : "border-transparent text-[var(--hf-text-secondary)]"
              }`}
            >
              {item === "Wins" ? `Wins (${proofs.length})` : item}
            </button>
          ))}
        </div>

        {tab === "Posts" ? (
          posts.length === 0 ? (
            <p className="py-10 text-center text-sm text-[var(--hf-text-secondary)]">
              No posts yet.
            </p>
          ) : (
            <div className="mt-5 space-y-3">
              {posts.map((post) => (
                <article
                  key={post.id}
                  className="rounded-2xl bg-[var(--hf-surface)] p-4 text-sm"
                >
                  <p className="whitespace-pre-wrap text-hf-text">
                    {post.content}
                  </p>
                  <p className="mt-2 text-xs text-[var(--hf-text-secondary)]">
                    {new Date(post.created_at).toLocaleDateString("en-US", {
                      month: "short",
                      day: "numeric",
                    })}
                  </p>
                </article>
              ))}
            </div>
          )
        ) : tab === "Wins" ? (
          proofs.length === 0 ? (
            <p className="py-10 text-center text-sm text-[var(--hf-text-secondary)]">
              No competition wins visible yet.
            </p>
          ) : (
            <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2">
              {proofs.map((proof) => {
                const isHeic = proof.storage_path
                  .toLowerCase()
                  .endsWith(".heic");

                return (
                  <article
                    key={proof.id}
                    className="overflow-hidden rounded-2xl bg-[var(--hf-surface)]"
                  >
                    <div className="grid h-44 w-full place-items-center bg-[#eae7de]">
                      {!proof.signedUrl ? (
                        <span className="text-xs text-hf-secondary">
                          Preview unavailable
                        </span>
                      ) : proof.media_type === "image" && isHeic ? (
                        <a
                          href={proof.signedUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="rounded-xl bg-hf-card px-3 py-2 text-xs font-bold text-[var(--hf-primary)]"
                        >
                          📸 Open HEIC proof →
                        </a>
                      ) : proof.media_type === "image" ? (
                        <a
                          href={proof.signedUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="h-full w-full"
                        >
                          <img
                            src={proof.signedUrl}
                            alt={proof.goal_title}
                            className="h-full w-full object-cover"
                          />
                        </a>
                      ) : (
                        <video
                          src={proof.signedUrl}
                          controls
                          className="h-full w-full object-cover"
                        />
                      )}
                    </div>
                    <div className="p-3">
                      <p className="text-xs font-bold text-hf-text">
                        {proof.goal_title}
                      </p>
                      {proof.signedUrl && (
                        <a
                          href={proof.signedUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="mt-1 inline-block text-[11px] font-bold text-[var(--hf-primary)]"
                        >
                          Open full proof →
                        </a>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          )
        ) : (
          <div className="mt-5 rounded-2xl bg-[var(--hf-surface)] p-5 text-sm">
            <p className="text-[11px] font-bold uppercase tracking-wider text-[var(--hf-primary)]">
              About
            </p>
            <p className="mt-2 text-[var(--hf-text-secondary)]">
              {profile.bio || "This person hasn't added a bio yet."}
            </p>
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
        <main className="min-h-screen bg-hf-bg px-5 py-12 text-center text-sm text-hf-secondary">
          Loading profile...
        </main>
      }
    >
      <UserProfileContent />
    </Suspense>
  );
}
