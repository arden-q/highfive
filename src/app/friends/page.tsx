"use client";

import { useEffect, useMemo, useState } from "react";
import { createClient } from "../../lib/supabase";

type Profile = {
  id: string;
  username: string | null;
  display_name: string | null;
  bio: string | null;
};

type Follow = {
  follower_id: string;
  following_id: string;
};

export default function FriendsPage() {
  const supabase = useMemo(() => createClient(), []);

  const [userId, setUserId] = useState("");
  const [profiles, setProfiles] = useState<Profile[]>([]);
  const [following, setFollowing] = useState<string[]>([]);
  const [followers, setFollowers] = useState<Profile[]>([]);
  const [followingProfiles, setFollowingProfiles] = useState<Profile[]>([]);
  const [search, setSearch] = useState("");
  const [tab, setTab] = useState("Discover");
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    async function load() {
      const {
        data: { user },
      } = await supabase.auth.getUser();

      if (!user) {
        setError("Please sign in first.");
        setLoading(false);
        return;
      }

      setUserId(user.id);

      const [profileResult, followResult] = await Promise.all([
        supabase
          .from("profiles")
          .select("id, username, display_name, bio"),
        supabase
          .from("follows")
          .select("follower_id, following_id"),
      ]);

      if (profileResult.error || followResult.error) {
        setError(
          profileResult.error?.message ||
            followResult.error?.message ||
            "Could not load friends."
        );
        setLoading(false);
        return;
      }

      const allProfiles = (profileResult.data || []) as Profile[];
      const allFollows = (followResult.data || []) as Follow[];

      setProfiles(allProfiles);

      const myFollowing = allFollows
        .filter((f) => f.follower_id === user.id)
        .map((f) => f.following_id);

      const myFollowerIds = allFollows
        .filter((f) => f.following_id === user.id)
        .map((f) => f.follower_id);

      setFollowing(myFollowing);
      setFollowingProfiles(
        allProfiles.filter((p) => myFollowing.includes(p.id))
      );
      setFollowers(allProfiles.filter((p) => myFollowerIds.includes(p.id)));

      setLoading(false);
    }

    load();
  }, [supabase]);

  async function toggleFollow(targetId: string) {
    if (!userId || targetId === userId) return;

    setBusyId(targetId);
    setError("");

    const isFollowing = following.includes(targetId);

    if (isFollowing) {
      const { error } = await supabase
        .from("follows")
        .delete()
        .eq("follower_id", userId)
        .eq("following_id", targetId);

      if (error) setError(error.message);
      else {
        setFollowing((prev) => prev.filter((id) => id !== targetId));
        setFollowingProfiles((prev) => prev.filter((p) => p.id !== targetId));
      }
    } else {
      const { error } = await supabase.from("follows").insert({
        follower_id: userId,
        following_id: targetId,
      });

      if (error) setError(error.message);
      else {
        setFollowing((prev) => [...prev, targetId]);
        const person = profiles.find((p) => p.id === targetId);
        if (person) setFollowingProfiles((prev) => [...prev, person]);
      }
    }

    setBusyId("");
  }

  const filtered = profiles.filter(
    (p) =>
      p.id !== userId &&
      `${p.username ?? ""} ${p.display_name ?? ""}`
        .toLowerCase()
        .includes(search.toLowerCase())
  );

  if (loading) return <main style={page}>Loading friends...</main>;

  if (!userId) return <main style={page}>{error}</main>;

  const people = tab === "Following" ? followingProfiles : followers;

  return (
    <main style={page}>
      <div style={container}>
        <header style={header}>
          <a href="/" style={brand}>
            highfive ✋
          </a>
          <a href="/" style={back}>
            ← Dashboard
          </a>
        </header>

        <h1 style={heading}>Your people 💜</h1>
        <p style={subheading}>
          Find friends and celebrate progress together.
        </p>

        <div style={tabs}>
          {["Discover", "Following", "Followers"].map((item) => (
            <button
              key={item}
              onClick={() => setTab(item)}
              style={{
                ...tabButton,
                background: tab === item ? "var(--hf-surface)" : "transparent",
                color: tab === item ? "var(--hf-primary)" : "var(--hf-text-secondary)",
              }}
            >
              {item}
              {item === "Following" ? ` (${following.length})` : ""}
              {item === "Followers" ? ` (${followers.length})` : ""}
            </button>
          ))}
        </div>

        {tab === "Discover" ? (
          <>
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by name or username..."
              style={searchInput}
            />

            {filtered.length === 0 ? (
              <div style={empty}>No people found.</div>
            ) : (
              filtered.map((person) => {
                const isFollowing = following.includes(person.id);

                return (
                  <div key={person.id} style={personCard}>
                    <a
                      href={`/profile/${person.id}`}
                      style={personLink}
                    >
                      <div style={avatar}>
                        {(person.display_name || person.username || "?")
                          .charAt(0)
                          .toUpperCase()}
                      </div>

                      <div style={{ flex: 1 }}>
                        <strong>
                          {person.display_name || "Highfive member"}
                        </strong>
                        <p style={username}>
                          @{person.username || "username"}
                        </p>
                      </div>
                    </a>

                    <button
                      disabled={busyId === person.id}
                      onClick={() => toggleFollow(person.id)}
                      style={isFollowing ? unfollowButton : followButton}
                    >
                      {busyId === person.id
                        ? "..."
                        : isFollowing
                          ? "Following"
                          : "Follow"}
                    </button>
                  </div>
                );
              })
            )}
          </>
        ) : people.length === 0 ? (
          <div style={empty}>
            {tab === "Following"
              ? "You aren't following anyone yet."
              : "You don't have any followers yet."}
          </div>
        ) : (
          people.map((person) => (
            <div key={person.id} style={personCard}>
              <a
                href={`/profile/${person.id}`}
                style={personLink}
              >
                <div style={avatar}>
                  {(person.display_name || person.username || "?")
                    .charAt(0)
                    .toUpperCase()}
                </div>

                <div style={{ flex: 1 }}>
                  <strong>{person.display_name || "Highfive member"}</strong>
                  <p style={username}>@{person.username || "username"}</p>
                </div>
              </a>

              {tab === "Following" && (
                <button
                  disabled={busyId === person.id}
                  onClick={() => toggleFollow(person.id)}
                  style={unfollowButton}
                >
                  {busyId === person.id ? "..." : "Unfollow"}
                </button>
              )}
            </div>
          ))
        )}

        {error && <p style={errorStyle}>{error}</p>}
      </div>
    </main>
  );
}

