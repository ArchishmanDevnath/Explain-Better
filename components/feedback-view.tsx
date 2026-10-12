"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { useAuth } from "@/components/auth-provider";
import { RetryState } from "@/components/retry-state";
import { SaveProgressCard } from "@/components/save-progress-card";
import { FeedbackThumbs } from "@/components/small-forms";
import { buttonVariants } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import type { Band } from "@/lib/constants";
import { track, trackAiError } from "@/lib/analytics";
import { METRIC_MEANINGS, METRICS } from "@/lib/generated/rubric";
import { createClient } from "@/lib/supabase/client";
import { FEEDBACK_COLUMNS, type FeedbackRow } from "@/lib/types";
import { paceMessage, wordsPerMinute } from "@/lib/speech";
import { cn } from "@/lib/utils";

type AttemptInfo = {
  id: string;
  body: string;
  parent_attempt_id: string | null;
  input_mode: "text" | "voice" | null;
  speech_seconds: number | null;
  word_count: number;
  challenges: { title: string; slug: string; audience: string } | null;
};

type ViewState =
  | { kind: "loading" }
  | { kind: "waiting"; busy?: boolean }
  | { kind: "ready"; feedback: FeedbackRow }
  | { kind: "error"; message: string; canRetry: boolean }
  | { kind: "not_found" };


const BUSY_ERRORS = new Set(["provider_error", "rate_limited", "timeout"]);
const AUTO_RETRY_DELAY_MS = 5_000;

const NO_RETRY_ERRORS = new Set([
  "daily_limit",
  "high_demand",
  "quota_exhausted",
  "too_short",
  "too_long",
  "not_found",
]);

export function FeedbackView({ attemptId }: { attemptId: string }) {
  const auth = useAuth();
  const [attempt, setAttempt] = useState<AttemptInfo | null>(null);
  const [state, setState] = useState<ViewState>({ kind: "loading" });
  const inFlight = useRef(false);

  const requestFeedback = useCallback(async (autoRetry = true) => {
    if (inFlight.current) return; // guards against double clicks and double effects
    inFlight.current = true;
    setState({ kind: "waiting" });
    try {
      for (let round = 1; round <= 2; round++) {
        const res = await fetch("/api/feedback", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ attemptId }),
        });
        const json = await res.json().catch(() => ({}));
        if (res.ok && json.feedback) {
          setState({ kind: "ready", feedback: json.feedback as FeedbackRow });
          return;
        }
        // Google's AI is briefly busy: wait 5 seconds and try once more by ourselves.
        if (round === 1 && autoRetry && BUSY_ERRORS.has(json.error)) {
          setState({ kind: "waiting", busy: true });
          await new Promise((r) => setTimeout(r, AUTO_RETRY_DELAY_MS));
          continue;
        }
        trackAiError(json.error, "feedback");
        setState({
          kind: "error",
          message: json.message ?? "Couldn't get feedback. Your answer is saved.",
          canRetry: !NO_RETRY_ERRORS.has(json.error),
        });
        return;
      }
    } catch {
      setState({
        kind: "error",
        message: "Couldn't get feedback. Your answer is saved.",
        canRetry: true,
      });
    } finally {
      inFlight.current = false;
    }
  }, [attemptId]);

  const load = useCallback(async () => {
    setState({ kind: "loading" });
    const supabase = createClient();
    const [attemptRes, feedbackRes] = await Promise.all([
      supabase
        .from("attempts")
        .select("id, body, parent_attempt_id, input_mode, speech_seconds, word_count, challenges(title, slug, audience)")
        .eq("id", attemptId)
        .maybeSingle(),
      supabase.from("feedback").select(FEEDBACK_COLUMNS).eq("attempt_id", attemptId).maybeSingle(),
    ]);
    if (attemptRes.error || feedbackRes.error) {
      setState({
        kind: "error",
        message: "We couldn't load your answer. Please try again.",
        canRetry: true,
      });
      return;
    }
    if (!attemptRes.data) {
      setState({ kind: "not_found" });
      return;
    }
    setAttempt(attemptRes.data as unknown as AttemptInfo);
    if (feedbackRes.data) setState({ kind: "ready", feedback: feedbackRes.data as FeedbackRow });
    else await requestFeedback();
  }, [attemptId, requestFeedback]);

  useEffect(() => {
    if (auth.status !== "ready") return;
    // Deferred so the state updates happen outside the effect body.
    const id = setTimeout(load, 0);
    return () => clearTimeout(id);
  }, [auth.status, load]);

  if (auth.status === "error") {
    return (
      <RetryState message="We couldn't start your session. Please try again." onRetry={auth.retry} />
    );
  }
  if (state.kind === "not_found") {
    return (
      <div className="space-y-4 text-center">
        <p className="text-muted-foreground">
          We couldn&apos;t find that answer. It may belong to a different browser.
        </p>
        <Link href="/" className={buttonVariants({ variant: "outline" })}>
          Go to today&apos;s challenge
        </Link>
      </div>
    );
  }
  if (state.kind === "error") {
    return (
      <div className="space-y-4">
        <Header attempt={attempt} />
        {state.canRetry ? (
          <RetryState
            message={state.message}
            onRetry={() => (attempt ? requestFeedback(false) : load())}
          />
        ) : (
          <p className="rounded-xl border bg-card p-6 text-center text-sm text-muted-foreground">
            {state.message}
          </p>
        )}
        {attempt && <YourAnswer body={attempt.body} />}
      </div>
    );
  }
  if (state.kind !== "ready") {
    return (
      <div className="space-y-4">
        <Header attempt={attempt} />
        <WaitingSkeleton waiting={state.kind === "waiting"} busy={state.kind === "waiting" && state.busy} />
      </div>
    );
  }

  return <FeedbackReport attempt={attempt} feedback={state.feedback} attemptId={attemptId} />;
}

