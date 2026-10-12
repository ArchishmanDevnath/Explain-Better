import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { fail, getSessionUser } from "@/lib/server/http";

/**
 * Deletes the signed-in user. Attempts, feedback, drafts and surveys go with it
 * (ON DELETE CASCADE); ai_calls keep only anonymous counts (user_id set to null).
 */
export async function POST() {
  try {
    const { supabase, user } = await getSessionUser();
    if (!user) return fail("unauthorized", 401);
    const { error } = await createAdminClient().auth.admin.deleteUser(user.id);
    if (error) return fail("server_error", 500);
    await supabase.auth.signOut().catch(() => {});
    return NextResponse.json({ ok: true });
  } catch {
    return fail("server_error", 500);
  }
}
