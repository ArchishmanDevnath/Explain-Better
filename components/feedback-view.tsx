"use client";

import { Check, ChevronDown, GitCompareArrows, Info, Mic, Quote, Sparkles, Target, Timer } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { AnswerActions, type ActionAttempt } from "@/components/answer-actions";
import { BAND_TONE } from "@/components/band";
import { useAuth } from "@/components/auth-provider";
import { RetryState } from "@/components/retry-state";
import { SaveProgressCard } from "@/components/save-progress-card";
import { FeedbackThumbs } from "@/components/small-forms";
import { buttonVariants } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useCountUp } from "@/components/use-count-up";
import { track, trackAiError } from "@/lib/analytics";
import type { Band } from "@/lib/constants";
import { METRIC_MEANINGS, METRICS } from "@/lib/generated/rubric";
import { guestSessionMessage } from "@/lib/session-messages";
import { paceMessage, wordsPerMinute } from "@/lib/speech";
import { createClient } from "@/lib/supabase/client";
import { FEEDBACK_COLUMNS, type FeedbackRow } from "@/lib/types";
import { cn } from "@/lib/utils";

type AttemptInfo = {
  id: string;
  body: string;
  challenge_id: string;
  parent_attempt_id: string | null;
  input_mode: "text" | "voice" | null;
  speech_seconds: number | null;
  word_count: number;
  challenges: { title: string; slug: string; audience: string } | null;
};

type ViewState =
  | { kind: "loading" }
  | { kind: "waiting" }
  | { kind: "ready"; feedback: FeedbackRow }
  | { kind: "error"; message: string; canRetry: boolean }
  | { kind: "load_error" }
  | { kind: "not_found" };

/** Client-side ceiling: the server gives up after ~45s, so this only catches a stuck connection. */
const CLIENT_TIMEOUT_MS = 70_000;
const SAVED = "Your answer is saved. You can find it under Progress.";

