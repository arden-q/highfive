"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { LogOut, Pencil, Sparkles, Trash2, Users } from "lucide-react";
import { createClient } from "@/lib/supabase";
import { compressImageFile } from "@/lib/compressImage";
import PageHeader from "@/components/PageHeader";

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

type ProofItem = {
  id: string;
  goal_id: string;
  goal_title: string;
  storage_path: string;
  media_type: "image" | "video";
  signedUrl: string;
};

export default function ProfilePage() {
  const supabase = useMemo(() => createClient(), []);
  const [galleryIndexByGoal, setGalleryIndexByGoal] = useState<
    Record<string, number>
  >({});
  const [profile, setProfile] = useState<Profile | null>(null);
  const [name, setName] = useState("");
  const [username, setUsername] = useState("");
  const [bio, setBio] = useState("");
  const [avatar, setAvatar] = useState<File | null>(null);
  const [editing, setEditing] = useState(false);
  const [tab, setTab] = useState<"Posts" | "Wins" | "About">("Posts");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [loggedIn, setLoggedIn] = useState(false);
  const [followersCount, setFollowersCount] = useState(0);
  const [followingCount, setFollowingCount] = useState(0);
  const [posts, setPosts] = useState<Post[]>([]);
  const [reactions, setReactions] = useState<Reaction[]>([]);
  const [proofs, setProofs] = useState<ProofItem[]>([]);

  useEffect(() => {
    let active = true;

    async function loadProfile() {
      setLoading(true);
      setError("");

      const {
        data: { user },
        error: authError,
      } = await supabase.auth.getUser();

      if (!active) return;

      if (authError || !user) {
        setLoggedIn(false);
        setLoading(false);
        return;
      }

      setLoggedIn(true);

      const [
        profileResult,
        followersResult,
        followingResult,
        postsResult,
        goalsResult,
        proofsResult,
      ] = await Promise.all([
        supabase
          .from("profiles")
          .select("id, username, display_name, bio, avatar_url")
          .eq("id", user.id)
          .maybeSingle(),

        supabase
          .from("follows")
          .select("id", { count: "exact", head: true })
          .eq("following_id", user.id),

        supabase
          .from("follows")
          .select("id", { count: "exact", head: true })
          .eq("follower_id", user.id),

        supabase
          .from("feed_posts")
          .select("id, user_id, content, created_at")
          .eq("user_id", user.id)
          .order("created_at", { ascending: false }),

        supabase
          .from("goals")
          .select("id, title")
          .eq("user_id", user.id),

        supabase
          .from("goal_proofs")
          .select("id, goal_id, storage_path, media_type")
          .eq("user_id", user.id),
      ]);

      if (!active) return;

      if (followersResult.error || followingResult.error) {
        setError(
          followersResult.error?.message ||
            followingResult.error?.message ||
            "Could not load follower counts."
        );
      } else {
        setFollowersCount(followersResult.count ?? 0);
        setFollowingCount(followingResult.count ?? 0);
      }

      if (postsResult.error) {
        setError(postsResult.error.message);
      } else {
        const userPosts = (postsResult.data || []) as Post[];
        setPosts(userPosts);

        if (userPosts.length > 0) {
          const { data: reactionData, error: reactionError } = await supabase
            .from("post_highfives")
            .select("post_id, user_id")
            .in(
              "post_id",
              userPosts.map((post) => post.id)
            );

          if (!active) return;

          if (reactionError) {
            setError(reactionError.message);
          } else {
            setReactions((reactionData || []) as Reaction[]);
          }
        } else {
          setReactions([]);
        }
      }

      if (!proofsResult.error && proofsResult.data) {
        const goalTitleMap = new Map<string, string>();
        for (const g of goalsResult.data || []) {
          goalTitleMap.set(g.id, g.title);
        }

        const loadedProofs = await Promise.all(
          proofsResult.data.map(async (p) => {
            const { data } = await supabase.storage
              .from("goal-proofs")
              .createSignedUrl(p.storage_path, 3600);

            return {
              id: p.id,
              goal_id: p.goal_id,
              goal_title: goalTitleMap.get(p.goal_id) || "Completed goal",
              storage_path: p.storage_path,
              media_type: p.media_type as "image" | "video",
              signedUrl: data?.signedUrl || "",
            };
          })
        );

        if (active) setProofs(loadedProofs);
      }

      if (profileResult.error) {
        setError(profileResult.error.message);
        setLoading(false);
        return;
      }

      if (profileResult.data) {
        const currentProfile = profileResult.data as Profile;
        setProfile(currentProfile);
        setName(currentProfile.display_name ?? "");
        setUsername(currentProfile.username ?? "");
        setBio(currentProfile.bio ?? "");
      } else {
        setError("Your profile could not be found.");
      }

      setLoading(false);
    }

    loadProfile();

    return () => {
      active = false;
    };
  }, [supabase]);

  async function saveProfile() {
    if (!profile) return;

    const safeName = name.trim();
    const safeUsername = username.trim().replace(/^@/, "");
    const safeBio = bio.trim();

    if (!safeName || !safeUsername) {
      setError("Name and username are required.");
      return;
    }

    setSaving(true);
    setError("");
    setMessage("");

    let uploadedPath = "";
    let avatarUrl = profile.avatar_url;
    if (avatar) {
      try {
        const file = await compressImageFile(avatar, 640, 0.85);
        const extension = ({"image/jpeg":"jpg","image/png":"png","image/webp":"webp"} as Record<string,string>)[file.type];
        if (!extension || file.size > 5 * 1024 * 1024) throw Error();
        const path = `${profile.id}/${crypto.randomUUID()}.${extension}`;
        const bucket = supabase.storage.from("avatars");
        const upload = await bucket.upload(path, file, {contentType:file.type, upsert:false});
        if (upload.error) throw Error();
        uploadedPath = path;
        avatarUrl = bucket.getPublicUrl(path).data.publicUrl;
      } catch {
        setError("Couldn’t upload your picture. Use a JPG, PNG or WebP under 5 MB and check avatar storage access.");
        setSaving(false);
        return;
      }
    }
    const { data, error: saveError } = await supabase
      .from("profiles")
      .update({
        display_name: safeName,
        username: safeUsername,
        bio: safeBio || null,
        ...(uploadedPath ? {avatar_url: avatarUrl} : {}),
      })
      .eq("id", profile.id)
      .select("id, username, display_name, bio, avatar_url")
      .single();

    if (saveError) {
      if (uploadedPath && saveError.code) await supabase.storage.from("avatars").remove([uploadedPath]);
      setError(saveError.message);
      setSaving(false);
      return;
    }

    const updatedProfile = data as Profile;
    setProfile(updatedProfile);
    setAvatar(null);
    if (uploadedPath && profile.avatar_url) {
      const bucket = supabase.storage.from("avatars");
      const base = bucket.getPublicUrl(profile.id + "/").data.publicUrl;
      const old = profile.avatar_url.startsWith(base) ? profile.avatar_url.slice(base.length) : "";
      if (/^[0-9a-f-]{36}\.(jpg|png|webp)$/.test(old)) await bucket.remove([profile.id + "/" + old]);
    }
    setName(updatedProfile.display_name ?? "");
    setUsername(updatedProfile.username ?? "");
    setBio(updatedProfile.bio ?? "");
    setEditing(false);
    setMessage("Your profile has been saved.");
    setSaving(false);
  }

  async function deletePost(postId: string) {
    if (!profile) return;

    const { error: deleteError } = await supabase
      .from("feed_posts")
      .delete()
      .eq("id", postId)
      .eq("user_id", profile.id);

    if (deleteError) {
      setError(deleteError.message);
      return;
    }

    setPosts((current) => current.filter((post) => post.id !== postId));
    setReactions((current) =>
      current.filter((reaction) => reaction.post_id !== postId)
    );
  }

  function timeAgo(date: string) {
    const seconds = Math.floor((Date.now() - new Date(date).getTime()) / 1000);
    if (seconds < 60) return "Just now";
    if (seconds < 3600) return `${Math.floor(seconds / 60)}m ago`;
    if (seconds < 86400) return `${Math.floor(seconds / 3600)}h ago`;
    return `${Math.floor(seconds / 86400)}d ago`;
  }

  function openEditor() {
    if (!profile) return;
    setName(profile.display_name ?? "");
    setUsername(profile.username ?? "");
    setBio(profile.bio ?? "");
    setError("");
    setMessage("");
    setAvatar(null);
    setEditing(true);
  }

  async function handleLogout() {
    await supabase.auth.signOut();
    window.location.href = location.protocol === "capacitor:" ? "#/login" : "/login";
  }

  if (loading) {
    return (
      <main className="min-h-screen bg-hf-bg px-5 py-12 text-center text-sm text-hf-secondary">
        Loading your profile...
      </main>
    );
  }

  if (!loggedIn) {
    return (
      <main className="min-h-screen bg-hf-bg px-5 py-12 text-hf-text">
        <div className="mx-auto max-w-md rounded-3xl border border-hf-border bg-hf-card p-8 text-center">
          <h1 className="text-2xl font-bold text-hf-primary">
            highfive{" "}
            <span className="inline-block h-2 w-2 rounded-full bg-hf-primary" />
          </h1>
          <p className="mt-3 text-sm text-hf-secondary">
            Please sign in to view your profile.
          </p>
          <Link
            href="/login"
            className="mt-5 inline-block rounded-full bg-hf-primary px-6 py-2.5 text-sm font-semibold text-white hover:bg-hf-primary-hover"
          >
            Sign in
          </Link>
        </div>
      </main>
    );
  }

  if (!profile) {
    return (
      <main className="min-h-screen bg-hf-bg px-5 py-12 text-center text-hf-text">
        <p className="text-sm text-hf-secondary">
          {error || "Your profile could not be loaded."}
        </p>
        <Link
          href="/"
          className="mt-4 inline-block rounded-full bg-hf-surface px-5 py-2 text-sm font-semibold text-hf-deep"
        >
          ← Back to dashboard
        </Link>
      </main>
    );
  }

  const displayName = profile.display_name || "Highfive member";
  const proofsByGoal = proofs.reduce<Record<string, ProofItem[]>>(
    (acc, item) => {
      if (!acc[item.goal_id]) acc[item.goal_id] = [];
      acc[item.goal_id].push(item);
      return acc;
    },
    {}
  );

  return (
    <main className="min-h-screen bg-hf-bg px-5 py-8 pb-24 text-hf-text">
      <div className="mx-auto max-w-3xl">
        <PageHeader
          title="Profile"
          rightSlot={
            <button
              type="button"
              onClick={handleLogout}
              className="inline-flex items-center gap-1.5 rounded-full border border-hf-border bg-hf-surface px-3.5 py-2 text-xs font-semibold text-hf-secondary whitespace-nowrap shrink-0 hover:text-hf-text"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span>Log out</span>
            </button>
          }
        />

        <div className="rounded-3xl border border-hf-border bg-hf-card p-6 sm:p-8">
          {/* Profile header */}
          <section className="flex flex-wrap items-center gap-6 pb-7">
            <div className="grid h-24 w-24 shrink-0 place-items-center overflow-hidden rounded-full border-4 border-hf-surface bg-gradient-to-br from-[#398beb] to-[#174a85] text-3xl font-bold text-white">
              {profile.avatar_url ? (
                <img
                  src={profile.avatar_url}
                  alt={displayName}
                  className="h-full w-full object-cover"
                />
              ) : (
                displayName.charAt(0).toUpperCase()
              )}
            </div>

            <div className="min-w-[200px] flex-1">
              <h2 className="text-2xl font-bold tracking-tight text-hf-text">
                {displayName}
              </h2>
              <p className="text-sm text-hf-secondary">
                @{profile.username || "username"}
              </p>
              <p className="mt-2 text-sm text-hf-secondary">
                {profile.bio ||
                  "Add a short bio to tell friends what you're working on."}
              </p>

              <div className="mt-4 flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={openEditor}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-hf-surface px-4 py-2 text-xs font-bold text-hf-deep hover:bg-hf-surface-hover"
                >
                  <Pencil className="h-3.5 w-3.5" />
                  <span>Edit profile</span>
                </button>

                <Link
                  href="/friends"
                  className="inline-flex items-center gap-1.5 rounded-xl border border-hf-border bg-hf-bg px-4 py-2 text-xs font-bold text-hf-primary hover:bg-hf-surface"
                >
                  <Users className="h-3.5 w-3.5" />
                  <span>Friends list →</span>
                </Link>
              </div>
            </div>
          </section>

          {message && (
            <p className="mb-4 rounded-xl border border-hf-border bg-hf-surface px-4 py-2.5 text-xs font-semibold text-hf-primary">
              {message}
            </p>
          )}

          {error && (
            <p className="mb-4 rounded-xl bg-[var(--hf-danger-bg)] px-4 py-2.5 text-xs font-semibold text-[var(--hf-danger)]">
              {error}
            </p>
          )}

          {/* Stats */}
          <section className="mb-6 flex items-center justify-around rounded-2xl border border-hf-border bg-hf-surface py-4">
            <div className="flex-1 text-center">
              <p className="text-xl font-bold text-hf-primary">{posts.length}</p>
              <p className="text-xs text-hf-secondary">Posts</p>
            </div>
            <div className="h-8 w-px bg-hf-border" />
            <Link
              href="/friends"
              className="flex-1 text-center transition hover:opacity-80"
            >
              <p className="text-xl font-bold text-hf-primary">
                {followersCount}
              </p>
              <p className="text-xs text-hf-secondary">Followers</p>
            </Link>
            <div className="h-8 w-px bg-hf-border" />
            <Link
              href="/friends"
              className="flex-1 text-center transition hover:opacity-80"
            >
              <p className="text-xl font-bold text-hf-primary">
                {followingCount}
              </p>
              <p className="text-xs text-hf-secondary">Following</p>
            </Link>
          </section>

          {/* Tabs */}
          <div className="flex gap-6 border-b border-hf-border">
            {(["Posts", "Wins", "About"] as const).map((item) => (
              <button
                key={item}
                type="button"
                onClick={() => setTab(item)}
                className={`border-b-[3px] px-2 pb-3 text-sm font-bold transition ${
                  tab === item
                    ? "border-hf-primary text-hf-primary"
                    : "border-transparent text-hf-secondary"
                }`}
              >
                {item === "Wins" ? `Wins (${proofs.length})` : item}
              </button>
            ))}
          </div>

          {tab === "Posts" ? (
            posts.length === 0 ? (
              <div className="py-10 text-center">
                <p className="text-sm text-hf-secondary">
                  Your shared wins and updates will appear here.
                </p>
                <Link
                  href="/feed"
                  className="mt-3 inline-block rounded-full bg-hf-surface px-4 py-2 text-xs font-semibold text-hf-deep hover:bg-hf-surface-hover"
                >
                  Open feed
                </Link>
              </div>
            ) : (
              <div className="mt-5 space-y-3">
                {posts.map((post) => {
                  const count = reactions.filter(
                    (r) => r.post_id === post.id
                  ).length;

                  return (
                    <article
                      key={post.id}
                      className="rounded-2xl border border-hf-border bg-hf-surface p-4 text-sm"
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-xs text-hf-secondary">
                          {timeAgo(post.created_at)}
                        </span>
                        <button
                          type="button"
                          onClick={() => deletePost(post.id)}
                          aria-label="Delete post"
                          className="inline-flex items-center gap-1 text-xs text-hf-secondary hover:text-[var(--hf-danger)]"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          <span>Delete</span>
                        </button>
                      </div>
                      <p className="mt-2 whitespace-pre-wrap text-hf-text">
                        {post.content}
                      </p>
                      <div className="mt-3 border-t border-hf-border pt-2">
                        <span className="inline-flex items-center gap-1 text-xs font-semibold text-hf-primary">
                          <Sparkles className="h-3.5 w-3.5" />
                          {count} {count === 1 ? "Highfive" : "Highfives"}
                        </span>
                      </div>
                    </article>
                  );
                })}
              </div>
            )
          ) : tab === "Wins" ? (
            Object.keys(proofsByGoal).length === 0 ? (
              <div className="py-10 text-center">
                <p className="text-sm text-hf-secondary">
                  Uploaded goal proofs will appear here as a progress gallery.
                </p>
              </div>
            ) : (
              <div className="mt-5 space-y-4">
                {Object.entries(proofsByGoal).map(([goalId, items]) => {
                  const activeIdx = Math.min(
                    galleryIndexByGoal[goalId] || 0,
                    Math.max(0, items.length - 1)
                  );
                  const goalTitle = items[0]?.goal_title || "Completed goal";

                  return (
                    <div
                      key={goalId}
                      className="rounded-2xl border border-hf-border bg-hf-surface p-4"
                    >
                      <div className="mb-3 flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <p className="truncate text-sm font-bold text-hf-text">
                            {goalTitle}
                          </p>
                          <p className="text-xs text-hf-secondary">
                            Proof {activeIdx + 1} of {items.length}
                          </p>
                        </div>

                        {items.length > 1 && (
                          <div className="flex shrink-0 items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() =>
                                setGalleryIndexByGoal((prev) => ({
                                  ...prev,
                                  [goalId]: Math.max(0, activeIdx - 1),
                                }))
                              }
                              disabled={activeIdx === 0}
                              className="rounded-full bg-hf-card px-3 py-1 text-xs font-semibold text-hf-text hover:bg-hf-surface-hover disabled:opacity-40"
                            >
                              Prev
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                setGalleryIndexByGoal((prev) => ({
                                  ...prev,
                                  [goalId]: Math.min(
                                    items.length - 1,
                                    activeIdx + 1
                                  ),
                                }))
                              }
                              disabled={activeIdx === items.length - 1}
                              className="rounded-full bg-hf-card px-3 py-1 text-xs font-semibold text-hf-text hover:bg-hf-surface-hover disabled:opacity-40"
                            >
                              Next
                            </button>
                          </div>
                        )}
                      </div>

                      <div className="flex snap-x snap-mandatory gap-3 overflow-x-auto pb-1">
                        {items.map((proof, idx) => (
                          <div
                            key={proof.id}
                            onClick={() =>
                              setGalleryIndexByGoal((prev) => ({
                                ...prev,
                                [goalId]: idx,
                              }))
                            }
                            className="w-full shrink-0 snap-center"
                          >
                            {proof.signedUrl ? (
                              proof.media_type === "video" ? (
                                <video
                                  src={proof.signedUrl}
                                  controls
                                  className="max-h-72 w-full rounded-xl object-cover"
                                />
                              ) : proof.storage_path
                                  .toLowerCase()
                                  .endsWith(".heic") ? (
                                <a
                                  href={proof.signedUrl}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="inline-flex items-center gap-2 rounded-xl border border-hf-border bg-hf-card px-3.5 py-2 text-xs font-semibold text-hf-primary"
                                >
                                  Open HEIC proof →
                                </a>
                              ) : (
                                <img
                                  src={proof.signedUrl}
                                  alt={`${goalTitle} proof ${idx + 1}`}
                                  className="max-h-72 w-full rounded-xl object-cover"
                                />
                              )
                            ) : (
                              <p className="text-xs text-hf-secondary">
                                Proof uploaded. Preview unavailable.
                              </p>
                            )}
                          </div>
                        ))}
                      </div>
                    </div>
                  );
                })}
              </div>
            )
          ) : (
            <div className="mt-5 rounded-2xl border border-hf-border bg-hf-surface p-5 text-sm">
              <p className="text-[11px] font-bold uppercase tracking-wider text-hf-primary">
                About
              </p>
              <p className="mt-2 text-hf-secondary">
                {profile.bio || "No bio added yet."}
              </p>
              <p className="mt-4 border-t border-hf-border pt-3 text-xs text-hf-secondary">
                @{profile.username || "username"}
              </p>
            </div>
          )}
        </div>

        {/* Edit Profile Modal */}
        {editing && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs"
            onClick={() => {
              setEditing(false);
              setError("");
            }}
          >
            <div
              className="max-h-[85dvh] overflow-y-auto w-full max-w-md rounded-3xl border border-hf-border bg-hf-card p-6 shadow-xl"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="mb-5 flex items-center justify-between">
                <h2 className="text-xl font-bold text-hf-text">Edit profile</h2>
                <button
                  type="button"
                  onClick={() => {
                    setEditing(false);
                    setError("");
                  }}
                  aria-label="Close editor"
                  className="grid h-8 w-8 place-items-center rounded-full bg-hf-surface text-hf-secondary hover:text-hf-text"
                >
                  ×
                </button>
              </div>

              <label className="mb-4 block text-sm text-hf-secondary">
                Public profile photo
                <input type="file" accept="image/jpeg,image/png,image/webp" disabled={saving} className="mt-2 block w-full text-sm text-hf-primary" onChange={e=>setAvatar(e.target.files?.[0]??null)} />
              </label>
              <label className="mb-1 block text-xs font-semibold text-hf-secondary">
                Display name
              </label>
              <input
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Your name"
                className="mb-4 w-full rounded-xl border border-hf-border bg-hf-surface px-4 py-2.5 text-sm text-hf-text outline-none focus:border-hf-primary"
              />

              <label className="mb-1 block text-xs font-semibold text-hf-secondary">
                Username
              </label>
              <input
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="yourusername"
                className="mb-4 w-full rounded-xl border border-hf-border bg-hf-surface px-4 py-2.5 text-sm text-hf-text outline-none focus:border-hf-primary"
              />

              <label className="mb-1 block text-xs font-semibold text-hf-secondary">
                Bio
              </label>
              <textarea
                value={bio}
                onChange={(e) => setBio(e.target.value)}
                placeholder="Tell friends what you're working toward..."
                rows={3}
                className="mb-4 w-full resize-none rounded-xl border border-hf-border bg-hf-surface px-4 py-2.5 text-sm text-hf-text outline-none focus:border-hf-primary"
              />

              {error && (
                <p className="mb-3 rounded-xl bg-[var(--hf-danger-bg)] px-3 py-2 text-xs text-[var(--hf-danger)]">
                  {error}
                </p>
              )}

              <button
                type="button"
                onClick={saveProfile}
                disabled={saving}
                className="w-full rounded-xl bg-hf-primary py-3 text-sm font-semibold text-white hover:bg-hf-primary-hover disabled:opacity-60"
              >
                {saving ? "Saving..." : "Save changes"}
              </button>

              <button
                type="button"
                onClick={() => {
                  setEditing(false);
                  setError("");
                }}
                className="mt-2 w-full rounded-xl bg-hf-surface py-2.5 text-sm font-semibold text-hf-secondary hover:text-hf-text"
              >
                Cancel
              </button>
            </div>
          </div>
        )}
      </div>
    </main>
  );
}
