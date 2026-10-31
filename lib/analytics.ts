"use client";

import posthog from "posthog-js";

export type AnalyticsEvent =
  | "challenge_started"
  | "answer_submitted"
  | "feedback_viewed"
  | "revision_started"
  | "revision_submitted"
  | "compare_viewed"
  | "model_answer_viewed"
  | "feedback_thumb"
  | "revision_survey"
  | "signup_prompted"
  | "signup_completed"
  | "login_completed"
  | "logout"
  | "daily_limit_hit"
  | "global_cap_hit"
  | "ai_error"
  | "voice_used";

type Props = Record<string, string | number | boolean | null | undefined>;

export function analyticsEnabled(): boolean {
  return Boolean(process.env.NEXT_PUBLIC_POSTHOG_KEY);
}

/**
 * Sends an event if PostHog is configured; otherwise does nothing.
 * Never pass answer text, emails or other personal details here.
 */
export function track(event: AnalyticsEvent, props?: Props) {
  if (!analyticsEnabled() || typeof window === "undefined") return;
  try {
    posthog.capture(event, props);
  } catch {
    // Analytics must never break the app.
  }
}

/** Forget the current person (after deleting their account). */
export function resetAnalytics() {
  if (!analyticsEnabled() || typeof window === "undefined") return;
  try {
    posthog.reset();
  } catch {
    // ignore
  }
}

/** Tracks the right event for a feedback API error code. */
export function trackAiError(code: string | undefined, context: string) {
  if (code === "daily_limit") track("daily_limit_hit", { context });
  else if (code === "high_demand" || code === "quota_exhausted") track("global_cap_hit", { context });
  else track("ai_error", { context, code: code ?? "network" });
}