/** Errors where trying again right away cannot help. */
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
  const controller = useRef<AbortController | null>(null);

  const cancelRequest = useCallback(() => {
    controller.current?.abort();
  }, []);

  const requestFeedback = useCallback(async () => {
    if (inFlight.current) return; // guards against double clicks and double effects
    inFlight.current = true;
    setState({ kind: "waiting" });
    const abort = new AbortController();
    controller.current = abort;
    let timedOut = false;
    const timer = setTimeout(() => {
      timedOut = true;
      abort.abort();
    }, CLIENT_TIMEOUT_MS);
    try {
      const res = await fetch("/api/feedback", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ attemptId }),
        signal: abort.signal,
      });
      const json = await res.json().catch(() => ({}));
      if (res.ok && json.feedback) {
        setState({ kind: "ready", feedback: json.feedback as FeedbackRow });
        return;
      }
      trackAiError(json.error, "feedback");
      setState({
        kind: "error",
        message: json.message ?? `Couldn't get feedback. ${SAVED}`,
        canRetry: !NO_RETRY_ERRORS.has(json.error),
      });
    } catch {
      if (abort.signal.aborted && !timedOut) return; // the person chose Edit or Delete
      trackAiError(timedOut ? "timeout" : undefined, "feedback");
      setState({
        kind: "error",
        message: timedOut
          ? `This is taking much longer than it should. ${SAVED}`
          : `We couldn't reach the server. Check your connection. ${SAVED}`,
        canRetry: true,
      });
    } finally {
      clearTimeout(timer);
      inFlight.current = false;
    }
  }, [attemptId]);

  const load = useCallback(async () => {
    setState({ kind: "loading" });
    let attemptRes, feedbackRes;
    try {
      const supabase = createClient();
      [attemptRes, feedbackRes] = await Promise.all([
        supabase
          .from("attempts")
          .select(
            "id, body, challenge_id, parent_attempt_id, input_mode, speech_seconds, word_count, challenges(title, slug, audience)",
          )
          .eq("id", attemptId)
          .maybeSingle(),
        supabase.from("feedback").select(FEEDBACK_COLUMNS).eq("attempt_id", attemptId).maybeSingle(),
      ]);
    } catch {
      return setState({ kind: "load_error" });
    }
    if (attemptRes.error || feedbackRes.error) return setState({ kind: "load_error" });
    if (!attemptRes.data) return setState({ kind: "not_found" });
    setAttempt(attemptRes.data as unknown as AttemptInfo);
    if (feedbackRes.data) setState({ kind: "ready", feedback: feedbackRes.data as FeedbackRow });
    // No feedback yet (new, or an earlier try failed): start it. The server is idempotent.
    else await requestFeedback();
  }, [attemptId, requestFeedback]);

  useEffect(() => {
    if (auth.status !== "ready") return;
    const id = setTimeout(load, 0);
    return () => {
      clearTimeout(id);
      controller.current?.abort();
    };
  }, [auth.status, load]);

  if (auth.status === "error") {
    return (
      <div className="mx-auto max-w-2xl">
        <RetryState message={`${guestSessionMessage(auth.errorCode)} Please try again.`} onRetry={auth.retry} />
      </div>
    );
  }
  if (state.kind === "not_found") {
    return (
      <div className="mx-auto max-w-md animate-rise space-y-5 py-8 text-center">
        <p className="text-muted-foreground">
          We couldn&apos;t find that answer. It may have been deleted, or it belongs to a different browser.
        </p>
        <div className="flex flex-col gap-2 sm:flex-row sm:justify-center">
          <Link href="/" className={buttonVariants({ variant: "outline" })}>
            Go to today&apos;s challenge
          </Link>
          <Link href="/challenges" className={buttonVariants({ variant: "ghost" })}>
            Browse challenges
          </Link>
        </div>
      </div>
    );
  }
  if (state.kind === "load_error") {
    return (
      <div className="mx-auto max-w-2xl">
        <RetryState message="We couldn't load your answer. Please try again." onRetry={load} />
      </div>
    );
  }
  if (state.kind === "loading" || !attempt) {
    return (
      <div className="mx-auto max-w-2xl space-y-4" aria-busy="true">
        <Skeleton className="h-8 w-2/3" />
        <Skeleton className="h-40 w-full rounded-3xl" />
        <Skeleton className="h-24 w-full rounded-2xl" />
      </div>
    );
  }

  const actionAttempt: ActionAttempt = {
    id: attempt.id,
    body: attempt.body,
    parentAttemptId: attempt.parent_attempt_id,
    challengeId: attempt.challenge_id,
    challengeSlug: attempt.challenges?.slug ?? "",
  };

  if (state.kind === "ready") {
    return <FeedbackReport attempt={attempt} feedback={state.feedback} actionAttempt={actionAttempt} />;
  }

  return (
    <div className="mx-auto max-w-2xl space-y-5">
      <Header attempt={attempt} />
      {state.kind === "waiting" ? (
        <WaitingPanel />
      ) : (
        <section className="animate-rise rounded-3xl border bg-card p-6 shadow-soft" role="status">
          <div className="flex gap-3">
            <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-info text-info-foreground">
              <Info aria-hidden="true" className="size-5" />
            </span>
            <p className="pt-2 leading-relaxed">{state.message}</p>
          </div>
        </section>
      )}
      <YourAnswer body={attempt.body} open />
      <AnswerActions
        attempt={actionAttempt}
        mode={state.kind === "waiting" ? "waiting" : "error"}
        showRetry={state.kind === "error" && state.canRetry}
        onRetry={requestFeedback}
        onBeforeLeave={cancelRequest}
      />
    </div>
  );
}

function Header({ attempt }: { attempt: AttemptInfo }) {
  if (!attempt.challenges) return null;
  return (
    <div className="animate-rise space-y-1.5">
      <p className="text-xs font-semibold tracking-[0.14em] text-primary uppercase">Feedback</p>
      <h1 className="font-display text-2xl leading-snug font-semibold tracking-tight sm:text-3xl">
        {attempt.challenges.title}
      </h1>
      <p className="text-sm text-muted-foreground">For: {attempt.challenges.audience}</p>
    </div>
  );
}

