import { createBrowserClient } from "@supabase/ssr";
import { supabasePublicEnv } from "./env";

/** Supabase client for the browser (uses the signed-in user's session). */
export function createClient() {
  const { url, anonKey } = supabasePublicEnv();
  return createBrowserClient(url, anonKey);
}
