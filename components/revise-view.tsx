"use client";

import { ChevronDown, Target } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { useAuth } from "@/components/auth-provider";
import { RetryState } from "@/components/retry-state";
import { buttonVariants } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Writer } from "@/components/writer";
import { createClient } from "@/lib/supabase/client";
import { CHALLENGE_COLUMNS, type Challenge } from "@/lib/types";

type Loaded = {
  body: string;
  challenge: Challenge;
  priorityFix: string | null;
};

type State =
  | { kind: "loading" }
  | { kind: "error" }
  | { kind: "not_found" }
  | { kind: "ready"; data: Loaded };

export function ReviseView({ attemptId }: { attemptId: string }) {
  const auth = useAuth();
  const [state, setState] = useState<State>({ kind: "loading" });

  const load = useCallback(async () => {
    setState({ kind: "loading" });
    let attemptRes, feedbackRes;
    try {
      const supabase = createClient();
      [attemptRes, feedbackRes] = await Promise.all([
        supabase
          .from("attempts")
          .select(`id, body, challenges(${CHALLENGE_COLUMNS})`)
          .eq("id", attemptId)
          .maybeSingle(),
        supabase.from("feedback").select("one_priority_fix").eq("attempt_id", attemptId).maybeSingle(),
      ]);
    } catch {
      return setState({ kind: "error" });
    }
    if (attemptRes.error || feedbackRes.error) return setState({ kind: "error" });
    const challenge = attemptRes.data?.challenges as unknown as Challenge | null;
    if (!attemptRes.data || !challenge) return setState({ kind: "not_found" });
    setState({
      kind: "ready",
      data: {
        body: attemptRes.data.body,
        challenge,
        priorityFix: feedbackRes.data?.one_priority_fix ?? null,
      },
    });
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
        <RetryState message="We couldn't load your answer. Please try again." onRetry={load} />
      </div>
    );
  }
  if (state.kind === "not_found") {
    return (
      <div className="mx-auto max-w-md animate-rise space-y-5 py-8 text-center">
        <p className="text-muted-foreground">We couldn&apos;t find that answer.</p>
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
  if (state.kind === "loading") {
    return (
      <div className="mx-auto max-w-2xl space-y-4" aria-busy="true">
        <Skeleton className="h-8 w-1/2" />
        <Skeleton className="h-20 w-full rounded-3xl" />
        <Skeleton className="h-64 w-full rounded-3xl" />
      </div>
    );
  }

  const { challenge, body, priorityFix } = state.data;
  return (
    <div className="mx-auto max-w-2xl space-y-5">
      <div className="animate-rise space-y-1.5">
        <p className="text-xs font-semibold tracking-[0.14em] text-primary uppercase">Revise</p>
        <h1 className="font-display text-2xl leading-snug font-semibold tracking-tight sm:text-3xl">
          {challenge.title}
        </h1>
        <p className="text-sm text-muted-foreground">For: {challenge.audience}</p>
      </div>

      {priorityFix ? (
        <section
          className="animate-rise sticky top-20 z-10 overflow-hidden rounded-2xl border border-primary/25 bg-accent/95 p-4 pl-5 shadow-lifted backdrop-blur-md"
          style={{ "--i": 1 } as React.CSSProperties}
          aria-label="Your priority fix"
        >
          <span aria-hidden="true" className="absolute inset-y-0 left-0 w-1 bg-primary" />
          <h2 className="flex items-center gap-2 text-sm font-semibold text-accent-foreground">
            <Target aria-hidden="true" className="size-4" />
            Focus on this
          </h2>
          <p className="mt-1 text-sm leading-relaxed">{priorityFix}</p>
        </section>
      ) : (
        <p className="rounded-2xl bg-info p-4 text-sm text-info-foreground">
          Tip: get feedback first so you know what to focus on.{" "}
          <Link href={`/feedback/${attemptId}`} className="font-medium underline underline-offset-4">
            See feedback
          </Link>
        </p>
      )}

      <details className="group rounded-2xl border bg-card shadow-soft">
        <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-2 rounded-2xl px-4 text-sm font-medium focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none [&::-webkit-details-marker]:hidden">
          The challenge
          <ChevronDown
            aria-hidden="true"
            className="size-4 text-muted-foreground transition-transform duration-200 group-open:rotate-180 motion-reduce:transition-none"
          />
        </summary>
        <p className="px-4 pb-4 text-sm leading-relaxed whitespace-pre-line text-muted-foreground">{challenge.prompt}</p>
      </details>

      <p className="text-sm text-muted-foreground">
        Your earlier answer is below. Change as much or as little as you like.
      </p>
      <Writer challenge={challenge} parentAttemptId={attemptId} initialBody={body} />
    </div>
  );
}