const WAITING_MESSAGES = [
  "Reading your explanation…",
  "Checking it against the six skills…",
  "Writing your feedback…",
];

/** Calm progress panel with an elapsed timer. Unmounts as soon as the server answers. */
function WaitingPanel() {
  const [seconds, setSeconds] = useState(0);
  useEffect(() => {
    const started = Date.now();
    const id = setInterval(() => setSeconds(Math.floor((Date.now() - started) / 1000)), 1000);
    return () => clearInterval(id);
  }, []);
  const stage = Math.min(Math.floor(seconds / 5), WAITING_MESSAGES.length - 1);
  const message = WAITING_MESSAGES[stage];

  return (
    <section className="animate-rise rounded-3xl border bg-card p-6 shadow-soft" aria-busy="true" aria-live="polite">
      <div className="flex items-center justify-between gap-3">
        <p className="flex items-center gap-3 font-medium">
          <span className="relative flex size-2.5" aria-hidden="true">
            <span className="absolute inline-flex size-full animate-ping rounded-full bg-primary/60" />
            <span className="relative inline-flex size-2.5 rounded-full bg-primary" />
          </span>
          {message}
        </p>
        <span
          className="flex items-center gap-1 rounded-full bg-secondary px-2.5 py-1 text-xs text-muted-foreground tabular-nums"
          aria-label={`${seconds} seconds`}
        >
          <Timer aria-hidden="true" className="size-3.5" />
          {seconds}s
        </span>
      </div>
      <ol className="mt-4 grid grid-cols-3 gap-1.5" aria-hidden="true">
        {WAITING_MESSAGES.map((m, i) => (
          <li key={m} className="h-1 overflow-hidden rounded-full bg-muted">
            <span
              className={cn(
                "block h-full w-full origin-left rounded-full bg-primary transition-transform duration-500 ease-out motion-reduce:transition-none",
                i <= stage ? "scale-x-100" : "scale-x-0",
              )}
            />
          </li>
        ))}
      </ol>
      <p className="mt-3 text-xs text-muted-foreground">This usually takes 5 to 20 seconds.</p>
      {seconds >= 20 && (
        <p className="animate-fade mt-4 rounded-xl bg-info p-3 text-sm text-info-foreground">
          Taking longer than usual. Your answer is saved, so you can wait, edit it, or try another
          challenge.
        </p>
      )}
      <Skeleton className="mt-5 h-4 w-full" />
      <Skeleton className="mt-2 h-4 w-4/5" />
      <Skeleton className="mt-2 h-4 w-3/5" />
    </section>
  );
}

/** Static ring at the final value (fades in); the number inside counts up. */
function ScoreRing({ overall, band }: { overall: number; band: Band }) {
  const shown = useCountUp(overall);
  const radius = 40;
  const circumference = 2 * Math.PI * radius;
  return (
    <div className="relative size-28 shrink-0" aria-hidden="true">
      <svg viewBox="0 0 100 100" className="size-full -rotate-90">
        <circle cx="50" cy="50" r={radius} fill="none" strokeWidth="8" className="stroke-muted" />
        <circle
          cx="50"
          cy="50"
          r={radius}
          fill="none"
          strokeWidth="8"
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={circumference * (1 - Math.min(overall, 5) / 5)}
          className={cn("animate-fade", BAND_TONE[band].stroke)}
        />
      </svg>
      <span className="absolute inset-0 flex flex-col items-center justify-center">
        <span className="font-display text-3xl font-semibold tabular-nums">{shown.toFixed(1)}</span>
        <span className="text-[11px] text-muted-foreground">out of 5</span>
      </span>
    </div>
  );
}

