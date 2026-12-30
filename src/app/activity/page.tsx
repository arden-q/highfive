"use client";
import HighfiveLogo from "@/components/HighfiveLogo";
import {UserRound} from "lucide-react";


import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase";

type ActivityItem = {
  id: string;
  type: "highfive" | "follow";
  actorId: string;
  actorName: string;
  actorUsername: string | null;
  detail: string;
  createdAt: string;
};

export default function ActivityPage() {
  const supabase = useMemo(() => createClient(), []);
  const [items, setItems] = useState<ActivityItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;

    async function loadActivity() {
      setLoading(true);
      setError("");

      const {
        data: { user },
      } = await supabase.auth.getUser();

      if (!active) return;

      if (!user) {
        setError("Please sign in to see your activity.");
        setLoading(false);
        return;
      }

      const [myPostsResult, followersResult] = await Promise.all([
        supabase
          .from("feed_posts")
          .select("id, content")
          .eq("user_id", user.id),

        supabase
          .from("follows")
          .select("id, follower_id, created_at")
          .eq("following_id", user.id)
          .order("created_at", { ascending: false })
          .limit(30),
      ]);

      if (!active) return;

      if (myPostsResult.error) setError(myPostsResult.error.message);
      if (followersResult.error) setError(followersResult.error.message);

      const myPosts = myPostsResult.data || [];
      const postTitleMap: Record<string, string> = {};
      for (const p of myPosts) {
        postTitleMap[p.id] = p.content;
      }

      let highfiveRows: {
        post_id: string;
        user_id: string;
        created_at?: string;
      }[] = [];

      if (myPosts.length > 0) {
        const { data: reactions } = await supabase
          .from("post_highfives")
          .select("post_id, user_id")
          .in(
            "post_id",
            myPosts.map((p) => p.id)
          );

        highfiveRows = (reactions || []).filter((r) => r.user_id !== user.id);
      }

      const followRows = followersResult.data || [];

      const actorIds = [
        ...new Set([
          ...followRows.map((f) => f.follower_id),
          ...highfiveRows.map((h) => h.user_id),
        ]),
      ];

      const profileMap: Record<
        string,
        { display_name: string | null; username: string | null }
      > = {};

      if (actorIds.length > 0) {
        const { data: profiles } = await supabase
          .from("profiles")
          .select("id, display_name, username")
          .in("id", actorIds);

        for (const p of profiles || []) {
          profileMap[p.id] = {
            display_name: p.display_name,
            username: p.username,
          };
        }
      }

      const followActivities: ActivityItem[] = followRows.map((f) => {
        const prof = profileMap[f.follower_id];
        return {
          id: `follow-${f.id}`,
          type: "follow",
          actorId: f.follower_id,
          actorName: prof?.display_name || prof?.username || "Highfive member",
          actorUsername: prof?.username || null,
          detail: "started following you",
          createdAt: f.created_at,
        };
      });

      const highfiveActivities: ActivityItem[] = highfiveRows.map((h) => {
        const prof = profileMap[h.user_id];
        const postLabel =
          postTitleMap[h.post_id] || "your completed competition goal";
        return {
          id: `highfive-${h.post_id}-${h.user_id}`,
          type: "highfive",
          actorId: h.user_id,
          actorName: prof?.display_name || prof?.username || "Highfive member",
          actorUsername: prof?.username || null,
          detail: `Highfived "${postLabel}"`,
          createdAt: h.created_at || "",
        };
      });

      if (active) {
        setItems([...followActivities, ...highfiveActivities]);
        setLoading(false);
      }
    }

    loadActivity();

    return () => {
      active = false;
    };
  }, [supabase]);

  function formatDate(dateString: string) {
    if (!dateString) return "Recent";
    const seconds = Math.floor(
      (Date.now() - new Date(dateString).getTime()) / 1000
    );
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
              Activity
            </h1>
            <p className="mt-1 text-sm text-hf-secondary">
              Highfives and new followers in one place.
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

        {loading ? (
          <div className="rounded-3xl bg-hf-card p-8 text-center text-sm text-hf-secondary">
            Loading activity...
          </div>
        ) : items.length === 0 ? (
          <div className="rounded-3xl border border-hf-border bg-hf-card p-10 text-center">
            <p className="text-3xl"><HighfiveLogo showWordmark={false} /></p>
            <h2 className="mt-3 text-base font-bold">No activity yet</h2>
            <p className="mt-1 text-sm text-hf-secondary">
              When friends follow you or Highfive your wins, they&apos;ll show
              up here.
            </p>
            <Link
              href="/friends"
              className="mt-5 inline-block rounded-full bg-hf-surface px-5 py-2 text-sm font-semibold text-hf-text"
            >
              Find friends →
            </Link>
          </div>
        ) : (
          <div className="space-y-3">
            {items.map((item) => (
              <Link
                key={item.id}
                href={`/profile/${item.actorId}`}
                className="flex items-start gap-3.5 rounded-3xl border border-hf-border bg-hf-card p-4 transition hover:border-[#d3dfd4] hover:shadow-sm"
              >
                <div
                  className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl text-lg ${
                    item.type === "highfive"
                      ? "bg-hf-surface text-[#64836a]"
                      : "bg-hf-surface text-hf-primary"
                  }`}
                >
                  {item.type === "highfive" ? <HighfiveLogo showWordmark={false} /> : <UserRound />}
                </div>

                <div className="min-w-0 flex-1">
                  <p className="text-sm text-hf-text">
                    <span className="font-bold">{item.actorName}</span>{" "}
                    {item.detail}
                  </p>
                  <p className="mt-0.5 text-xs text-hf-secondary">
                    {item.actorUsername ? `@${item.actorUsername} · ` : ""}
                    {formatDate(item.createdAt)}
                  </p>
                </div>
              </Link>
            ))}
          </div>
        )}
      </div>
    </main>
  );
}
