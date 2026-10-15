import { NextResponse } from "next/server";
import { z } from "zod";
import { canDeleteAttempt, collectDescendants, type AttemptLink } from "@/lib/attempt-tree";
import { createAdminClient } from "@/lib/supabase/admin";
import { fail, getSessionUser } from "@/lib/server/http";

/**
 * Deletes one of the signed-in person's answers, every revision that descends
 * from it, and their feedback (feedback rows go via ON DELETE CASCADE).
 */
export async function DELETE(_request: Request, ctx: RouteContext<"/api/attempts/[id]">) {
  const { id } = await ctx.params;
  if (!z.uuid().safeParse(id).success) return fail("bad_request", 400);

  try {
    const { user } = await getSessionUser();
    if (!user) return fail("unauthorized", 401);

    const admin = createAdminClient();
    // Only this person's attempts are ever loaded, so others' rows are untouchable.
    const { data: rows, error } = await admin
      .from("attempts")
      .select("id, user_id, parent_attempt_id")
      .eq("user_id", user.id);
    if (error) return fail("server_error", 500);
    const attempts = (rows ?? []) as AttemptLink[];
    const target = attempts.find((a) => a.id === id);
    if (!canDeleteAttempt(target, user.id)) return fail("not_found", 404);

    // attempts.parent_attempt_id is ON DELETE SET NULL, so revisions must be
    // deleted explicitly. Deepest first.
    for (const attemptId of collectDescendants(id, attempts)) {
      const { error: deleteError } = await admin
        .from("attempts")
        .delete()
        .eq("id", attemptId)
        .eq("user_id", user.id);
      if (deleteError) return fail("server_error", 500);
    }
    return NextResponse.json({ ok: true });
  } catch {
    return fail("server_error", 500);
  }
}
