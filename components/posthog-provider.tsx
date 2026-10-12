"use client";

import posthog from "posthog-js";
import { useEffect } from "react";
import { useAuth } from "@/components/auth-provider";
import { analyticsEnabled } from "@/lib/analytics";

let started = false;

/** Starts PostHog only when a key is configured. Identifies by user ID only, never email. */
export function PostHogProvider({ children }: { children: React.ReactNode }) {
  const { status, userId } = useAuth();

  useEffect(() => {
    if (started || !analyticsEnabled()) return;
    started = true;
    try {
      posthog.init(process.env.NEXT_PUBLIC_POSTHOG_KEY!, {
        api_host: process.env.NEXT_PUBLIC_POSTHOG_HOST || "https://us.i.posthog.com",
        person_profiles: "identified_only",
        capture_pageview: "history_change",
        autocapture: false, // never risk capturing answer text
        disable_session_recording: true,
      });
    } catch {
      started = false;
    }
  }, []);

  useEffect(() => {
    if (!started || status !== "ready" || !userId) return;
    try {
      posthog.identify(userId);
    } catch {
      // Analytics must never break the app.
    }
  }, [status, userId]);

  return children;
}
