import { NextResponse } from "next/server";
import { z } from "zod";
import { WORDS_MIN } from "@/lib/constants";
import { generateFeedback } from "@/lib/feedback";
import { friendlyFeedbackError, type FeedbackErrorCode } from "@/lib/feedback/messages";
import { countWords } from "@/lib/scoring";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { checkAiLimits, logAiCalls } from "@/lib/server/ai-usage";
import { hashIp } from "@/lib/server/ip";

export const maxDuration = 60;
export const dynamic = "force-dynamic";

const MAX_BODY_BYTES = 2_000;
const RequestSchema = z.object({ attemptId: z.uuid() });

const FEEDBACK_COLUMNS =
  "id, attempt_id, scores, justifications, overall, band, strengths, issues, one_priority_fix, audience_fit_note, feedback_text, model, prompt_version, created_at";

function fail(code: FeedbackErrorCode, status: number) {
  return NextResponse.json({ error: code, message: friendlyFeedbackError(code) }, { status });
}

export async function POST(request: Request) {
  // 1. Validate the request (small JSON body with an attempt ID).
  const length = Number(request.headers.get("content-length") ?? 0);
  if (length > MAX_BODY_BYTES) return fail("bad_request", 413);
  let attemptId: string;
  try {
    const text = await request.text();
    if (text.length > MAX_BODY_BYTES) return fail("bad_request", 413);
    attemptId = RequestSchema.parse(JSON.parse(text)).attemptId;
  } catch {
    return fail("bad_request", 400);
  }

  try {
    // 2. Who is asking? (session from cookies)
    const supabase = await createClient();
    const { data: userData } = await supabase.auth.getUser();
    const user = userData.user;
    if (!user) return fail("unauthorized", 401);

    // 3. Load the attempt through RLS, then double-check ownership.
    const { data: attempt } = await supabase
      .from("attempts")
      .select("id, user_id, body, parent_attempt_id, challenges(prompt, audience)")
      .eq("id", attemptId)
      .maybeSingle();
    if (!attempt || attempt.user_id !== user.id) return fail("not_found", 404);

    const admin = createAdminClient();

    // 4. Idempotent: return existing feedback if there is any.
    const existing = await admin
      .from("feedback")
      .select(FEEDBACK_COLUMNS)
      .eq("attempt_id", attemptId)
      .maybeSingle();
    if (existing.data) return NextResponse.json({ feedback: existing.data });

    if (countWords(attempt.body) < WORDS_MIN) return fail("too_short", 400);
    const challenge = Array.isArray(attempt.challenges) ? attempt.challenges[0] : attempt.challenges;
    if (!challenge) return fail("not_found", 404);

    // 5. Daily limits.
    const limit = await checkAiLimits(admin, user.id);
    if (limit !== "ok") return fail(limit, 429);

    // 6. For revisions, include the earlier answer as context.
    let previous: { answer: string } | undefined;
    if (attempt.parent_attempt_id) {
      const { data: parent } = await supabase
        .from("attempts")
        .select("body")
        .eq("id", attempt.parent_attempt_id)
        .maybeSingle();
      if (parent) previous = { answer: parent.body };
    }

    // 7. Ask the AI.
    const result = await generateFeedback({
      challengePrompt: challenge.prompt,
      audience: challenge.audience,
      answer: attempt.body,
      previous,
    });
    await logAiCalls(admin, result.calls, user.id, hashIp(request.headers));

    if (!result.ok) {
      const status = result.error === "rate_limited" ? 429 : 503;
      return fail(result.error, status);
    }

    // 8. Save. ON CONFLICT DO NOTHING means a second request can't create a second row.
    const f = result.feedback;
    const { error: insertError } = await admin.from("feedback").upsert(
      {
        attempt_id: attemptId,
        scores: f.scores,
        justifications: f.justifications,
        overall: f.overall,
        band: f.band,
        strengths: f.strengths,
        issues: f.issues,
        one_priority_fix: f.one_priority_fix,
        audience_fit_note: f.audience_fit_note,
        feedback_text: f.feedback_text,
        model: result.model,
        prompt_version: result.promptVersion,
      },
      { onConflict: "attempt_id", ignoreDuplicates: true },
    );
    if (insertError) {
      console.error("[feedback] insert failed");
      return fail("server_error", 500);
    }

    const saved = await admin
      .from("feedback")
      .select(FEEDBACK_COLUMNS)
      .eq("attempt_id", attemptId)
      .single();
    if (saved.error) return fail("server_error", 500);
    return NextResponse.json({ feedback: saved.data });
  } catch (err) {
    console.error("[feedback] unexpected error:", err instanceof Error ? err.name : "unknown");
    return fail("server_error", 500);
  }
}
