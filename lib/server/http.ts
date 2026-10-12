import { NextResponse } from "next/server";
import type { z } from "zod";
import { friendlyFeedbackError, type FeedbackErrorCode } from "@/lib/feedback/messages";
import { createClient } from "@/lib/supabase/server";

const MAX_BODY_BYTES = 2_000;

/** Friendly JSON error. Never includes provider or database details. */
export function fail(code: FeedbackErrorCode, status: number) {
  return NextResponse.json({ error: code, message: friendlyFeedbackError(code) }, { status });
}

/** Parse a small JSON body against a schema. Returns null if it is too big or invalid. */
export async function readSmallJson<T extends z.ZodType>(
  request: Request,
  schema: T,
): Promise<z.infer<T> | null> {
  if (Number(request.headers.get("content-length") ?? 0) > MAX_BODY_BYTES) return null;
  try {
    const text = await request.text();
    if (text.length > MAX_BODY_BYTES) return null;
    const parsed = schema.safeParse(JSON.parse(text));
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

/** The signed-in user (verified with Supabase Auth) and a session-scoped client. */
export async function getSessionUser() {
  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  return { supabase, user: data.user };
}

export { FEEDBACK_COLUMNS } from "@/lib/types";
