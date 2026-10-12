"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { useAuth } from "@/components/auth-provider";
import { RetryState } from "@/components/retry-state";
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
  nextSlug: string | null;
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

export function CompareView({ attemptId }: { attemptId: string }) {
  const auth = useAuth();
  const [state, setState] = useState<State>({ kind: "loading" });

  const load = useCallback(async () => {
    setState({ kind: "loading" });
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

    const [parentRes, parentFeedbackRes, slugsRes, revisionsRes] = await Promise.all([
      supabase.from("attempts").select("body").eq("id", attempt.parent_attempt_id).maybeSingle(),
      supabase
        .from("feedback")
        .select(FEEDBACK_COLUMNS)
        .eq("attempt_id", attempt.parent_attempt_id)
        .maybeSingle(),
      supabase.from("challenges").select("slug").eq("is_published", true).order("slug"),
      supabase
        .from("attempts")
        .select("id", { count: "exact", head: true })
        .not("parent_attempt_id", "is", null),
    ]);
    if (parentRes.error || parentFeedbackRes.error || !parentRes.data) return setState({ kind: "error" });

    const slugs = (slugsRes.data ?? []).map((c) => c.slug as string);
    const index = slugs.indexOf(challenge.slug);
    const nextSlug = slugs.length > 1 ? slugs[(index + 1) % slugs.length] : null;

    setState({
      kind: "ready",
      data: {
        before: { body: parentRes.data.body, feedback: parentFeedbackRes.data as FeedbackRow | null },
        after: { body: attempt.body, feedback: feedbackRes.data as FeedbackRow },
        challenge,
        nextSlug,
        // Asked once, after someone's FIRST revision ever.
        showSurvey: revisionsRes.count === 1 && !readSurveyDone(),
      },
    });
  }, [attemptId]);

  useEffect(() => {
    if (auth.status !== "ready") return;
    const id = setTimeout(load, 0);
    return () => clearTimeout(id);
  }, [auth.status, load]);

  if (auth.status === "error") {
    return <RetryState message="We couldn't start your session. Please try again." onRetry={auth.retry} />;
  }
  if (state.kind === "error") {
    return <RetryState message="We couldn't load your answers. Please try again." onRetry={load} />;
  }
  if (state.kind === "loading") {
    return (
      <div className="space-y-4" aria-busy="true">
        <Skeleton className="h-24 w-full rounded-2xl" />
        <Skeleton className="h-48 w-full rounded-2xl" />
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
      <div className="space-y-4 text-center">
        <p className="text-muted-foreground">{message}</p>
        <Link href={href} className={buttonVariants({ variant: "outline" })}>
          {label}
        </Link>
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
  return (
    <div className="space-y-5">
      <div className="space-y-1">
        <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
          Before and after
        </p>
        <h1 className="text-xl font-semibold leading-snug">{challenge.title}</h1>
        <p className="text-sm text-muted-foreground">For: {challenge.audience}</p>
      </div>

      <section className="rounded-2xl border bg-card p-5">
        <p className="text-lg font-semibold">
          {before.feedback?.band ?? "—"} <span aria-hidden="true">→</span>
          <span className="sr-only">to</span> {after.feedback.band}
        </p>
        <p className="mt-1 text-sm text-muted-foreground">
          Overall {beforeOverall?.toFixed(1) ?? "—"} → {afterOverall.toFixed(1)} out of 5
        </p>
        <p className="mt-3 leading-relaxed">
          {rose
            ? "Your revision is clearer. That's what deliberate practice looks like. Nice work."
            : "Revising is how explanations get better, even when the scores don't move straight away. Keep going."}
        </p>
      </section>

      <section className="grid gap-3 md:grid-cols-2">
        {[
          { label: "Before", side: before },
          { label: "After", side: after },
        ].map(({ label, side }) => (
          <div key={label} className="rounded-2xl border bg-card p-5">
            <h2 className="text-sm font-semibold">{label}</h2>
            <p className="mt-2 whitespace-pre-wrap text-sm leading-relaxed text-muted-foreground">
              {side.body}
            </p>
          </div>
        ))}
      </section>

      <section className="rounded-2xl border bg-card p-5">
        <h2 className="text-sm font-semibold">Score changes</h2>
        <ul className="mt-2 divide-y">
          {METRICS.map((m) => {
            const a = before.feedback?.scores[m];
            const b = after.feedback.scores[m];
            const diff = a === undefined ? 0 : b - a;
            return (
              <li key={m} className="flex items-center justify-between py-2.5 text-sm">
                <span>{m}</span>
                <span className={cn("tabular-nums", diff > 0 && "font-semibold text-primary")}>
                  {a ?? "—"} → {b}
                  {diff > 0 && <span className="sr-only"> (up)</span>}
                </span>
              </li>
            );
          })}
        </ul>
      </section>

      {note && (note.improved.length > 0 || note.not_improved.length > 0) && (
        <section className="grid gap-3 md:grid-cols-2">
          <NoteList title="What improved" items={note.improved} empty="Nothing clear yet." />
          <NoteList title="Still worth work" items={note.not_improved} empty="Nothing major." />
        </section>
      )}

      {data.showSurvey && <RevisionSurvey attemptId={attemptId} />}

      <div className="space-y-2">
        <Link
          href={data.nextSlug ? `/challenge/${data.nextSlug}` : "/challenges"}
          className={buttonVariants({ size: "lg", className: "h-12 w-full text-base" })}
        >
          Next challenge
        </Link>
        <ModelAnswer attemptId={attemptId} />
        <Link
          href={`/revise/${attemptId}`}
          className={buttonVariants({ variant: "ghost", className: "h-11 w-full" })}
        >
          Revise again
        </Link>
      </div>
    </div>
  );
}

function NoteList({ title, items, empty }: { title: string; items: string[]; empty: string }) {
  return (
    <div className="rounded-2xl border bg-card p-5">
      <h2 className="text-sm font-semibold">{title}</h2>
      {items.length === 0 ? (
        <p className="mt-2 text-sm text-muted-foreground">{empty}</p>
      ) : (
        <ul className="mt-2 list-disc space-y-1 pl-5 text-sm leading-relaxed">
          {items.map((item, i) => (
            <li key={i}>{item}</li>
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
      <section className="rounded-2xl border bg-card p-5">
        <h2 className="text-sm font-semibold">One way to explain it</h2>
        <p className="mt-2 whitespace-pre-wrap leading-relaxed">{state.text}</p>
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
        className="h-11 w-full"
        onClick={show}
        disabled={state.kind === "loading"}
      >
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
