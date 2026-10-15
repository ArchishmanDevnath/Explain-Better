"use client";

import { ArrowRight, ArrowUp, Check, Minus, PenLine, Sparkles, TrendingUp } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { useAuth } from "@/components/auth-provider";
import { RetryState } from "@/components/retry-state";
import { TryAnotherButton } from "@/components/answer-actions";
import { BandChip } from "@/components/band";
import { RevisionSurvey } from "@/components/small-forms";
import { Button, buttonVariants } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { track, trackAiError } from "@/lib/analytics";
import { METRICS } from "@/lib/generated/rubric";
import { createClient } from "@/lib/supabase/client";
import { FEEDBACK_COLUMNS, type FeedbackRow } from "@/lib/types";
import { cn } from "@/lib/utils";

type Side = { body: string; feedback: FeedbackRow | null };
type Data = {
  before: Side;
  after: Side & { feedback: FeedbackRow };
  challenge: { slug: string; title: string; audience: string };
  showSurvey: boolean;
};

type State =
  | { kind: "loading" }
  | { kind: "error" }
  | { kind: "not_found" }
  | { kind: "no_parent" }
  | { kind: "needs_feedback" }
  | { kind: "ready"; data: Data };

function readSurveyDone(): boolean {
  try {
    return localStorage.getItem("eb:revision-survey-done") === "1";
  } catch {
    return false;
  }
}

/** Loads both versions. Throws only if the client itself fails (e.g. offline). */
async function loadInto(attemptId: string, setState: (s: State) => void) {
  const supabase = createClient();
  const [attemptRes, feedbackRes] = await Promise.all([
    supabase
      .from("attempts")
      .select("id, body, parent_attempt_id, challenges(slug, title, audience)")
      .eq("id", attemptId)
      .maybeSingle(),
    supabase.from("feedback").select(FEEDBACK_COLUMNS).eq("attempt_id", attemptId).maybeSingle(),
  ]);
  if (attemptRes.error || feedbackRes.error) return setState({ kind: "error" });
  const attempt = attemptRes.data;
  const challenge = attempt?.challenges as unknown as Data["challenge"] | null;
  if (!attempt || !challenge) return setState({ kind: "not_found" });
  if (!attempt.parent_attempt_id) return setState({ kind: "no_parent" });
  if (!feedbackRes.data) return setState({ kind: "needs_feedback" });

  const [parentRes, parentFeedbackRes, revisionsRes] = await Promise.all([
    supabase.from("attempts").select("body").eq("id", attempt.parent_attempt_id).maybeSingle(),
    supabase
      .from("feedback")
      .select(FEEDBACK_COLUMNS)
      .eq("attempt_id", attempt.parent_attempt_id)
      .maybeSingle(),
    supabase
      .from("attempts")
      .select("id", { count: "exact", head: true })
      .not("parent_attempt_id", "is", null),
  ]);
  if (parentRes.error || parentFeedbackRes.error || !parentRes.data) return setState({ kind: "error" });

  setState({
    kind: "ready",
    data: {
      before: { body: parentRes.data.body, feedback: parentFeedbackRes.data as FeedbackRow | null },
      after: { body: attempt.body, feedback: feedbackRes.data as FeedbackRow },
      challenge,
      // Asked once, after someone's FIRST revision ever.
      showSurvey: revisionsRes.count === 1 && !readSurveyDone(),
    },
  });
}

export function CompareView({ attemptId }: { attemptId: string }) {
  const auth = useAuth();
  const [state, setState] = useState<State>({ kind: "loading" });

  const load = useCallback(async () => {
    setState({ kind: "loading" });
    try {
      await loadInto(attemptId, setState);
    } catch {
      setState({ kind: "error" });
    }
  }, [attemptId]);

  useEffect(() => {
    if (auth.status !== "ready") return;
    const id = setTimeout(load, 0);
    return () => clearTimeout(id);
  }, [auth.status, load]);

  if (auth.status === "error") {
    return (
      <div className="mx-auto max-w-2xl">
        <RetryState message="We couldn't start your session. Please try again." onRetry={auth.retry} />
      </div>
    );
  }
  if (state.kind === "error") {
    return (
      <div className="mx-auto max-w-2xl">
        <RetryState message="We couldn't load your answers. Please try again." onRetry={load} />
      </div>
    );
  }
  if (state.kind === "loading") {
    return (
      <div className="mx-auto max-w-3xl space-y-4" aria-busy="true">
        <Skeleton className="h-8 w-1/2" />
        <Skeleton className="h-28 w-full rounded-3xl" />
        <div className="grid gap-4 md:grid-cols-2">
          <Skeleton className="h-48 w-full rounded-3xl" />
          <Skeleton className="h-48 w-full rounded-3xl" />
        </div>
      </div>
    );
  }
  if (state.kind !== "ready") {
    const message =
      state.kind === "no_parent"
        ? "This is a first version, so there's nothing to compare yet. Revise it first."
        : state.kind === "needs_feedback"
          ? "Your revision needs feedback before we can compare."
          : "We couldn't find that answer.";
    const href =
      state.kind === "no_parent"
        ? `/revise/${attemptId}`
        : state.kind === "needs_feedback"
          ? `/feedback/${attemptId}`
          : "/";
    const label =
      state.kind === "no_parent" ? "Revise" : state.kind === "needs_feedback" ? "Get feedback" : "Home";
    return (
      <div className="mx-auto max-w-md animate-rise space-y-5 py-8 text-center">
        <p className="text-muted-foreground">{message}</p>
        <div className="flex flex-col gap-2 sm:flex-row sm:justify-center">
          <Link href={href} className={buttonVariants({ variant: "outline" })}>
            {label}
          </Link>
          <Link href="/challenges" className={buttonVariants({ variant: "ghost" })}>
            Browse challenges
          </Link>
        </div>
      </div>
    );
  }

  return <CompareReport data={state.data} attemptId={attemptId} />;
}