function FeedbackReport({
  attempt,
  feedback,
  actionAttempt,
}: {
  attempt: AttemptInfo;
  feedback: FeedbackRow;
  actionAttempt: ActionAttempt;
}) {
  const isRevision = Boolean(attempt.parent_attempt_id);
  useEffect(() => {
    track("feedback_viewed", { band: feedback.band, revision: isRevision });
  }, [feedback.id, feedback.band, isRevision]);

  const overall = Number(feedback.overall);
  const tone = BAND_TONE[feedback.band];
  const scoresIndex = 4 + feedback.issues.length;

  return (
    <div className="mx-auto max-w-2xl space-y-5">
      <Header attempt={attempt} />

      {/* 1. Band first, number second */}
      <section className="animate-rise relative overflow-hidden rounded-3xl border bg-card p-6 shadow-lifted sm:p-7" style={{ "--i": 0 } as React.CSSProperties}>
        <div className="flex items-center gap-5">
          <div className="min-w-0 flex-1">
            <p className="text-xs font-medium text-muted-foreground">Overall</p>
            <p className={cn("mt-1 font-display text-3xl leading-tight font-semibold tracking-tight sm:text-4xl", tone.text)}>
              {feedback.band}
            </p>
            <p className="mt-1 text-sm text-muted-foreground">Overall {overall.toFixed(1)} out of 5</p>
          </div>
          <ScoreRing overall={overall} band={feedback.band} />
        </div>
        <p className="mt-5 border-t pt-5 leading-relaxed">{feedback.feedback_text}</p>
      </section>

      {/* 2. One priority fix */}
      <section
        className="animate-rise relative overflow-hidden rounded-3xl border border-primary/25 bg-accent p-6 shadow-soft"
        style={{ "--i": 1 } as React.CSSProperties}
      >
        <span aria-hidden="true" className="absolute inset-y-0 left-0 w-1 bg-primary" />
        <h2 className="flex items-center gap-2 text-sm font-semibold text-accent-foreground">
          <Target aria-hidden="true" className="size-4" />
          Your one priority fix
        </h2>
        <p className="mt-2 text-lg leading-relaxed">{feedback.one_priority_fix}</p>
      </section>

      {/* 3. What worked */}
      {feedback.strengths.length > 0 && (
        <section className="animate-rise rounded-3xl border bg-card p-6 shadow-soft" style={{ "--i": 2 } as React.CSSProperties}>
          <h2 className="flex items-center gap-2 text-sm font-semibold">
            <Sparkles aria-hidden="true" className="size-4 text-primary" />
            What worked
          </h2>
          <ul className="mt-3 space-y-2.5 leading-relaxed">
            {feedback.strengths.map((s, n) => (
              <li key={n} className="flex gap-2.5">
                <Check aria-hidden="true" className="mt-1 size-4 shrink-0 text-success-foreground" />
                <span>{s}</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* 4. Issues with the user's own words */}
      {feedback.issues.length > 0 && (
        <section className="space-y-3">
          <h2 className="animate-rise px-1 text-sm font-semibold" style={{ "--i": 3 } as React.CSSProperties}>
            Worth a second look
          </h2>
          {feedback.issues.map((issue, n) => (
            <div key={n} className="animate-rise rounded-3xl border bg-card p-6 shadow-soft" style={{ "--i": 4 + n } as React.CSSProperties}>
              <p className="inline-flex rounded-full bg-secondary px-2.5 py-1 text-xs text-secondary-foreground">
                {issue.metric}
              </p>
              <blockquote className="mt-3 border-l-2 border-primary/50 pl-4 font-display text-lg leading-relaxed italic">
                <Quote aria-hidden="true" className="mb-1 size-4 text-primary/60" />
                {issue.quote}
              </blockquote>
              <p className="mt-4 leading-relaxed">{issue.problem}</p>
              <p className="mt-3 rounded-xl bg-secondary/70 p-3 leading-relaxed">
                <span className="font-medium">Try: </span>
                {issue.fix}
              </p>
            </div>
          ))}
        </section>
      )}

      {/* 5. Six metric scores */}
      <section className="animate-rise rounded-3xl border bg-card p-6 shadow-soft" style={{ "--i": scoresIndex } as React.CSSProperties}>
        <h2 className="text-sm font-semibold">Scores</h2>
        <ul className="mt-2 divide-y">
          {METRICS.map((metric, n) => (
            <li key={metric} className="py-3.5">
              <details className="group">
                <summary className="cursor-pointer list-none rounded-lg focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none [&::-webkit-details-marker]:hidden">
                  <span className="flex items-center justify-between gap-3">
                    <span className="flex items-center gap-1.5 font-medium">
                      {metric}
                      <ChevronDown
                        aria-hidden="true"
                        className="size-4 text-muted-foreground transition-transform duration-200 group-open:rotate-180 motion-reduce:transition-none"
                      />
                    </span>
                    <span className="text-sm text-muted-foreground tabular-nums">{feedback.scores[metric]}/5</span>
                  </span>
                  <span className="mt-2 block h-2 overflow-hidden rounded-full bg-muted" aria-hidden="true">
                    <span
                      className="animate-fill block h-full rounded-full bg-primary"
                      style={{ width: `${(feedback.scores[metric] / 5) * 100}%`, "--i": n } as React.CSSProperties}
                    />
                  </span>
                </summary>
                <p className="mt-2 text-sm text-muted-foreground group-open:hidden">
                  {feedback.justifications?.[metric]}
                </p>
                <div className="mt-3 hidden space-y-2 text-sm group-open:block">
                  <p>{feedback.justifications?.[metric]}</p>
                  <p className="rounded-xl bg-secondary p-3 text-muted-foreground">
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

      {attempt.input_mode === "voice" && (
        <SpeakingPace words={attempt.word_count} seconds={attempt.speech_seconds} />
      )}

      <FeedbackThumbs attemptId={attempt.id} initial={feedback.helpful ?? null} />

      <YourAnswer body={attempt.body} />

      {/* 6. Revise and other actions */}
      {isRevision && (
        <Link
          href={`/compare/${attempt.id}`}
          className={buttonVariants({ variant: "outline", className: "h-12 w-full" })}
        >
          <GitCompareArrows aria-hidden="true" />
          See before and after
        </Link>
      )}
      <AnswerActions attempt={actionAttempt} mode="ready" />

      <SaveProgressCard context="feedback" />
    </div>
  );
}

function SpeakingPace({ words, seconds }: { words: number; seconds: number | null }) {
  const wpm = wordsPerMinute(words, seconds);
  const total = seconds ?? 0;
  const duration = `${Math.floor(total / 60)}:${String(total % 60).padStart(2, "0")}`;
  return (
    <section className="rounded-3xl border bg-card p-6 shadow-soft">
      <h2 className="flex items-center gap-2 text-sm font-semibold">
        <Mic aria-hidden="true" className="size-4 text-primary" />
        Speaking pace
      </h2>
      <p className="mt-3 flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <span className="font-display text-2xl font-semibold tabular-nums">{duration}</span>
        <span className="text-sm text-muted-foreground">
          speaking{wpm !== null ? ` · about ${wpm} words a minute` : ""}
        </span>
      </p>
      <p className="mt-2 text-sm leading-relaxed">{paceMessage(wpm)}</p>
      <p className="mt-3 text-xs text-muted-foreground">
        A guide, not a score. Counting filler words and pauses needs audio analysis, which we
        don&apos;t do yet (browser speech-to-text often leaves out “um” and “uh” anyway).
      </p>
    </section>
  );
}

function YourAnswer({ body, open = false }: { body: string; open?: boolean }) {
  return (
    <details className="group rounded-3xl border bg-card shadow-soft" open={open}>
      <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-2 rounded-3xl px-6 py-3 text-sm font-semibold focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none [&::-webkit-details-marker]:hidden">
        Your answer
        <ChevronDown
          aria-hidden="true"
          className="size-4 text-muted-foreground transition-transform duration-200 group-open:rotate-180 motion-reduce:transition-none"
        />
      </summary>
      <p className="px-6 pb-6 leading-relaxed whitespace-pre-wrap text-muted-foreground">{body}</p>
    </details>
  );
}
