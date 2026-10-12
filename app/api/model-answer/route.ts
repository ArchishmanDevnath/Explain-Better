import { NextResponse } from "next/server";
import { z } from "zod";
import { generateModelAnswer } from "@/lib/feedback";
import { createAdminClient } from "@/lib/supabase/admin";
import { checkAiLimits, logAiCalls } from "@/lib/server/ai-usage";
import { fail, getSessionUser, readSmallJson } from "@/lib/server/http";
import { hashIp } from "@/lib/server/ip";

export const maxDuration = 60;
export const dynamic = "force-dynamic";

const RequestSchema = z.object({ attemptId: z.uuid() });

/**
 * Model answer for a revised attempt's challenge. Generated once, cached on the
 * ORIGINAL attempt's feedback row (feedback.model_answer), never regenerated.
 */
export async function POST(request: Request) {
  const body = await readSmallJson(request, RequestSchema);
  if (!body) return fail("bad_request", 400);

  try {
    const { supabase, user } = await getSessionUser();
    if (!user) return fail("unauthorized", 401);

    const { data: attempt } = await supabase
      .from("attempts")
      .select("id, user_id, parent_attempt_id, challenges(prompt, audience)")
      .eq("id", body.attemptId)
      .maybeSingle();
    if (!attempt || attempt.user_id !== user.id) return fail("not_found", 404);
    // Only after a revision exists.
    if (!attempt.parent_attempt_id) return fail("bad_request", 400);
    const challenge = Array.isArray(attempt.challenges) ? attempt.challenges[0] : attempt.challenges;
    if (!challenge) return fail("not_found", 404);

    // Walk up to the original attempt (chains are short).
    let rootId: string = attempt.parent_attempt_id;
    for (let i = 0; i < 50; i++) {
      const { data: parent } = await supabase
        .from("attempts")
        .select("id, parent_attempt_id")
        .eq("id", rootId)
        .maybeSingle();
      if (!parent?.parent_attempt_id) break;
      rootId = parent.parent_attempt_id;
    }

    const admin = createAdminClient();
    const { data: rootFeedback } = await admin
      .from("feedback")
      .select("id, model_answer")
      .eq("attempt_id", rootId)
      .maybeSingle();
    if (!rootFeedback) return fail("not_found", 404);
    if (rootFeedback.model_answer) {
      return NextResponse.json({ modelAnswer: rootFeedback.model_answer });
    }

    const ipHash = hashIp(request.headers);
    const limit = await checkAiLimits(admin, user.id, ipHash);
    if (limit !== "ok") return fail(limit, 429);

    const result = await generateModelAnswer({
      challengePrompt: challenge.prompt,
      audience: challenge.audience,
    });
    await logAiCalls(admin, result.calls, user.id, ipHash);
    if (!result.ok) {
      const quota = result.error === "rate_limited" || result.error === "quota_exhausted";
      return fail(result.error, quota ? 429 : 503);
    }

    // Only fill it if still empty, so a second click can never overwrite it.
    await admin
      .from("feedback")
      .update({ model_answer: result.modelAnswer })
      .eq("id", rootFeedback.id)
      .is("model_answer", null);
    const { data: saved } = await admin
      .from("feedback")
      .select("model_answer")
      .eq("id", rootFeedback.id)
      .single();
    return NextResponse.json({ modelAnswer: saved?.model_answer ?? result.modelAnswer });
  } catch {
    console.error("[model-answer] unexpected error");
    return fail("server_error", 500);
  }
}