function CompareReport({ data, attemptId }: { data: Data; attemptId: string }) {
  const { before, after, challenge } = data;
  const beforeOverall = before.feedback ? Number(before.feedback.overall) : null;
  const afterOverall = Number(after.feedback.overall);
  const rose = beforeOverall !== null && afterOverall > beforeOverall;

  useEffect(() => {
    track("compare_viewed", { rose });
  }, [rose]);

  const note = after.feedback.revision_note;
  const delta = beforeOverall === null ? null : afterOverall - beforeOverall;
  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <div className="animate-rise space-y-1.5">
        <p className="text-xs font-semibold tracking-[0.14em] text-primary uppercase">Before and after</p>
        <h1 className="font-display text-2xl leading-snug font-semibold tracking-tight sm:text-3xl">
          {challenge.title}
        </h1>
        <p className="text-sm text-muted-foreground">For: {challenge.audience}</p>
      </div>

      <section
        className="animate-rise rounded-3xl border bg-card p-6 shadow-lifted sm:p-7"
        style={{ "--i": 1 } as React.CSSProperties}
      >
        <p className="flex flex-wrap items-center gap-2 text-lg font-semibold">
          {before.feedback ? <BandChip band={before.feedback.band} className="text-sm" /> : <span>—</span>}
          <ArrowRight aria-hidden="true" className="size-4 text-muted-foreground" />
          <span className="sr-only">to</span>
          <BandChip band={after.feedback.band} className="text-sm" />
        </p>
        <p className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1">
          <span className="font-display text-3xl font-semibold tabular-nums">
            {beforeOverall?.toFixed(1) ?? "—"} → {afterOverall.toFixed(1)}
          </span>
          <span className="text-sm text-muted-foreground">out of 5</span>
          {delta !== null && <DeltaChip diff={delta} decimals={1} />}
        </p>
        <p className="mt-4 flex gap-2 leading-relaxed">
          {rose && <TrendingUp aria-hidden="true" className="mt-1 size-4 shrink-0 text-success-foreground" />}
          {rose
            ? "Your revision is clearer. That's what deliberate practice looks like. Nice work."
            : "Revising is how explanations get better, even when the scores don't move straight away. Keep going."}
        </p>
      </section>

      <section className="grid gap-4 md:grid-cols-2">
        {[
          { label: "Before", side: before },
          { label: "After", side: after },
        ].map(({ label, side }, n) => (
          <div
            key={label}
            className={cn(
              "animate-rise rounded-3xl border bg-card p-6 shadow-soft",
              label === "After" && "border-primary/30",
            )}
            style={{ "--i": 2 + n } as React.CSSProperties}
          >
            <h2 className="flex items-center justify-between gap-2 text-sm font-semibold">
              {label}
              {side.feedback && <BandChip band={side.feedback.band} />}
            </h2>
            <p className="mt-3 text-sm leading-relaxed whitespace-pre-wrap text-muted-foreground">{side.body}</p>
          </div>
        ))}
      </section>

      <section
        className="animate-rise rounded-3xl border bg-card p-6 shadow-soft"
        style={{ "--i": 4 } as React.CSSProperties}
      >
        <h2 className="text-sm font-semibold">Score changes</h2>
        <ul className="mt-2 divide-y">
          {METRICS.map((m) => {
            const a = before.feedback?.scores[m];
            const b = after.feedback.scores[m];
            const diff = a === undefined ? 0 : b - a;
            return (
              <li key={m} className="flex items-center justify-between gap-3 py-3 text-sm">
                <span>{m}</span>
                <span className="flex shrink-0 items-center gap-2">
                  <span className={cn("tabular-nums", diff > 0 && "font-semibold text-primary")}>
                    {a ?? "—"} → {b}
                    {diff > 0 && <span className="sr-only"> (up)</span>}
                  </span>
                  {a !== undefined && <DeltaChip diff={diff} />}
                </span>
              </li>
            );
          })}
        </ul>
      </section>

      {note && (note.improved.length > 0 || note.not_improved.length > 0) && (
        <section className="grid gap-4 md:grid-cols-2">
          <NoteList title="What improved" items={note.improved} empty="Nothing clear yet." tone="good" />
          <NoteList title="Still worth work" items={note.not_improved} empty="Nothing major." tone="next" />
        </section>
      )}

      {data.showSurvey && <RevisionSurvey attemptId={attemptId} />}

      <div className="space-y-2">
        <TryAnotherButton currentSlug={challenge.slug} primary />
        <ModelAnswer attemptId={attemptId} />
        <Link
          href={`/revise/${attemptId}`}
          className={buttonVariants({ variant: "ghost", className: "h-12 w-full" })}
        >
          <PenLine aria-hidden="true" />
          Revise again
        </Link>
      </div>
    </div>
  );
}

