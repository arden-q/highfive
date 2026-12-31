"use client";

import {
  FormEvent,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase";

import {
  Bell,
  Users,
  RotateCw,
  Hand,
  MessageCircle,
  Send,
  MoreHorizontal,
  X,
  Award,
  PencilLine,
  UserPlus,
  Trash2,
} from "lucide-react";
import HighfiveLogo from "@/components/HighfiveLogo";
import "./feed.css";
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
  const [currentUserProfile, setCurrentUserProfile] = useState<Profile | null>(
    null,
  );
  const [posts, setPosts] = useState<FeedPost[]>([]);
  const [reactions, setReactions] = useState<Reaction[]>([]);
  const [comments, setComments] = useState<CommentRow[]>([]);
  const [commentDrafts, setCommentDrafts] = useState<Record<string, string>>(
    {},
  );
  const [submittingCommentPostId, setSubmittingCommentPostId] = useState<
    string | null
  >(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [filter, filterBy] = useState("Following"),
    [person, pick] = useState(""),
    [thread, open] = useState(""),
    [draft, write] = useState(""),
    [posting, send] = useState(false),
    [busy, lock] = useState(""),
    [failure, fail] = useState("");
  const composer = useRef<HTMLDialogElement>(null);
  const owner = useRef<string | null>(null);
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

  async function convertHeicToJpegUrl(
    signedUrl: string,
  ): Promise<string | null> {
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
    setPosts([]);
    setReactions([]);
    setComments([]);
    setCurrentUserProfile(null);
    setUserId(null);
    pick("");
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

    if (owner.current !== user.id) {
      write("");
      setCommentDrafts({});
      open("");
      owner.current = user.id;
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

    if (followRes.error || blockRes.error) {
      setLoading(false);
      setError("Couldn’t load your friends and blocks. Please refresh.");
      return;
    }
    const followedIds = (followRes.data || []).map((f) => f.following_id);
    const blockedIds = new Set((blockRes.data || []).map((b) => b.blocked_id));

    const allowedUserIds = [...new Set([user.id, ...followedIds])].filter(
      (id) => !blockedIds.has(id),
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

    const rawPosts = (postRows || []).filter((p) =>
      allowedUserIds.includes(p.user_id),
    );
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

    if (
      [commentsRes, reactionsRes, proofsRes].some(
        (res) => "error" in res && res.error,
      )
    )
      setError(
        "Some replies, reactions or proof couldn’t load. Refresh to retry.",
      );
    const rawComments = ((commentsRes.data || []) as CommentRow[]).filter(
      (c) => !blockedIds.has(c.user_id),
    );
    const allProfileIds = [
      ...new Set([
        user.id,
        ...rawPosts.map((p) => p.user_id),
        ...rawComments.map((c) => c.user_id),
      ]),
    ];

    let profilesRes =
      allProfileIds.length > 0
        ? await supabase
            .from("profiles")
            .select(
              "id, display_name, username, avatar_url, focusing_until, focusing_label",
            )
            .in("id", allProfileIds)
        : { data: [] };

    if ("error" in profilesRes && profilesRes.error)
      profilesRes = (await supabase
        .from("profiles")
        .select("id, display_name, username, avatar_url")
        .in("id", allProfileIds)) as typeof profilesRes;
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
      }),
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
      })),
    );
    setReactions(
      ((reactionsRes.data || []) as Reaction[]).filter(
        (r) => !blockedIds.has(r.user_id),
      ),
    );
    setComments(
      rawComments.map((c) => ({
        ...c,
        profile: profileMap[c.user_id],
      })),
    );
    setLoading(false);
  }, [supabase]);

  useEffect(() => {
    loadFeed();
  }, [loadFeed]);

  async function toggleHighfive(postId: string) {
    if (!userId) return;
    const hasReacted = reactions.some(
      (r) => r.post_id === postId && r.user_id === userId,
    );

    setError("");
    if (hasReacted) {
      const { error } = await supabase
        .from("post_highfives")
        .delete()
        .eq("post_id", postId)
        .eq("user_id", userId);
      if (error) setError("Could not update your Highfive. Try again.");
      if (!error) {
        setReactions((prev) =>
          prev.filter((r) => !(r.post_id === postId && r.user_id === userId)),
        );
      }
    } else {
      const { error } = await supabase
        .from("post_highfives")
        .insert({ post_id: postId, user_id: userId });
      if (error) setError("Could not update your Highfive. Try again.");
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
      setError(
        "Your comment couldn’t be sent. Please check your connection and try again.",
      );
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
    if (error) setError("Could not delete post.");
    if (!error) {
      setPosts((prev) => prev.filter((p) => p.id !== postId));
      setReactions((prev) => prev.filter((r) => r.post_id !== postId));
      setComments((prev) => prev.filter((c) => c.post_id !== postId));
    }
  }

  async function reportPost(postId: string, reportedUserId: string) {
    if (!userId) return;
    const reason = window.prompt(
      "Why are you reporting this post? (e.g., inappropriate, spam, harassment)",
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
      "Block this user? Their posts will be hidden from your feed.",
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

    pick("");
    setComments((old) => old.filter((c) => c.user_id !== targetUserId));
    setReactions((old) => old.filter((r) => r.user_id !== targetUserId));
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

  async function publish(e: FormEvent) {
    e.preventDefault();
    if (!userId || !draft.trim() || posting) return;
    send(true);
    fail("");
    try {
      const { error, data } = await supabase
        .from("feed_posts")
        .insert({ user_id: userId, content: draft.trim(), goal_id: null })
        .select("id,user_id,content,created_at,goal_id")
        .single();
      if (error || !data) {
        fail(
          "This account couldn’t publish an update. Check your connection and posting permissions.",
        );
        return;
      }
      setPosts((list) => [
        { ...data, profile: currentUserProfile || undefined, proofs: [] },
        ...list,
      ]);
      filterBy("Following");
      pick("");
      write("");
      composer.current?.close();
    } catch {
      fail("Unable to post. Please retry.");
    } finally {
      send(false);
    }
  }
  const display = (p?: Profile) => p?.display_name || p?.username || "Member";
  function avatar(p?: Profile) {
    const initial = display(p)
      .split(/\s+/)
      .slice(0, 2)
      .map((x) => x[0])
      .join("")
      .toUpperCase();
    return (
      <span className="f-face" data-tone={initial.charCodeAt(0) % 4}>
        {p?.avatar_url ? <img alt="" src={p.avatar_url} /> : initial}
      </span>
    );
  }
  const people = [
    ...new Map(
      posts
        .filter((p) => p.user_id !== userId && p.profile)
        .map((p) => [p.user_id, p.profile!]),
    ).values(),
  ];
  const isWin = (p: FeedPost) =>
    !!p.goal_id || p.content.startsWith("I reached my goal: ");
  const visible = posts.filter(
    (p) =>
      (!person || p.user_id === person) &&
      (filter === "Following" ||
        (filter === "Wins" ? isWin(p) : p.user_id === userId)),
  );
  return (
    <main className="social">
      <header className="brand-row">
        <HighfiveLogo />
        <div>
          <Link href="/friends" aria-label="Friends">
            <Users />
          </Link>
          <Link href="/activity" aria-label="Activity">
            <Bell />
          </Link>
        </div>
      </header>
      <div className="f-line">
        <h1>Feed</h1>
        <button aria-label="Refresh feed" disabled={loading} onClick={loadFeed}>
          <RotateCw size={18} />
        </button>
      </div>
      {error && (
        <p role="alert" className="f-error">
          {error} {!userId && <Link href="/login">Sign in</Link>}
        </p>
      )}
      {loading ? (
        <div className="f-loading" role="status">
          Loading your feed…
        </div>
      ) : (
        userId && (
          <>
            <button
              className="f-compose"
              onClick={() => {
                fail("");
                composer.current?.showModal();
              }}
            >
              {avatar(currentUserProfile || undefined)}
              <span>
                {draft ? "Continue writing…" : "Share a little progress…"}
              </span>
              <PencilLine size={18} />
            </button>
            <dialog ref={composer} aria-label="New post" className="f-dialog">
              <form onSubmit={publish}>
                <div className="f-line">
                  <h2>New post</h2>
                  <button
                    type="button"
                    aria-label="Close"
                    onClick={() => composer.current?.close()}
                  >
                    <X />
                  </button>
                </div>
                <textarea
                  autoFocus
                  aria-label="Post text"
                  placeholder="What did you work on today?"
                  value={draft}
                  maxLength={500}
                  onChange={(e) => write(e.target.value)}
                />
                <small>
                  Shared on your feed and profile. Only post what you’re
                  comfortable sharing publicly.
                </small>
                {failure && <p role="alert">{failure}</p>}
                <div className="f-line">
                  <small>{draft.length} / 500</small>
                  <button
                    className="f-primary"
                    disabled={posting || !draft.trim()}
                  >
                    {posting ? "Posting…" : "Post"}
                  </button>
                </div>
              </form>
            </dialog>
            <div className="f-people">
              <Link href="/friends">
                <span className="f-face">
                  <UserPlus size={20} />
                </span>
                Find friends
              </Link>
              {people.map((p) => (
                <button
                  key={p.id}
                  aria-pressed={person === p.id}
                  onClick={() => {
                    pick(person === p.id ? "" : p.id);
                    filterBy("Following");
                  }}
                >
                  {avatar(p)}
                  <span>{display(p).split(" ")[0]}</span>
                </button>
              ))}
            </div>
            <div className="f-tabs">
              {["Following", "Wins", "My posts"].map((t) => (
                <button
                  key={t}
                  aria-pressed={filter === t}
                  onClick={() => {
                    filterBy(t);
                    pick("");
                  }}
                >
                  {t}
                </button>
              ))}
            </div>
            {person && (
              <button className="f-person" onClick={() => pick("")}>
                Posts by {display(people.find((p) => p.id === person))}
                <X size={16} />
              </button>
            )}
            {!visible.length && (
              <div className="f-empty">
                <Award />
                <h2>
                  {filter === "Wins"
                    ? "No recent wins"
                    : filter === "My posts"
                      ? "No recent posts"
                      : "Who's in your circle?"}
                </h2>
                <p>
                  {filter === "Wins"
                    ? "Competition wins appear here when shared."
                    : filter === "My posts"
                      ? "Share your first update above."
                      : "Follow friends to see their updates and cheer them on."}
                </p>
                <Link href={filter === "Wins" ? "/challenges" : "/friends"}>
                  {filter === "Wins" ? "Explore competitions" : "Find friends"}
                </Link>
              </div>
            )}
            {visible.map((post) => {
              const replies = comments.filter((c) => c.post_id === post.id),
                claps = reactions.filter((r) => r.post_id === post.id),
                reacted = claps.some((r) => r.user_id === userId),
                mine = post.user_id === userId;
              const focus = getFocusMinutesLeft(post.profile?.focusing_until);
              return (
                <article key={post.id}>
                  <div className="f-line">
                    <Link
                      className="f-author"
                      href={mine ? "/profile" : "/profile/" + post.user_id}
                    >
                      {avatar(post.profile)}
                      <div>
                        <strong>{display(post.profile)}</strong>
                        <small>
                          {post.profile?.username
                            ? "@" + post.profile.username + " · "
                            : ""}
                          {timeAgo(post.created_at)}
                          {focus ? " · Focusing · " + focus + "m left" : ""}
                        </small>
                      </div>
                    </Link>
                    <details className="f-menu">
                      <summary aria-label="Post options">
                        <MoreHorizontal />
                      </summary>
                      <div>
                        {mine ? (
                          <button
                            onClick={() => {
                              if (confirm("Delete this post?"))
                                void deletePost(post.id);
                            }}
                          >
                            Delete post
                          </button>
                        ) : (
                          <>
                            <button
                              onClick={() => reportPost(post.id, post.user_id)}
                            >
                              Report
                            </button>
                            <button onClick={() => blockUser(post.user_id)}>
                              Block
                            </button>
                          </>
                        )}
                      </div>
                    </details>
                  </div>
                  {isWin(post) ? (
                    <div className="f-win">
                      <small>
                        <Award size={16} />{" "}
                        {post.goal_id ? "Competition win" : "Personal win"}
                      </small>
                      <h2>
                        {post.content
                          .split("\n")[0]
                          .replace(
                            /^(Completed competition goal|I reached my goal):\s*/i,
                            "",
                          )}
                      </h2>
                      {post.content.includes("\n") && (
                        <p className="whitespace-pre-wrap text-sm mt-2">
                          {post.content.split("\n").slice(1).join("\n")}
                        </p>
                      )}
                    </div>
                  ) : (
                    <p className="f-text">{post.content}</p>
                  )}
                  {post.proofs.length > 0 && (
                    <div className="mb-4 space-y-2">
                      {post.proofs.map((proof) => {
                        const isHeic = /\.(heic|heif)$/i.test(
                          proof.storage_path,
                        );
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
                              {isHeic
                                ? "Open original HEIC proof →"
                                : "Open full proof →"}
                            </a>
                          </div>
                        );
                      })}
                    </div>
                  )}

                  <div className="f-reactions">
                    <button
                      disabled={!!busy}
                      aria-pressed={reacted}
                      onClick={async () => {
                        lock(post.id);
                        try {
                          await toggleHighfive(post.id);
                        } finally {
                          lock("");
                        }
                      }}
                    >
                      <Hand size={19} />
                      {reacted ? "Highfived" : "Highfive"} {claps.length || ""}
                    </button>
                    <button
                      aria-expanded={thread === post.id}
                      onClick={() => open(thread === post.id ? "" : post.id)}
                    >
                      <MessageCircle size={18} />
                      Comment {replies.length || ""}
                    </button>
                  </div>
                  {thread !== post.id && replies.length > 0 && (
                    <button className="f-last" onClick={() => open(post.id)}>
                      <strong>{display(replies.at(-1)?.profile)}</strong>{" "}
                      {replies.at(-1)?.content}
                    </button>
                  )}
                  {thread === post.id && (
                    <section className="f-comments">
                      {replies.map((c) => (
                        <div key={c.id}>
                          {avatar(c.profile)}
                          <p>
                            <strong>{display(c.profile)}</strong> {c.content}
                            <small>{timeAgo(c.created_at)}</small>
                          </p>
                          {c.user_id === userId && (
                            <button
                              aria-label="Delete comment"
                              onClick={() => handleDeleteComment(c.id)}
                            >
                              <Trash2 size={16} />
                            </button>
                          )}
                        </div>
                      ))}
                      <form onSubmit={(e) => handleAddComment(e, post.id)}>
                        <input
                          aria-label="Comment"
                          placeholder="Send encouragement…"
                          maxLength={500}
                          value={commentDrafts[post.id] || ""}
                          onChange={(e) =>
                            setCommentDrafts((old) => ({
                              ...old,
                              [post.id]: e.target.value,
                            }))
                          }
                        />
                        <button
                          disabled={
                            !!submittingCommentPostId ||
                            !commentDrafts[post.id]?.trim()
                          }
                          aria-label="Send comment"
                        >
                          <Send size={17} />
                        </button>
                      </form>
                    </section>
                  )}
                </article>
              );
            })}
          </>
        )
      )}
    </main>
  );
}
