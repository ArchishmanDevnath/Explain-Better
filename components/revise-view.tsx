"use client";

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
    const supabase = createClient();
    const [attemptRes, feedbackRes] = await Promise.all([
      supabase
        .from("attempts")
        .select(`id, body, challenges(${CHALLENGE_COLUMNS})`)
        .eq("id", attemptId)
        .maybeSingle(),
      supabase.from("feedback").select("one_priority_fix").eq("attempt_id", attemptId).maybeSingle(),
    ]);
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
    return <RetryState message="We couldn't start your session. Please try again." onRetry={auth.retry} />;
  }
  if (state.kind === "error") {
    return <RetryState message="We couldn't load your answer. Please try again." onRetry={load} />;
  }
  if (state.kind === "not_found") {
    return (
      <div className="space-y-4 text-center">
        <p className="text-muted-foreground">We couldn&apos;t find that answer.</p>
        <Link href="/" className={buttonVariants({ variant: "outline" })}>
          Go to today&apos;s challenge
        </Link>
      </div>
    );
  }
  if (state.kind === "loading") {
    return (
      <div className="space-y-4" aria-busy="true">
        <Skeleton className="h-20 w-full rounded-2xl" />
        <Skeleton className="h-60 w-full rounded-2xl" />
      </div>
    );
  }

  const { challenge, body, priorityFix } = state.data;
  return (
    <div className="space-y-5">
      <div className="space-y-1">
        <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">Revise</p>
        <h1 className="text-xl font-semibold leading-snug">{challenge.title}</h1>
        <p className="text-sm text-muted-foreground">For: {challenge.audience}</p>
      </div>

      {priorityFix ? (
        <section
          className="sticky top-2 z-10 rounded-2xl border border-primary/30 bg-accent p-4 shadow-sm"
          aria-label="Your priority fix"
        >
          <h2 className="text-sm font-semibold text-accent-foreground">Focus on this</h2>
          <p className="mt-1 text-sm leading-relaxed">{priorityFix}</p>
        </section>
      ) : (
        <p className="rounded-xl bg-secondary p-3 text-sm">
          Tip: get feedback first so you know what to focus on.{" "}
          <Link href={`/feedback/${attemptId}`} className="underline underline-offset-4">
            See feedback
          </Link>
        </p>
      )}

      <details className="rounded-2xl border bg-card p-4">
        <summary className="cursor-pointer text-sm font-medium">The challenge</summary>
        <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{challenge.prompt}</p>
      </details>

      <p className="text-sm text-muted-foreground">
        Your earlier answer is below. Change as much or as little as you like.
      </p>
      <Writer challenge={challenge} parentAttemptId={attemptId} initialBody={body} />
    </div>
  );
}