const page = {
  minHeight: "100vh",
  background: "var(--hf-bg)",
  color: "var(--hf-text)",
  padding: "30px 18px",
  fontFamily: "Arial, sans-serif",
};

const container = {
  maxWidth: "750px",
  margin: "auto",
  background: "var(--hf-card)",
  padding: "30px",
  borderRadius: "25px",
  boxShadow: "0 8px 35px rgba(70,75,60,0.06)",
};

const header = {
  display: "flex",
  justifyContent: "space-between",
  alignItems: "center",
};

const brand = {
  color: "var(--hf-primary)",
  fontSize: "24px",
  fontWeight: "bold",
  textDecoration: "none",
};

const back = {
  color: "var(--hf-text-secondary)",
  textDecoration: "none",
  fontSize: "13px",
};

const heading = { marginTop: "35px", marginBottom: "5px" };

const subheading = { color: "var(--hf-text-secondary)", fontSize: "14px" };

const tabs = {
  display: "flex",
  gap: "8px",
  flexWrap: "wrap" as const,
  marginTop: "30px",
  borderBottom: "1px solid var(--hf-border)",
  paddingBottom: "12px",
};

const tabButton = {
  border: "none",
  borderRadius: "12px",
  padding: "11px 15px",
  cursor: "pointer",
  fontWeight: "bold",
};

const searchInput = {
  width: "100%",
  boxSizing: "border-box" as const,
  margin: "22px 0",
  padding: "14px",
  borderRadius: "12px",
  border: "1px solid var(--hf-border)",
  background: "var(--hf-bg)",
  fontSize: "14px",
};

const personCard = {
  display: "flex",
  alignItems: "center",
  gap: "14px",
  padding: "15px",
  marginBottom: "12px",
  borderRadius: "16px",
  background: "var(--hf-surface)",
};

const personLink = {
  display: "flex",
  alignItems: "center",
  gap: "14px",
  flex: 1,
  textDecoration: "none",
  color: "inherit",
};

const avatar = {
  width: "45px",
  height: "45px",
  minWidth: "45px",
  borderRadius: "50%",
  background: "linear-gradient(135deg,#398beb,#174a85)",
  color: "white",
  display: "grid",
  placeItems: "center",
  fontWeight: "bold",
  fontSize: "20px",
};

const username = {
  margin: "4px 0 0",
  color: "var(--hf-text-secondary)",
  fontSize: "12px",
};

const followButton = {
  background: "var(--hf-primary)",
  color: "white",
  border: "none",
  padding: "10px 15px",
  borderRadius: "10px",
  fontWeight: "bold",
  cursor: "pointer",
};

const unfollowButton = {
  ...followButton,
  background: "var(--hf-surface)",
  color: "var(--hf-deep)",
};

const empty = {
  textAlign: "center" as const,
  padding: "55px 10px",
  color: "var(--hf-text-secondary)",
};

const errorStyle = {
  color: "#B94C4C",
  background: "#FCEEEE",
  padding: "12px",
  borderRadius: "10px",
};
