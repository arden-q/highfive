import type { SupabaseClient } from "@supabase/supabase-js";

export const STARTER_FOLLOW_IDS = [
  "61e977c6-ce5b-4852-a0b8-27db2a310037", // Kevin
  "ea03c813-108d-4b30-8ec2-e390d4b99419", // Arden
] as const;

export async function ensureStarterFollows(
  supabase: SupabaseClient,
  newUserId: string
) {
  const rows = STARTER_FOLLOW_IDS.filter((id) => id && id !== newUserId).map(
    (followingId) => ({
      follower_id: newUserId,
      following_id: followingId,
    })
  );

  if (rows.length === 0) return;

  const { error } = await supabase
    .from("follows")
    .upsert(rows, { onConflict: "follower_id,following_id", ignoreDuplicates: true });

  if (error) {
    console.error("Failed to set starter follows:", error.message);
  }
}
