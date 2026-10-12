import { NextResponse } from "next/server";
import { z } from "zod";
import { createAdminClient } from "@/lib/supabase/admin";
import { fail, readSmallJson } from "@/lib/server/http";

const RequestSchema = z.object({ email: z.email().max(254) });

/** Pro waitlist sign-up. Duplicates are ignored; we never reveal whether an email exists. */
export async function POST(request: Request) {
  const body = await readSmallJson(request, RequestSchema);
  if (!body) return fail("bad_request", 400);
  try {
    const { error } = await createAdminClient()
      .from("pro_waitlist")
      .upsert(
        { email: body.email.trim().toLowerCase() },
        { onConflict: "email", ignoreDuplicates: true },
      );
    if (error) return fail("server_error", 500);
    return NextResponse.json({ ok: true });
  } catch {
    return fail("server_error", 500);
  }
}
