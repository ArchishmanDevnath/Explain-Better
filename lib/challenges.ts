import { cache } from "react";
import { createClient } from "@/lib/supabase/server";
import { CHALLENGE_COLUMNS, type Challenge } from "@/lib/types";

/** All published challenges, or null if the database could not be reached. */
export async function getPublishedChallenges(): Promise<Challenge[] | null> {
  try {
    const supabase = await createClient();
    const { data, error } = await supabase
      .from("challenges")
      .select(CHALLENGE_COLUMNS)
      .eq("is_published", true)
      .order("slug");
    return error ? null : (data as Challenge[]);
  } catch {
    return null;
  }
}

/** One challenge, undefined if it doesn't exist, null on a database error. */
async function loadChallengeBySlug(slug: string): Promise<Challenge | null | undefined> {
  try {
    const supabase = await createClient();
    const { data, error } = await supabase
      .from("challenges")
      .select(CHALLENGE_COLUMNS)
      .eq("slug", slug)
      .eq("is_published", true)
      .maybeSingle();
    if (error) return null;
    return (data as Challenge | null) ?? undefined;
  } catch {
    return null;
  }
}

/** Cached per request, so the page and its metadata share one query. */
export const getChallengeBySlug = cache(loadChallengeBySlug);