/** Small change marker. Never red: a drop shows as neutral. */
function DeltaChip({ diff, decimals = 0 }: { diff: number; decimals?: number }) {
  const up = diff > 0;
  return (
    <span
      aria-hidden="true"
      className={cn(
        "inline-flex items-center gap-0.5 rounded-full px-2 py-0.5 text-xs font-medium tabular-nums",
        up ? "bg-success text-success-foreground" : "bg-secondary text-muted-foreground",
      )}
    >
      {up ? <ArrowUp className="size-3" /> : <Minus className="size-3" />}
      {up ? `+${diff.toFixed(decimals)}` : diff === 0 ? "same" : diff.toFixed(decimals)}
    </span>
  );
}

function NoteList({
  title,
  items,
  empty,
  tone,
}: {
  title: string;
  items: string[];
  empty: string;
  tone: "good" | "next";
}) {
  const Icon = tone === "good" ? Check : ArrowRight;
  return (
    <div className="rounded-3xl border bg-card p-6 shadow-soft">
      <h2 className="text-sm font-semibold">{title}</h2>
      {items.length === 0 ? (
        <p className="mt-2 text-sm text-muted-foreground">{empty}</p>
      ) : (
        <ul className="mt-3 space-y-2 text-sm leading-relaxed">
          {items.map((item, i) => (
            <li key={i} className="flex gap-2">
              <Icon
                aria-hidden="true"
                className={cn("mt-0.5 size-4 shrink-0", tone === "good" ? "text-success-foreground" : "text-primary")}
              />
              <span>{item}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function ModelAnswer({ attemptId }: { attemptId: string }) {
  const [state, setState] = useState<
    { kind: "idle" } | { kind: "loading" } | { kind: "shown"; text: string } | { kind: "error"; message: string }
  >({ kind: "idle" });

  async function show() {
    setState({ kind: "loading" });
    try {
      const res = await fetch("/api/model-answer", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ attemptId }),
      });
      const json = await res.json().catch(() => ({}));
      if (res.ok && json.modelAnswer) {
        track("model_answer_viewed");
        setState({ kind: "shown", text: json.modelAnswer });
      } else {
        trackAiError(json.error, "model_answer");
        setState({ kind: "error", message: json.message ?? "Couldn't load the model answer." });
      }
    } catch {
      setState({ kind: "error", message: "Couldn't load the model answer. Please try again." });
    }
  }

  if (state.kind === "shown") {
    return (
      <section className="animate-rise rounded-3xl border bg-card p-6 shadow-soft">
        <h2 className="flex items-center gap-2 text-sm font-semibold">
          <Sparkles aria-hidden="true" className="size-4 text-primary" />
          One way to explain it
        </h2>
        <p className="mt-3 leading-relaxed whitespace-pre-wrap">{state.text}</p>
        <p className="mt-3 text-xs text-muted-foreground">
          Written by AI as one possible approach, not the only right answer.
        </p>
      </section>
    );
  }
  return (
    <div className="space-y-2">
      <Button
        variant="outline"
        className="h-12 w-full"
        onClick={show}
        disabled={state.kind === "loading"}
      >
        <Sparkles aria-hidden="true" />
        {state.kind === "loading" ? "Writing an example… (5 to 15 seconds)" : "Show model answer"}
      </Button>
      {state.kind === "error" && (
        <p className="text-center text-sm text-muted-foreground" role="status">
          {state.message}
        </p>
      )}
    </div>
  );
}
