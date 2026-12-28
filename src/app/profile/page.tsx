"use client";

import { useEffect, useMemo, useState } from "react";
import { createClient } from "../../lib/supabase";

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

  const [profile, setProfile] = useState<Profile | null>(null);
  const [name, setName] = useState("");
  const [username, setUsername] = useState("");
  const [bio, setBio] = useState("");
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
        proofsResult,
        goalsResult,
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
          .from("goal_proofs")
          .select("id, goal_id, storage_path, media_type")
          .eq("user_id", user.id),

        supabase
          .from("goals")
          .select("id, title")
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
        const goalTitleMap: Record<string, string> = {};
        for (const g of goalsResult.data || []) {
          goalTitleMap[g.id] = g.title;
        }

        const loadedProofs = await Promise.all(
          proofsResult.data.map(async (p) => {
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

    const { data, error: saveError } = await supabase
      .from("profiles")
      .update({
        display_name: safeName,
        username: safeUsername,
        bio: safeBio || null,
      })
      .eq("id", profile.id)
      .select("id, username, display_name, bio, avatar_url")
      .single();

    if (saveError) {
      setError(saveError.message);
      setSaving(false);
      return;
    }

    const updatedProfile = data as Profile;

    setProfile(updatedProfile);
    setName(updatedProfile.display_name ?? "");
    setUsername(updatedProfile.username ?? "");
    setBio(updatedProfile.bio ?? "");
    setEditing(false);
    setMessage("Your profile has been saved!");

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

  async function handleLogout() {
    await supabase.auth.signOut();
    window.location.href = "/login";
  }

  async function handleDeleteAccount() {
    if (!profile) return;

    const confirmed = window.confirm(
      "Permanently delete your Highfive account, goals, posts, and uploaded proof? This cannot be undone."
    );
    if (!confirmed) return;

    setError("");

    const { data: userProofs } = await supabase
      .from("goal_proofs")
      .select("storage_path")
      .eq("user_id", profile.id);

    if (userProofs && userProofs.length > 0) {
      const paths = userProofs.map((p) => p.storage_path);
      await supabase.storage.from("goal-proofs").remove(paths);
    }

    const { error: deleteError } = await supabase.rpc("delete_my_account");

    if (deleteError) {
      setError(deleteError.message);
      return;
    }

    await supabase.auth.signOut();
    window.location.href = "/login";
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

  function openEditor() {
    if (!profile) return;

    setName(profile.display_name ?? "");
    setUsername(profile.username ?? "");
    setBio(profile.bio ?? "");
    setError("");
    setMessage("");
    setEditing(true);
  }

  if (loading) {
    return (
      <main style={pageStyle}>
        <div style={containerStyle}>
          <p style={{ color: "#777" }}>Loading your Highfive profile...</p>
        </div>
      </main>
    );
  }

  if (!loggedIn) {
    return (
      <main style={pageStyle}>
        <div style={containerStyle}>
          <h1 style={brandStyle}>highfive ✋</h1>
          <h2>Welcome to your profile</h2>
          <p>Please sign in to view your profile.</p>
          <a href="/login" style={buttonStyle}>
            Sign In
          </a>
        </div>
      </main>
    );
  }

  if (!profile) {
    return (
      <main style={pageStyle}>
        <div style={containerStyle}>
          <h1 style={brandStyle}>highfive ✋</h1>
          <p>{error || "Your profile could not be loaded."}</p>
          <a href="/" style={buttonStyle}>
            Back to Home
          </a>
        </div>
      </main>
    );
  }

  return (
    <main style={pageStyle}>
      <div style={containerStyle}>
        {/* TOP NAVIGATION */}
        <div style={topBarStyle}>
          <a href="/" style={brandStyle}>
            highfive <span>✋</span>
          </a>

          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: "10px",
              flexWrap: "wrap",
            }}
          >
            <a href="/" style={homeLinkStyle}>
              ← Dashboard
            </a>
            <button onClick={handleLogout} style={logoutButtonStyle}>
              Log out
            </button>
            <button
              onClick={handleDeleteAccount}
              style={deleteAccountButtonStyle}
            >
              Delete account
            </button>
          </div>
        </div>

        {/* PROFILE HEADER */}
        <section style={profileHeaderStyle}>
          <div style={avatarStyle}>
            {profile.avatar_url ? (
              <img
                src={profile.avatar_url}
                alt="Profile picture"
                style={avatarImageStyle}
              />
            ) : (
              (profile.display_name ?? "?").charAt(0).toUpperCase()
            )}
          </div>

          <div style={profileInfoStyle}>
            <div style={nameRowStyle}>
              <h1 style={nameStyle}>
                {profile.display_name || "Your Name"}
              </h1>

              <span style={memberBadgeStyle}>✨ Highfive member</span>
            </div>

            <p style={usernameStyle}>@{profile.username || "username"}</p>

            <p style={bioStyle}>
              {profile.bio || "A little bit about me goes here..."}
            </p>

            <button onClick={openEditor} style={editButtonStyle}>
              ✎ Edit Profile
            </button>
          </div>
        </section>

        {message && <p style={successStyle}>{message}</p>}
        {error && <p style={errorStyle}>{error}</p>}

        {/* PROFILE STATISTICS */}
        <section style={statsStyle}>
          <div style={statBoxStyle}>
            <strong style={statNumberStyle}>{proofs.length}</strong>
            <span style={statLabelStyle}>Wins</span>
          </div>

          <div style={statDividerStyle} />

          <div style={statBoxStyle}>
            <strong style={statNumberStyle}>{followersCount}</strong>
            <span style={statLabelStyle}>Followers</span>
          </div>

          <div style={statDividerStyle} />

          <div style={statBoxStyle}>
            <strong style={statNumberStyle}>{followingCount}</strong>
            <span style={statLabelStyle}>Following</span>
          </div>
        </section>

        {/* PROFILE TABS */}
        <div style={tabsStyle}>
          {(["Posts", "Wins", "About"] as const).map((item) => (
            <button
              key={item}
              onClick={() => setTab(item)}
              style={{
                ...tabButtonStyle,
                color: tab === item ? "#7468C9" : "#92918F",
                borderBottom:
                  tab === item
                    ? "3px solid #A69AE9"
                    : "3px solid transparent",
              }}
            >
              {item === "Wins" ? `Wins (${proofs.length})` : item}
            </button>
          ))}
        </div>

        {/* TAB CONTENT */}
        {tab === "Posts" ? (
          posts.length === 0 ? (
            <div style={emptyStyle}>
              <div style={emptyIconStyle}>✋</div>
              <h2 style={emptyTitleStyle}>
                Your Highfive moments belong here
              </h2>
              <p style={emptyTextStyle}>
                Your shared goals, achievements, and posts will show up here.
              </p>
              <a href="/feed" style={buttonStyle}>
                Go to feed
              </a>
            </div>
          ) : (
            <div style={postsListStyle}>
              {posts.map((post) => {
                const count = reactions.filter(
                  (r) => r.post_id === post.id
                ).length;

                return (
                  <article key={post.id} style={postCardStyle}>
                    <div style={postHeaderStyle}>
                      <span style={postTimeStyle}>
                        {timeAgo(post.created_at)}
                      </span>
                      <button
                        onClick={() => deletePost(post.id)}
                        style={deletePostButtonStyle}
                      >
                        Delete
                      </button>
                    </div>

                    <p style={postContentStyle}>{post.content}</p>

                    <div style={postFooterStyle}>
                      <span style={highfiveBadgeStyle}>
                        ✳ {count} {count === 1 ? "Highfive" : "Highfives"}
                      </span>
                    </div>
                  </article>
                );
              })}
            </div>
          )
        ) : tab === "Wins" ? (
          proofs.length === 0 ? (
            <div style={emptyStyle}>
              <div style={emptyIconStyle}>🏆</div>
              <h2 style={emptyTitleStyle}>No proofs uploaded yet</h2>
              <p style={emptyTextStyle}>
                Complete a competition goal with a photo or video to showcase
                your wins here.
              </p>
              <a href="/" style={buttonStyle}>
                Go to dashboard
              </a>
            </div>
          ) : (
            <div style={winsGridStyle}>
              {proofs.map((proof) => {
                const isHeic = proof.storage_path
                  .toLowerCase()
                  .endsWith(".heic");

                return (
                  <article key={proof.id} style={winCardStyle}>
                    <div style={winMediaWrapStyle}>
                      {!proof.signedUrl ? (
                        <p style={winFallbackStyle}>Preview unavailable</p>
                      ) : proof.media_type === "image" && isHeic ? (
                        <a
                          href={proof.signedUrl}
                          target="_blank"
                          rel="noreferrer"
                          style={heicLinkStyle}
                        >
                          📸 Open HEIC proof →
                        </a>
                      ) : proof.media_type === "image" ? (
                        <a
                          href={proof.signedUrl}
                          target="_blank"
                          rel="noreferrer"
                          style={{ display: "block", width: "100%", height: "100%" }}
                        >
                          <img
                            src={proof.signedUrl}
                            alt={proof.goal_title}
                            style={winImageStyle}
                          />
                        </a>
                      ) : (
                        <video
                          src={proof.signedUrl}
                          controls
                          style={winImageStyle}
                        />
                      )}
                    </div>

                    <div style={winFooterStyle}>
                      <p style={winTitleStyle}>{proof.goal_title}</p>
                      {proof.signedUrl && (
                        <a
                          href={proof.signedUrl}
                          target="_blank"
                          rel="noreferrer"
                          style={openProofLinkStyle}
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
          <div style={aboutCardStyle}>
            <div style={aboutLabelStyle}>ABOUT ME</div>

            <h2 style={aboutTitleStyle}>
              {profile.display_name || "Your Name"}
            </h2>

            <p style={aboutTextStyle}>
              {profile.bio || "This person hasn't added a bio yet."}
            </p>

            <div style={aboutUsernameStyle}>
              Username: @{profile.username || "username"}
            </div>
          </div>
        )}

        <footer style={footerStyle}>
          <a href="/privacy" style={privacyLinkStyle}>
            Privacy Policy
          </a>
        </footer>

        {/* EDIT PROFILE MODAL */}
        {editing && (
          <div style={modalStyle}>
            <div style={modalContentStyle}>
              <div style={modalHeaderStyle}>
                <div>
                  <p style={modalEyebrowStyle}>YOUR ACCOUNT</p>
                  <h2 style={modalTitleStyle}>Edit Profile</h2>
                </div>

                <button
                  onClick={() => {
                    setEditing(false);
                    setError("");
                  }}
                  style={closeButtonStyle}
                  aria-label="Close editor"
                >
                  ×
                </button>
              </div>

              <label style={labelStyle}>Display Name</label>
              <input
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Your name"
                style={inputStyle}
              />

              <label style={labelStyle}>Username</label>
              <input
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="yourusername"
                style={inputStyle}
              />

              <label style={labelStyle}>Bio</label>
              <textarea
                value={bio}
                onChange={(e) => setBio(e.target.value)}
                placeholder="Tell everyone a little about yourself..."
                style={textareaStyle}
              />

              {error && <p style={errorStyle}>{error}</p>}

              <button
                onClick={saveProfile}
                disabled={saving}
                style={{
                  ...saveButtonStyle,
                  opacity: saving ? 0.6 : 1,
                }}
              >
                {saving ? "Saving..." : "Save Changes"}
              </button>

              <button
                onClick={() => {
                  setEditing(false);
                  setError("");
                }}
                style={cancelButtonStyle}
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

/* HIGHFIVE DESIGN */

const pageStyle = {
  minHeight: "100vh",
  background: "#F8F6EF",
  color: "#373B35",
  padding: "30px 18px 80px",
  fontFamily: "Arial, sans-serif",
};

const containerStyle = {
  maxWidth: "900px",
  margin: "0 auto",
  background: "#FFFEFA",
  borderRadius: "26px",
  padding: "32px",
  boxShadow: "0 8px 35px rgba(70, 75, 60, 0.06)",
};

const topBarStyle = {
  display: "flex",
  justifyContent: "space-between",
  alignItems: "center",
  flexWrap: "wrap" as const,
  gap: "15px",
  paddingBottom: "22px",
  borderBottom: "1px solid #F0EEE6",
};

const brandStyle = {
  color: "#8276C9",
  fontSize: "25px",
  fontWeight: "bold",
  textDecoration: "none",
  letterSpacing: "-1px",
};

const homeLinkStyle = {
  color: "#777C70",
  textDecoration: "none",
  fontSize: "14px",
  fontWeight: "bold",
};

const logoutButtonStyle = {
  border: "none",
  background: "#F5F4EC",
  color: "#777C70",
  padding: "8px 14px",
  borderRadius: "10px",
  fontSize: "13px",
  fontWeight: "bold",
  cursor: "pointer",
};

const deleteAccountButtonStyle = {
  border: "none",
  background: "#FCEEEE",
  color: "#B94C4C",
  padding: "8px 14px",
  borderRadius: "10px",
  fontSize: "13px",
  fontWeight: "bold",
  cursor: "pointer",
};

const buttonStyle = {
  display: "inline-block",
  marginTop: "12px",
  background: "#EAE6F8",
  color: "#7165B5",
  textDecoration: "none",
  padding: "11px 19px",
  borderRadius: "12px",
  fontWeight: "bold",
  fontSize: "13px",
};

const profileHeaderStyle = {
  display: "flex",
  alignItems: "center",
  gap: "28px",
  flexWrap: "wrap" as const,
  padding: "38px 5px",
};

const avatarStyle = {
  width: "125px",
  height: "125px",
  minWidth: "125px",
  borderRadius: "50%",
  background: "linear-gradient(135deg, #B8D5C0, #C9BDF0)",
  display: "grid",
  placeItems: "center",
  overflow: "hidden",
  color: "#FFFFFF",
  fontSize: "48px",
  fontWeight: "bold",
  border: "5px solid #F3F0E7",
};

const avatarImageStyle = {
  width: "100%",
  height: "100%",
  objectFit: "cover" as const,
};

const profileInfoStyle = {
  flex: 1,
  minWidth: "220px",
};

const nameRowStyle = {
  display: "flex",
  alignItems: "center",
  flexWrap: "wrap" as const,
  gap: "12px",
};

const nameStyle = {
  fontSize: "28px",
  margin: "0",
  color: "#373B35",
  letterSpacing: "-0.8px",
};

const memberBadgeStyle = {
  background: "#F2EFFB",
  color: "#8174C4",
  borderRadius: "20px",
  padding: "6px 11px",
  fontSize: "11px",
  fontWeight: "bold",
};

const usernameStyle = {
  color: "#92918B",
  margin: "7px 0",
  fontSize: "14px",
};

const bioStyle = {
  color: "#65695F",
  lineHeight: 1.6,
  fontSize: "14px",
  margin: "12px 0 17px",
};

const editButtonStyle = {
  background: "#EAE6F8",
  color: "#7165B5",
  border: "none",
  padding: "11px 19px",
  borderRadius: "12px",
  cursor: "pointer",
  fontWeight: "bold",
  fontSize: "13px",
};

const statsStyle = {
  display: "flex",
  alignItems: "center",
  justifyContent: "space-around",
  background: "#F5F4EC",
  borderRadius: "18px",
  padding: "20px 10px",
  marginBottom: "30px",
};

const statBoxStyle = {
  display: "flex",
  flexDirection: "column" as const,
  alignItems: "center",
  gap: "5px",
  flex: 1,
};

const statNumberStyle = {
  fontSize: "23px",
  color: "#7468B9",
};

const statLabelStyle = {
  fontSize: "12px",
  color: "#85877D",
};

const statDividerStyle = {
  width: "1px",
  height: "35px",
  background: "#E3E1D8",
};

const tabsStyle = {
  display: "flex",
  gap: "28px",
  borderBottom: "1px solid #EEECE5",
};

const tabButtonStyle = {
  padding: "13px 8px",
  border: "none",
  background: "transparent",
  cursor: "pointer",
  fontSize: "14px",
  fontWeight: "bold",
};

const postsListStyle = {
  marginTop: "22px",
  display: "flex",
  flexDirection: "column" as const,
  gap: "14px",
};

const postCardStyle = {
  background: "#F5F4EC",
  borderRadius: "18px",
  padding: "20px",
};

const postHeaderStyle = {
  display: "flex",
  justifyContent: "space-between",
  alignItems: "center",
};

const postTimeStyle = {
  fontSize: "12px",
  color: "#92918B",
};

const deletePostButtonStyle = {
  border: "none",
  background: "transparent",
  color: "#92918B",
  fontSize: "12px",
  cursor: "pointer",
};

const postContentStyle = {
  margin: "14px 0",
  fontSize: "14px",
  lineHeight: 1.6,
  color: "#373B35",
  whiteSpace: "pre-wrap" as const,
  wordBreak: "break-word" as const,
};

const postFooterStyle = {
  paddingTop: "10px",
  borderTop: "1px solid #E8E5DC",
};

const highfiveBadgeStyle = {
  fontSize: "12px",
  fontWeight: "bold",
  color: "#64836A",
};

const winsGridStyle = {
  marginTop: "22px",
  display: "grid",
  gridTemplateColumns: "repeat(auto-fill, minmax(220px, 1fr))",
  gap: "16px",
};

const winCardStyle = {
  background: "#F5F4EC",
  borderRadius: "18px",
  overflow: "hidden",
  display: "flex",
  flexDirection: "column" as const,
};

const winMediaWrapStyle = {
  width: "100%",
  height: "190px",
  background: "#EAE7DE",
  display: "grid",
  placeItems: "center",
  overflow: "hidden",
};

const winImageStyle = {
  width: "100%",
  height: "100%",
  objectFit: "cover" as const,
};

const winFallbackStyle = {
  fontSize: "12px",
  color: "#85877D",
};

const heicLinkStyle = {
  fontSize: "12px",
  fontWeight: "bold",
  color: "#7468B9",
  textDecoration: "none",
  background: "#FFFEFA",
  padding: "8px 12px",
  borderRadius: "10px",
};

const winFooterStyle = {
  padding: "12px 14px",
};

const winTitleStyle = {
  margin: "0 0 4px",
  fontSize: "13px",
  fontWeight: "bold",
  color: "#373B35",
};

const openProofLinkStyle = {
  fontSize: "11px",
  fontWeight: "bold",
  color: "#7468B9",
  textDecoration: "none",
};

const emptyStyle = {
  padding: "65px 20px",
  textAlign: "center" as const,
};

const emptyIconStyle = {
  width: "75px",
  height: "75px",
  borderRadius: "25px",
  background: "#F0EDF9",
  color: "#8D80CD",
  display: "grid",
  placeItems: "center",
  fontSize: "35px",
  margin: "0 auto 20px",
};

const emptyTitleStyle = {
  color: "#484C43",
  fontSize: "19px",
};

const emptyTextStyle = {
  color: "#92918B",
  fontSize: "14px",
  lineHeight: 1.6,
};

const aboutCardStyle = {
  marginTop: "25px",
  padding: "25px",
  background: "#F5F4EC",
  borderRadius: "18px",
};

const aboutLabelStyle = {
  color: "#9185CB",
  fontSize: "11px",
  fontWeight: "bold",
  letterSpacing: "1.5px",
};

const aboutTitleStyle = {
  color: "#484C43",
  fontSize: "22px",
};

const aboutTextStyle = {
  color: "#777A70",
  lineHeight: 1.7,
};

const aboutUsernameStyle = {
  marginTop: "20px",
  paddingTop: "15px",
  borderTop: "1px solid #E5E2D9",
  color: "#8A83B9",
  fontSize: "13px",
};

const footerStyle = {
  marginTop: "32px",
  textAlign: "center" as const,
};

const privacyLinkStyle = {
  fontSize: "12px",
  color: "#92918B",
  textDecoration: "underline",
};

const successStyle = {
  color: "#43835E",
  background: "#EAF4EB",
  padding: "12px",
  borderRadius: "10px",
  fontSize: "13px",
};

const errorStyle = {
  color: "#B94C4C",
  background: "#FCEEEE",
  padding: "12px",
  borderRadius: "10px",
  fontSize: "13px",
};

const modalStyle = {
  position: "fixed" as const,
  inset: 0,
  background: "rgba(42, 45, 39, 0.45)",
  display: "grid",
  placeItems: "center",
  padding: "18px",
  zIndex: 100,
};

const modalContentStyle = {
  background: "#FFFEFA",
  padding: "30px",
  borderRadius: "23px",
  width: "100%",
  maxWidth: "430px",
  boxSizing: "border-box" as const,
  boxShadow: "0 15px 60px rgba(0,0,0,0.12)",
};

const modalHeaderStyle = {
  display: "flex",
  justifyContent: "space-between",
  alignItems: "center",
  marginBottom: "25px",
};

const modalEyebrowStyle = {
  fontSize: "10px",
  letterSpacing: "2px",
  color: "#9588CA",
  fontWeight: "bold",
};

const modalTitleStyle = {
  margin: "5px 0 0",
  fontSize: "24px",
  color: "#393D35",
};

const closeButtonStyle = {
  border: "none",
  background: "#F2F0E9",
  color: "#777",
  borderRadius: "50%",
  width: "35px",
  height: "35px",
  fontSize: "23px",
  cursor: "pointer",
};

const labelStyle = {
  display: "block",
  fontSize: "13px",
  fontWeight: "bold",
  color: "#64695E",
  marginBottom: "7px",
};

const inputStyle = {
  display: "block",
  width: "100%",
  boxSizing: "border-box" as const,
  padding: "13px",
  marginBottom: "20px",
  border: "1px solid #E8E5DC",
  background: "#FAF9F4",
  borderRadius: "11px",
  fontSize: "14px",
  color: "#373B35",
  outlineColor: "#A69AE9",
};

const textareaStyle = {
  ...inputStyle,
  height: "95px",
  resize: "vertical" as const,
  fontFamily: "Arial, sans-serif",
};

const saveButtonStyle = {
  width: "100%",
  background: "#9184CF",
  color: "white",
  border: "none",
  padding: "14px",
  borderRadius: "12px",
  fontWeight: "bold",
  fontSize: "14px",
  cursor: "pointer",
};

const cancelButtonStyle = {
  width: "100%",
  background: "#F0EFE9",
  color: "#77796F",
  border: "none",
  padding: "13px",
  borderRadius: "12px",
  fontWeight: "bold",
  marginTop: "10px",
  cursor: "pointer",
};