function Header({ attempt }: { attempt: AttemptInfo | null }) {
  if (!attempt?.challenges) return null;
  return (
    <div className="space-y-1">
      <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">Feedback</p>
      <h1 className="text-xl font-semibold leading-snug">{attempt.challenges.title}</h1>
      <p className="text-sm text-muted-foreground">For: {attempt.challenges.audience}</p>
    </div>
  );
}

function WaitingSkeleton({ waiting, busy }: { waiting: boolean; busy?: boolean }) {
  return (
    <div className="space-y-4" aria-busy="true" aria-live="polite">
      <div className="rounded-2xl border bg-card p-5">
        <p className="text-sm text-muted-foreground">
          {busy
            ? "Google's AI is busy, trying again…"
            : waiting
              ? "Reading your explanation carefully… this usually takes 5 to 15 seconds."
              : "Loading…"}
        </p>
        <Skeleton className="mt-4 h-8 w-40" />
        <Skeleton className="mt-3 h-4 w-full" />
        <Skeleton className="mt-2 h-4 w-4/5" />
      </div>
      <Skeleton className="h-24 w-full rounded-2xl" />
      <Skeleton className="h-32 w-full rounded-2xl" />
    </div>
  );
}

const BAND_STYLES: Record<Band, string> = {
  Clear: "bg-primary/10 text-primary",
  "Mostly clear": "bg-amber-100 text-amber-900",
  "Needs work": "bg-secondary text-secondary-foreground",
};

