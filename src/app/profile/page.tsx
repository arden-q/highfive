"use client";

import { useEffect, useMemo, useState } from "react";
import { Sparkles, Pencil } from "lucide-react";
import { createClient } from "../../lib/supabase";
import { compressImageFile } from "@/lib/compressImage";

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

export default function ProfilePage() {
  const supabase = useMemo(() => createClient(), []);

  const [profile, setProfile] = useState<Profile | null>(null);
  const [name, setName] = useState("");
  const [username, setUsername] = useState("");
  const [bio, setBio] = useState("");
  const [editing, setEditing] = useState(false);
  const [tab, setTab] = useState("Posts");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [loggedIn, setLoggedIn] = useState(false);
  const [followersCount, setFollowersCount] = useState(0);
  const [followingCount, setFollowingCount] = useState(0);
  const [posts, setPosts] = useState<Post[]>([]);
  const [reactions, setReactions] = useState<Reaction[]>([]);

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

      const [profileResult, followersResult, followingResult, postsResult] =
        await Promise.all([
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

  async function uploadAvatar(file: File) {
    if (!profile) return;
    if (!file.type.startsWith("image/")) {
      setError("Please select an image file.");
      return;
    }

    setUploadingAvatar(true);
    setError("");
    setMessage("");

    const compressed = await compressImageFile(file, 512, 0.85);
    const ext = compressed.name.split(".").pop() || "jpg";
    const filePath = `${profile.id}/avatar-${Date.now()}.${ext}`;

    const { error: uploadError } = await supabase.storage
      .from("avatars")
      .upload(filePath, compressed, { upsert: true });

    if (uploadError) {
      setError(uploadError.message);
      setUploadingAvatar(false);
      return;
    }

    const { data: urlData } = supabase.storage
      .from("avatars")
      .getPublicUrl(filePath);

    const publicUrl = urlData.publicUrl;

    const { error: updateError } = await supabase
      .from("profiles")
      .update({ avatar_url: publicUrl })
      .eq("id", profile.id);

    if (updateError) {
      setError(updateError.message);
    } else {
      setProfile((prev) => (prev ? { ...prev, avatar_url: publicUrl } : prev));
      setMessage("Profile picture updated!");
    }

    setUploadingAvatar(false);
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
          <p style={{ color: "var(--hf-text-secondary)" }}>
            Loading your Highfive profile...
          </p>
        </div>
      </main>
    );
  }

  if (!loggedIn) {
    return (
      <main style={pageStyle}>
        <div style={containerStyle}>
          <h1 style={brandStyle}>
            highfive <Sparkles size={18} color="var(--hf-primary)" />
          </h1>
          <h2>Welcome to your profile</h2>
          <p style={{ color: "var(--hf-text-secondary)" }}>
            Please sign in to view your profile.
          </p>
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
          <h1 style={brandStyle}>
            highfive <Sparkles size={18} color="var(--hf-primary)" />
          </h1>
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
            highfive <Sparkles size={18} color="var(--hf-primary)" />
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
              (profile.display_name || profile.username || "?")
                .charAt(0)
                .toUpperCase()
            )}
          </div>

          <div style={profileInfoStyle}>
            <div style={nameRowStyle}>
              <h1 style={nameStyle}>
                {profile.display_name || "Your Name"}
              </h1>

              <span style={memberBadgeStyle}>
                <Sparkles size={12} />
                Highfive member
              </span>
            </div>

            <p style={usernameStyle}>@{profile.username || "username"}</p>

            <p style={bioStyle}>
              {profile.bio || "A little bit about me goes here..."}
            </p>

            <button onClick={openEditor} style={editButtonStyle}>
              <Pencil size={13} />
              Edit Profile
            </button>
          </div>
        </section>

        {message && <p style={successStyle}>{message}</p>}
        {error && <p style={errorStyle}>{error}</p>}

        {/* PROFILE STATISTICS */}
        <section style={statsStyle}>
          <div style={statBoxStyle}>
            <strong style={statNumberStyle}>{posts.length}</strong>
            <span style={statLabelStyle}>Posts</span>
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
          {["Posts", "About"].map((item) => (
            <button
              key={item}
              onClick={() => setTab(item)}
              style={{
                ...tabButtonStyle,
                color:
                  tab === item
                    ? "var(--hf-primary)"
                    : "var(--hf-text-secondary)",
                borderBottom:
                  tab === item
                    ? "3px solid var(--hf-primary)"
                    : "3px solid transparent",
              }}
            >
              {item}
            </button>
          ))}
        </div>

        {/* POSTS */}
        {tab === "Posts" ? (
          posts.length === 0 ? (
            <div style={emptyStyle}>
              <div style={emptyIconStyle}>
                <Sparkles size={32} />
              </div>
              <h2 style={emptyTitleStyle}>
                Your Highfive moments belong here
              </h2>
              <p style={emptyTextStyle}>
                Your shared goals, achievements, and posts will show up here.
              </p>
              <a href="/feed" style={buttonStyle}>
                Share your first update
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
                        <Sparkles size={13} />
                        {count} {count === 1 ? "Highfive" : "Highfives"}
                      </span>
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

              <div style={{ marginBottom: "20px" }}>
                <label style={labelStyle}>Profile Picture</label>
                <label
                  style={{
                    ...editButtonStyle,
                    display: "inline-flex",
                    opacity: uploadingAvatar ? 0.6 : 1,
                  }}
                >
                  {uploadingAvatar ? "Uploading..." : "Upload new photo"}
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    style={{ display: "none" }}
                    disabled={uploadingAvatar}
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (file) uploadAvatar(file);
                      e.target.value = "";
                    }}
                  />
                </label>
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

/* HIGHFIVE BLUE THEME DESIGN */

const fontSans = "var(--font-geist-sans), system-ui, sans-serif";

const pageStyle = {
  minHeight: "100vh",
  background: "var(--hf-bg)",
  color: "var(--hf-text)",
  padding: "30px 18px 96px",
  fontFamily: fontSans,
};

const containerStyle = {
  maxWidth: "900px",
  margin: "0 auto",
  background: "var(--hf-card)",
  border: "1px solid var(--hf-border)",
  borderRadius: "26px",
  padding: "32px",
  boxShadow: "0 8px 35px rgba(23, 74, 133, 0.06)",
};

const topBarStyle = {
  display: "flex",
  justifyContent: "space-between",
  alignItems: "center",
  flexWrap: "wrap" as const,
  gap: "15px",
  paddingBottom: "22px",
  borderBottom: "1px solid var(--hf-border)",
};

const brandStyle = {
  display: "inline-flex",
  alignItems: "center",
  gap: "6px",
  color: "var(--hf-primary)",
  fontSize: "25px",
  fontWeight: 700,
  textDecoration: "none",
  letterSpacing: "-0.03em",
  fontFamily: fontSans,
};

const homeLinkStyle = {
  color: "var(--hf-text-secondary)",
  textDecoration: "none",
  fontSize: "14px",
  fontWeight: 600,
};

const logoutButtonStyle = {
  border: "1px solid var(--hf-border)",
  background: "var(--hf-surface)",
  color: "var(--hf-deep)",
  padding: "8px 14px",
  borderRadius: "10px",
  fontSize: "13px",
  fontWeight: 600,
  cursor: "pointer",
};

const deleteAccountButtonStyle = {
  border: "none",
  background: "var(--hf-danger-bg)",
  color: "var(--hf-danger)",
  padding: "8px 14px",
  borderRadius: "10px",
  fontSize: "13px",
  fontWeight: 600,
  cursor: "pointer",
};

const buttonStyle = {
  display: "inline-block",
  marginTop: "12px",
  background: "var(--hf-surface)",
  color: "var(--hf-deep)",
  border: "1px solid var(--hf-border)",
  textDecoration: "none",
  padding: "11px 19px",
  borderRadius: "12px",
  fontWeight: 600,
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
  background: "linear-gradient(135deg, #398beb, #174a85)",
  display: "grid",
  placeItems: "center",
  overflow: "hidden",
  color: "#FFFFFF",
  fontSize: "48px",
  fontWeight: 700,
  border: "5px solid var(--hf-surface)",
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
  fontFamily: fontSans,
  fontSize: "28px",
  fontWeight: 700,
  margin: "0",
  color: "var(--hf-text)",
  letterSpacing: "-0.02em",
};

const memberBadgeStyle = {
  display: "inline-flex",
  alignItems: "center",
  gap: "5px",
  background: "var(--hf-surface)",
  color: "var(--hf-primary)",
  border: "1px solid var(--hf-border)",
  borderRadius: "20px",
  padding: "6px 11px",
  fontSize: "11px",
  fontWeight: 600,
};

const usernameStyle = {
  color: "var(--hf-text-secondary)",
  margin: "7px 0",
  fontSize: "14px",
};

const bioStyle = {
  color: "var(--hf-text)",
  lineHeight: 1.6,
  fontSize: "14px",
  margin: "12px 0 17px",
};

const editButtonStyle = {
  display: "inline-flex",
  alignItems: "center",
  gap: "6px",
  background: "var(--hf-surface)",
  color: "var(--hf-deep)",
  border: "1px solid var(--hf-border)",
  padding: "11px 19px",
  borderRadius: "12px",
  cursor: "pointer",
  fontWeight: 600,
  fontSize: "13px",
};

const statsStyle = {
  display: "flex",
  alignItems: "center",
  justifyContent: "space-around",
  background: "var(--hf-surface)",
  border: "1px solid var(--hf-border)",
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
  fontWeight: 700,
  color: "var(--hf-primary)",
};

const statLabelStyle = {
  fontSize: "12px",
  color: "var(--hf-text-secondary)",
};

const statDividerStyle = {
  width: "1px",
  height: "35px",
  background: "var(--hf-border)",
};

const tabsStyle = {
  display: "flex",
  gap: "32px",
  borderBottom: "1px solid var(--hf-border)",
};

const tabButtonStyle = {
  padding: "13px 8px",
  border: "none",
  background: "transparent",
  cursor: "pointer",
  fontSize: "14px",
  fontWeight: 600,
};

const postsListStyle = {
  marginTop: "22px",
  display: "flex",
  flexDirection: "column" as const,
  gap: "14px",
};

const postCardStyle = {
  background: "var(--hf-surface)",
  border: "1px solid var(--hf-border)",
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
  color: "var(--hf-text-secondary)",
};

const deletePostButtonStyle = {
  border: "none",
  background: "transparent",
  color: "var(--hf-text-secondary)",
  fontSize: "12px",
  cursor: "pointer",
};

const postContentStyle = {
  margin: "14px 0",
  fontSize: "14px",
  lineHeight: 1.6,
  color: "var(--hf-text)",
  whiteSpace: "pre-wrap" as const,
  wordBreak: "break-word" as const,
};

const postFooterStyle = {
  paddingTop: "10px",
  borderTop: "1px solid var(--hf-border)",
};

const highfiveBadgeStyle = {
  display: "inline-flex",
  alignItems: "center",
  gap: "5px",
  fontSize: "12px",
  fontWeight: 600,
  color: "var(--hf-primary)",
};

const emptyStyle = {
  padding: "65px 20px",
  textAlign: "center" as const,
};

const emptyIconStyle = {
  width: "75px",
  height: "75px",
  borderRadius: "25px",
  background: "var(--hf-surface)",
  color: "var(--hf-primary)",
  border: "1px solid var(--hf-border)",
  display: "grid",
  placeItems: "center",
  margin: "0 auto 20px",
};

const emptyTitleStyle = {
  color: "var(--hf-text)",
  fontSize: "19px",
  fontWeight: 700,
};

const emptyTextStyle = {
  color: "var(--hf-text-secondary)",
  fontSize: "14px",
  lineHeight: 1.6,
};

const aboutCardStyle = {
  marginTop: "25px",
  padding: "25px",
  background: "var(--hf-surface)",
  border: "1px solid var(--hf-border)",
  borderRadius: "18px",
};

const aboutLabelStyle = {
  color: "var(--hf-primary)",
  fontSize: "11px",
  fontWeight: 700,
  letterSpacing: "1.5px",
};

const aboutTitleStyle = {
  color: "var(--hf-text)",
  fontSize: "22px",
  fontWeight: 700,
};

const aboutTextStyle = {
  color: "var(--hf-text-secondary)",
  lineHeight: 1.7,
};

const aboutUsernameStyle = {
  marginTop: "20px",
  paddingTop: "15px",
  borderTop: "1px solid var(--hf-border)",
  color: "var(--hf-deep)",
  fontSize: "13px",
  fontWeight: 500,
};

const footerStyle = {
  marginTop: "32px",
  textAlign: "center" as const,
};

const privacyLinkStyle = {
  fontSize: "12px",
  color: "var(--hf-text-secondary)",
  textDecoration: "underline",
};

const successStyle = {
  color: "var(--hf-deep)",
  background: "var(--hf-surface)",
  border: "1px solid var(--hf-border)",
  padding: "12px",
  borderRadius: "10px",
  fontSize: "13px",
};

const errorStyle = {
  color: "var(--hf-danger)",
  background: "var(--hf-danger-bg)",
  padding: "12px",
  borderRadius: "10px",
  fontSize: "13px",
};

const modalStyle = {
  position: "fixed" as const,
  inset: 0,
  background: "rgba(11, 20, 36, 0.55)",
  display: "grid",
  placeItems: "center",
  padding: "18px",
  zIndex: 100,
};

const modalContentStyle = {
  background: "var(--hf-card)",
  border: "1px solid var(--hf-border)",
  padding: "30px",
  borderRadius: "23px",
  width: "100%",
  maxWidth: "430px",
  boxSizing: "border-box" as const,
  boxShadow: "0 15px 60px rgba(0,0,0,0.18)",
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
  color: "var(--hf-primary)",
  fontWeight: 700,
};

const modalTitleStyle = {
  margin: "5px 0 0",
  fontSize: "24px",
  fontWeight: 700,
  color: "var(--hf-text)",
};

const closeButtonStyle = {
  border: "1px solid var(--hf-border)",
  background: "var(--hf-surface)",
  color: "var(--hf-text-secondary)",
  borderRadius: "50%",
  width: "35px",
  height: "35px",
  fontSize: "23px",
  cursor: "pointer",
};

const labelStyle = {
  display: "block",
  fontSize: "13px",
  fontWeight: 600,
  color: "var(--hf-text)",
  marginBottom: "7px",
};

const inputStyle = {
  display: "block",
  width: "100%",
  boxSizing: "border-box" as const,
  padding: "13px",
  marginBottom: "20px",
  border: "1px solid var(--hf-border)",
  background: "var(--hf-bg)",
  borderRadius: "11px",
  fontSize: "14px",
  color: "var(--hf-text)",
  outlineColor: "var(--hf-primary)",
  fontFamily: fontSans,
};

const textareaStyle = {
  ...inputStyle,
  height: "95px",
  resize: "vertical" as const,
};

const saveButtonStyle = {
  width: "100%",
  background: "var(--hf-primary)",
  color: "#FFFFFF",
  border: "none",
  padding: "14px",
  borderRadius: "12px",
  fontWeight: 600,
  fontSize: "14px",
  cursor: "pointer",
};

const cancelButtonStyle = {
  width: "100%",
  background: "var(--hf-surface)",
  color: "var(--hf-deep)",
  border: "1px solid var(--hf-border)",
  padding: "13px",
  borderRadius: "12px",
  fontWeight: 600,
  marginTop: "10px",
  cursor: "pointer",
};
