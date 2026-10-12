"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { useAuth } from "@/components/auth-provider";
import { RetryState } from "@/components/retry-state";
import { SaveProgressCard } from "@/components/save-progress-card";
import { DeleteAccount, ProWaitlist } from "@/components/small-forms";
import { buttonVariants } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { track } from "@/lib/analytics";
import { APP_TIMEZONE, type Band } from "@/lib/constants";
import { METRICS, type MetricName } from "@/lib/generated/rubric";
import { averagePerMetric, streakDays } from "@/lib/progress";
import { guestSessionMessage } from "@/lib/session-messages";
import { createClient } from "@/lib/supabase/client";
import { cn } from "@/lib/utils";

type Row = {
  id: string;
  created_at: string;
  parent_attempt_id: string | null;
  challenges: { title: string } | null;
  feedback:
    | { band: Band; overall: number; scores: Record<MetricName, number> }
    | { band: Band; overall: number; scores: Record<MetricName, number> }[]
    | null;
};

type Item = {
  id: string;
  createdAt: string;
  title: string;
  isRevision: boolean;
  feedback: { band: Band; overall: number; scores: Record<MetricName, number> } | null;
};

const dateFormat = new Intl.DateTimeFormat("en-IN", {
  timeZone: APP_TIMEZONE,
  day: "numeric",
  month: "short",
});

export function ProgressView() {
  const auth = useAuth();
  const [items, setItems] = useState<Item[] | null>(null);
  const [error, setError] = useState(false);

  const load = useCallback(async () => {
    setError(false);
    const { data, error: dbError } = await createClient()
      .from("attempts")
      .select("id, created_at, parent_attempt_id, challenges(title), feedback(band, overall, scores)")
      .order("created_at", { ascending: false })
      .limit(200);
    if (dbError) {
      if (process.env.NODE_ENV === "development") {
        console.error("[progress] query failed:", dbError.code, dbError.message);
      }
      return setError(true);
    }
    setItems(
      (data as unknown as Row[]).map((r) => ({
        id: r.id,
        createdAt: r.created_at,
        title: r.challenges?.title ?? "Challenge",
        isRevision: Boolean(r.parent_attempt_id),
        feedback: (Array.isArray(r.feedback) ? r.feedback[0] : r.feedback) ?? null,
      })),
    );
  }, []);

  useEffect(() => {
    if (auth.status !== "ready") return;
    const id = setTimeout(load, 0);
    return () => clearTimeout(id);
  }, [auth.status, load]);

  // Arrived from an email link.
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get("welcome") === "1") track("signup_completed");
  }, []);

  if (auth.status === "error") {
    return <RetryState message={`${guestSessionMessage(auth.errorCode)} Please try again.`} onRetry={auth.retry} />;
  }
  if (error) {
    return <RetryState message="We couldn't load your answers. Please try again." onRetry={load} />;
  }
  if (auth.status === "loading") {
    return <p className="text-sm text-muted-foreground" role="status">Starting your guest session…</p>;
  }
  if (items === null) {
    return (
      <div className="space-y-4" aria-busy="true">
        <Skeleton className="h-8 w-40" />
        <Skeleton className="h-32 w-full rounded-2xl" />
        <Skeleton className="h-48 w-full rounded-2xl" />
      </div>
    );
  }

  const scored = items.filter((i) => i.feedback);
  const averages = averagePerMetric(scored.map((i) => i.feedback!.scores));
  const streak = streakDays(items.map((i) => i.createdAt));
  const trend = scored.slice(0, 10).reverse();

  return (
    <div className="space-y-5">
      <h1 className="text-2xl font-semibold tracking-tight">Your progress</h1>

      {items.length === 0 ? (
        <div className="space-y-4 rounded-2xl border bg-card p-6 text-center">
          <p className="text-muted-foreground">
            Nothing here yet. Write your first explanation and your progress will show up here.
          </p>
          <Link href="/" className={buttonVariants({ size: "lg", className: "h-12 w-full text-base" })}>
            Start
          </Link>
        </div>
      ) : (
        <>
          <section className="grid grid-cols-2 gap-3">
            <Stat label="Day streak" value={String(streak)} />
            <Stat label="Answers written" value={String(items.length)} />
          </section>

          {trend.length > 1 && (
            <section className="rounded-2xl border bg-card p-5">
              <h2 className="text-sm font-semibold">Last {trend.length} scores</h2>
              <div className="mt-4 flex h-24 items-end gap-1.5" role="img" aria-label={`Overall scores, oldest to newest: ${trend.map((t) => Number(t.feedback!.overall).toFixed(1)).join(", ")}`}>
                {trend.map((t) => (
                  <div
                    key={t.id}
                    className="flex-1 rounded-t bg-primary/70"
                    style={{ height: `${Math.max(6, (Number(t.feedback!.overall) / 5) * 100)}%` }}
                  />
                ))}
              </div>
              <p className="mt-2 text-xs text-muted-foreground">Oldest on the left, newest on the right. Out of 5.</p>
            </section>
          )}

          {scored.length > 0 && (
            <section className="rounded-2xl border bg-card p-5">
              <h2 className="text-sm font-semibold">Average by skill</h2>
              <ul className="mt-3 space-y-2.5">
                {METRICS.map((m) => (
                  <li key={m} className="text-sm">
                    <div className="flex justify-between">
                      <span>{m}</span>
                      <span className="tabular-nums text-muted-foreground">{averages[m]?.toFixed(1) ?? "—"}</span>
                    </div>
                    <div className="mt-1 h-2 rounded-full bg-secondary" aria-hidden="true">
                      <div
                        className="h-2 rounded-full bg-primary"
                        style={{ width: `${((averages[m] ?? 0) / 5) * 100}%` }}
                      />
                    </div>
                  </li>
                ))}
              </ul>
            </section>
          )}

          <section className="rounded-2xl border bg-card p-5">
            <h2 className="text-sm font-semibold">Your answers</h2>
            <ul className="mt-2 divide-y">
              {items.map((item) => (
                <li key={item.id}>
                  <Link
                    href={`/feedback/${item.id}`}
                    className="flex items-center justify-between gap-3 rounded py-3 hover:bg-accent/30 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                  >
                    <span className="min-w-0">
                      <span className="block truncate text-sm font-medium">{item.title}</span>
                      <span className="text-xs text-muted-foreground">
                        {dateFormat.format(new Date(item.createdAt))}
                        {item.isRevision ? " · revision" : ""}
                      </span>
                    </span>
                    <span
                      className={cn(
                        "shrink-0 rounded-full px-2.5 py-1 text-xs",
                        item.feedback ? "bg-secondary" : "text-muted-foreground",
                      )}
                    >
                      {item.feedback ? item.feedback.band : "No feedback yet"}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        </>
      )}

      <SaveProgressCard context="progress" dismissible={false} />
      <ProWaitlist />
      <div className="pt-2">
        <DeleteAccount />
      </div>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-2xl border bg-card p-4">
      <p className="text-2xl font-semibold tabular-nums">{value}</p>
      <p className="text-xs text-muted-foreground">{label}</p>
    </div>
  );
}
