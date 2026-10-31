import { NextResponse } from "next/server";
import { z } from "zod";
import { createAdminClient } from "@/lib/supabase/admin";
import { fail, getSessionUser } from "@/lib/server/http";

const MAX_BODY_BYTES = 8_000;
const RequestSchema = z.object({ guestToken: z.string().min(20).max(6_000) });

/**
 * Moves a guest's answers (and their feedback, which follows the attempt) and drafts into
 * the signed-in account, then deletes the guest. The guest's own access token proves the
 * caller owned that guest session, so nobody can claim someone else's answers.
 */
export async function POST(request: Request) {
  let guestToken: string;
  try {
    const text = await request.text();
    if (text.length > MAX_BODY_BYTES) return fail("bad_request", 400);
    const parsed = RequestSchema.safeParse(JSON.parse(text));
    if (!parsed.success) return fail("bad_request", 400);
    guestToken = parsed.data.guestToken;
  } catch {
    return fail("bad_request", 400);
  }

  try {
    const { user } = await getSessionUser();
    if (!user || user.is_anonymous) return fail("unauthorized", 401);

    const admin = createAdminClient();
    const { data: guestData, error: guestError } = await admin.auth.getUser(guestToken);
    const guest = guestData?.user;
    if (guestError || !guest) return fail("not_found", 404);
    if (!guest.is_anonymous || guest.id === user.id) return fail("bad_request", 400);

    const moved = await admin.from("attempts").update({ user_id: user.id }).eq("user_id", guest.id).select("id");
    if (moved.error) return fail("server_error", 500);

    // Drafts are unique per (user, challenge, parent). Where the account already has one, keep the account's.
    const [{ data: mine }, { data: theirs }] = await Promise.all([
      admin.from("drafts").select("challenge_id, parent_attempt_id").eq("user_id", user.id),
      admin.from("drafts").select("id, challenge_id, parent_attempt_id").eq("user_id", guest.id),
    ]);
    const taken = new Set((mine ?? []).map((d) => `${d.challenge_id}:${d.parent_attempt_id}`));
    const clash = (theirs ?? []).filter((d) => taken.has(`${d.challenge_id}:${d.parent_attempt_id}`)).map((d) => d.id);
    if (clash.length) await admin.from("drafts").delete().in("id", clash);
    await admin.from("drafts").update({ user_id: user.id }).eq("user_id", guest.id);

    // The guest is now empty; remove it (anything left cascades away).
    await admin.auth.admin.deleteUser(guest.id);
    return NextResponse.json({ ok: true, moved: moved.data?.length ?? 0 });
  } catch {
    return fail("server_error", 500);
  }
}
