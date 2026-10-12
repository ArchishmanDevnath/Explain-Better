import { NextResponse } from "next/server";
import { z } from "zod";
import { createAdminClient } from "@/lib/supabase/admin";
import { fail, getSessionUser, readSmallJson } from "@/lib/server/http";

const RequestSchema = z.object({ attemptId: z.uuid(), feltBetter: z.boolean() });

/** "Did your second version feel better?" One answer per user (unique index). */
export async function POST(request: Request) {
  const body = await readSmallJson(request, RequestSchema);
  if (!body) return fail("bad_request", 400);
  try {
    const { supabase, user } = await getSessionUser();
    if (!user) return fail("unauthorized", 401);
    const { data: attempt } = await supabase
      .from("attempts")
      .select("id, user_id, parent_attempt_id")
      .eq("id", body.attemptId)
      .maybeSingle();
    if (!attempt || attempt.user_id !== user.id || !attempt.parent_attempt_id) {
      return fail("not_found", 404);
    }
    const { error } = await createAdminClient()
      .from("revision_surveys")
      .upsert(
        { user_id: user.id, attempt_id: body.attemptId, felt_better: body.feltBetter },
        { onConflict: "user_id", ignoreDuplicates: true },
      );
    if (error) return fail("server_error", 500);
    return NextResponse.json({ ok: true });
  } catch {
    return fail("server_error", 500);
  }
}
