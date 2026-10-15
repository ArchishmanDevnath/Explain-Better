// Health check for the setup. Runs the same database calls the app makes, as a
// throwaway anonymous user, then deletes that user. Prints PASS/FAIL only.
// Usage: npm run doctor
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

const REQUIRED = [
  "NEXT_PUBLIC_SUPABASE_URL",
  "NEXT_PUBLIC_SUPABASE_ANON_KEY",
  "SUPABASE_SERVICE_ROLE_KEY",
  "AI_PROVIDER",
  "GEMINI_API_KEY",
  "AI_FEEDBACK_MODEL",
  "IP_HASH_SALT",
];

const SCHEMA_HINT = "Re-run supabase/schema.sql in the Supabase SQL Editor.";
let failures = 0;

type DbError = { code?: string; message?: string; status?: number } | null | undefined;

function pass(step: string) {
  console.log(`PASS  ${step}`);
}

function fail(step: string, hint: string, error?: DbError) {
  failures++;
  const code = error?.code ? ` [${error.code}]` : "";
  // Database messages name tables/columns only; they never contain keys.
  const detail = error?.message ? `: ${error.message.slice(0, 140)}` : "";
  console.log(`FAIL  ${step}${code}${detail}\n      → ${hint}`);
}

/** Map a database error to the most useful hint. */
function hintFor(error: DbError): string {
  const code = error?.code ?? "";
  if (code === "42501") return "Row Level Security blocked this. Fix the policy in supabase/schema.sql, then re-run it.";
  if (["42P01", "42703", "42P10", "PGRST204", "PGRST200", "PGRST205"].includes(code)) return SCHEMA_HINT;
  return `${SCHEMA_HINT} If that doesn't help, check the Supabase dashboard logs.`;
}