function FeedbackReport({
  attempt,
  feedback,
  attemptId,
}: {
  attempt: AttemptInfo | null;
  feedback: FeedbackRow;
  attemptId: string;
}) {
  const isRevision = Boolean(attempt?.parent_attempt_id);
  useEffect(() => {
    track("feedback_viewed", { band: feedback.band, revision: isRevision });
  }, [feedback.id, feedback.band, isRevision]);

  return (
    <div className="space-y-5">
      <Header attempt={attempt} />

      {/* 1. Band first, number second */}
      <section className="rounded-2xl border bg-card p-5">
        <span
          className={cn(
            "inline-block rounded-full px-4 py-1.5 text-lg font-semibold",
            BAND_STYLES[feedback.band],
          )}
        >
          {feedback.band}
        </span>
        <p className="mt-2 text-sm text-muted-foreground">
          Overall {Number(feedback.overall).toFixed(1)} out of 5
        </p>
        <p className="mt-3 leading-relaxed">{feedback.feedback_text}</p>
      </section>

      {/* 2. One priority fix */}
      <section className="rounded-2xl border border-primary/30 bg-accent/40 p-5">
        <h2 className="text-sm font-semibold text-accent-foreground">Your one priority fix</h2>
        <p className="mt-2 leading-relaxed">{feedback.one_priority_fix}</p>
      </section>

      {/* 3. What worked */}
      {feedback.strengths.length > 0 && (
        <section className="rounded-2xl border bg-card p-5">
          <h2 className="text-sm font-semibold">What worked</h2>
          <ul className="mt-2 list-disc space-y-1.5 pl-5 leading-relaxed">
            {feedback.strengths.map((s, i) => (
              <li key={i}>{s}</li>
            ))}
          </ul>
        </section>
      )}

      {/* 4. Issues with the user's own words */}
      {feedback.issues.length > 0 && (
        <section className="space-y-3">
          <h2 className="text-sm font-semibold">Worth a second look</h2>
          {feedback.issues.map((issue, i) => (
            <div key={i} className="rounded-2xl border bg-card p-5">
              <p className="text-xs text-muted-foreground">{issue.metric}</p>
              <blockquote className="mt-2 border-l-2 border-primary/40 pl-3 italic">
                “{issue.quote}”
              </blockquote>
              <p className="mt-3 leading-relaxed">{issue.problem}</p>
              <p className="mt-2 leading-relaxed">
                <span className="font-medium">Try: </span>
                {issue.fix}
              </p>
            </div>
          ))}
        </section>
      )}

      {/* 5. Six metric scores */}
      <section className="rounded-2xl border bg-card p-5">
        <h2 className="text-sm font-semibold">Scores</h2>
        <ul className="mt-3 divide-y">
          {METRICS.map((metric) => (
            <li key={metric} className="py-3">
              <details className="group">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-3">
                  <span className="font-medium">{metric}</span>
                  <span className="flex items-center gap-2 text-sm text-muted-foreground">
                    <ScoreDots score={feedback.scores[metric]} />
                    {feedback.scores[metric]}/5
                  </span>
                </summary>
                <p className="mt-2 text-sm text-muted-foreground group-open:hidden">
                  {feedback.justifications?.[metric]}
                </p>
                <div className="mt-2 hidden space-y-2 text-sm group-open:block">
                  <p>{feedback.justifications?.[metric]}</p>
                  <p className="rounded-lg bg-secondary p-3 text-muted-foreground">
                    <span className="font-medium text-foreground">What this means: </span>
                    {METRIC_MEANINGS[metric]}
                  </p>
                </div>
              </details>
            </li>
          ))}
        </ul>
        <p className="mt-2 text-xs text-muted-foreground">Tap a score to see what it measures.</p>
      </section>

      {attempt?.input_mode === "voice" && (
        <SpeakingPace words={attempt.word_count} seconds={attempt.speech_seconds} />
      )}

      <FeedbackThumbs attemptId={attemptId} initial={feedback.helpful ?? null} />

      {attempt && <YourAnswer body={attempt.body} />}

      {/* 6. Revise (or compare, for a revision) */}
      {attempt?.parent_attempt_id ? (
        <div className="space-y-2">
          <Link
            href={`/compare/${attemptId}`}
            className={buttonVariants({ size: "lg", className: "h-12 w-full text-base" })}
          >
            See before and after
          </Link>
          <Link
            href={`/revise/${attemptId}`}
            className={buttonVariants({ variant: "outline", className: "h-11 w-full" })}
          >
            Revise again
          </Link>
        </div>
      ) : (
        <Link
          href={`/revise/${attemptId}`}
          className={buttonVariants({ size: "lg", className: "h-12 w-full text-base" })}
        >
          Revise
        </Link>
      )}

      <SaveProgressCard context="feedback" />
    </div>
  );
}

function ScoreDots({ score }: { score: number }) {
  return (
    <span className="flex gap-1" aria-hidden="true">
      {[1, 2, 3, 4, 5].map((n) => (
        <span
          key={n}
          className={cn("size-2 rounded-full", n <= score ? "bg-primary" : "bg-border")}
        />
      ))}
    </span>
  );
}

function SpeakingPace({ words, seconds }: { words: number; seconds: number | null }) {
  const wpm = wordsPerMinute(words, seconds);
  const total = seconds ?? 0;
  const duration = `${Math.floor(total / 60)}:${String(total % 60).padStart(2, "0")}`;
  return (
    <section className="rounded-2xl border bg-card p-5">
      <h2 className="text-sm font-semibold">Speaking pace</h2>
      <p className="mt-2 text-sm">
        {duration} speaking{wpm !== null ? ` · about ${wpm} words a minute` : ""}
      </p>
      <p className="mt-2 text-sm leading-relaxed">{paceMessage(wpm)}</p>
      <p className="mt-2 text-xs text-muted-foreground">
        A guide, not a score. Counting filler words and pauses needs audio analysis, which we
        don&apos;t do yet (browser speech-to-text often leaves out “um” and “uh” anyway).
      </p>
    </section>
  );
}

function YourAnswer({ body }: { body: string }) {
  return (
    <details className="rounded-2xl border bg-card p-5">
      <summary className="cursor-pointer text-sm font-semibold">Your answer</summary>
      <p className="mt-3 whitespace-pre-wrap leading-relaxed text-muted-foreground">{body}</p>
    </details>
  );
}