async function main() {
  // 1. Environment variable names (values are never printed).
  const missing = REQUIRED.filter((name) => !process.env[name]?.trim());
  if (missing.length) fail("Environment variables", `Add to .env.local: ${missing.join(", ")}`);
  else pass("Environment variables are set");

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !anonKey || !serviceKey) return;

  // 2. Supabase reachable.
  try {
    const res = await fetch(`${url}/auth/v1/health`, { headers: { apikey: anonKey } });
    if (res.ok) pass("Supabase is reachable");
    else return fail("Supabase is reachable", `Got HTTP ${res.status}. Check NEXT_PUBLIC_SUPABASE_URL and the anon key.`);
  } catch {
    return fail("Supabase is reachable", "No connection. Check NEXT_PUBLIC_SUPABASE_URL and your internet.");
  }

  const admin = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
  const anon: SupabaseClient = createClient(url, anonKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  // 3. Anonymous sign-in (what AuthProvider does on first visit).
  const { data: signIn, error: signInError } = await anon.auth.signInAnonymously();
  let userId = signIn.user?.id;
  if (signInError || !userId) {
    const disabled = signInError?.code === "anonymous_provider_disabled";
    fail(
      "Anonymous sign-in (the app cannot submit or load progress without it)",
      disabled
        ? "Supabase → Authentication → Sign In / Providers → turn on 'Allow anonymous sign-ins'."
        : "Check Supabase → Authentication settings and the anon key.",
      signInError,
    );
    // Keep checking the database with a temporary signed-in user (same RLS rules).
    const email = `doctor-${Date.now()}@example.invalid`;
    const password = `Dr-${crypto.randomUUID()}`;
    const created = await admin.auth.admin.createUser({ email, password, email_confirm: true });
    const login = created.data.user
      ? await anon.auth.signInWithPassword({ email, password })
      : null;
    userId = login?.data.user?.id;
    if (!userId) {
      if (created.data.user) await admin.auth.admin.deleteUser(created.data.user.id);
      return fail("Temporary test user", "Could not create one; fix anonymous sign-in first.", created.error ?? login?.error);
    }
    console.log("      (continuing the checks with a temporary signed-in user)");
  } else {
    pass("Anonymous sign-in works");
  }

  try {
    // 4. Challenges.
    const { data: challenges, count, error: chError } = await anon
      .from("challenges")
      .select("id", { count: "exact" })
      .eq("is_published", true)
      .limit(1);
    const expected = (JSON.parse(readFileSync(join(process.cwd(), "docs/challenges.json"), "utf8")) as unknown[]).length;
    if (chError) fail("Challenges table", hintFor(chError), chError);
    else if (count !== expected) fail(`Challenges seeded (found ${count ?? 0}, expected ${expected})`, "Run: npm run seed");
    else pass(`${expected} challenges are seeded`);
    const challengeId = challenges?.[0]?.id as string | undefined;
    if (!challengeId) return;

    // 5. Writer draft upsert, twice (second time must update, not fail).
    for (const round of [1, 2]) {
      const { error } = await anon.from("drafts").upsert(
        { challenge_id: challengeId, parent_attempt_id: null, body: `doctor ${round}`, updated_at: new Date().toISOString() },
        { onConflict: "user_id,challenge_id,parent_attempt_id" },
      );
      if (error) {
        fail(`Draft autosave (round ${round})`, hintFor(error), error);
        break;
      }
      if (round === 2) pass("Draft autosave works (insert and update)");
    }

    // 6. Attempt insert (what Submit does).
    const body = "This is a doctor check answer with enough words to look like a real explanation here.";
    const { data: attempt, error: attemptError } = await anon
      .from("attempts")
      .insert({ challenge_id: challengeId, parent_attempt_id: null, body, word_count: 16 })
      .select("id")
      .single();
    if (attemptError) fail("Submit (attempt insert)", hintFor(attemptError), attemptError);
    else pass("Submit saves an attempt");

    // 7. Voice columns.
    const { error: voiceError } = await anon
      .from("attempts")
      .insert({ challenge_id: challengeId, body, word_count: 16, input_mode: "voice", speech_seconds: 12 })
      .select("id, input_mode, speech_seconds")
      .single();
    if (voiceError) fail("Voice columns (input_mode, speech_seconds)", hintFor(voiceError), voiceError);
    else pass("Voice columns exist");

    // 8. The /progress query with embeds.
    const { error: progressError } = await anon
      .from("attempts")
      .select("id, created_at, parent_attempt_id, challenges(title), feedback(band, overall, scores)")
      .order("created_at", { ascending: false })
      .limit(200);
    if (progressError) fail("Progress page query", hintFor(progressError), progressError);
    else pass("Progress page query works");

    // 9. Feedback page reads (feedback row by attempt).
    if (attempt) {
      const { error: fbError } = await anon
        .from("feedback")
        .select("id, revision_note, helpful")
        .eq("attempt_id", attempt.id)
        .maybeSingle();
      if (fbError) fail("Feedback read", hintFor(fbError), fbError);
      else pass("Feedback page query works");
    }

    // 10. Columns the server routes write (model answer cache, thumbs).
    const { error: fbColsError } = await admin.from("feedback").select("model_answer, helpful, justifications, audience_fit_note").limit(1);
    if (fbColsError) fail("Feedback columns (model_answer, helpful)", hintFor(fbColsError), fbColsError);
    else pass("Feedback columns exist");

    // 11. Server-only tables reachable with the service role.
    const { error: callsError } = await admin.from("ai_calls").select("id", { head: true, count: "exact" }).limit(1);
    if (callsError) fail("ai_calls table (service role)", hintFor(callsError), callsError);
    else pass("Service role can read ai_calls");
  } finally {
    // Clean up: deleting the user removes its drafts and attempts (ON DELETE CASCADE).
    const { error } = await admin.auth.admin.deleteUser(userId);
    if (error) fail("Clean up test user", "Delete it by hand in Supabase → Authentication → Users.", error);
    else pass("Cleaned up the test user and its rows");
  }
}

main()
  .catch((err) => fail("Unexpected error", "See the message above.", { message: err instanceof Error ? err.message : String(err) }))
  .finally(() => {
    console.log(failures ? `\n${failures} check(s) failed.` : "\nAll checks passed.");
    process.exit(failures ? 1 : 0);
  });
