"use client";

import { ChevronRight, Flame, PenLine, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { useAuth } from "@/components/auth-provider";
import { BandChip } from "@/components/band";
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
    let res;
    try {
      res = await createClient()
        .from("attempts")
        .select("id, created_at, parent_attempt_id, challenges(title), feedback(band, overall, scores)")
        .order("created_at", { ascending: false })
        .limit(200);
    } catch {
      return setError(true);
    }
    const { data, error: dbError } = res;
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
    return (
      <div className="mx-auto max-w-3xl">
        <RetryState message={`${guestSessionMessage(auth.errorCode)} Please try again.`} onRetry={auth.retry} />
      </div>
    );
  }
  if (error) {
    return (
      <div className="mx-auto max-w-3xl">
        <RetryState message="We couldn't load your answers. Please try again." onRetry={load} />
      </div>
    );
  }
  if (auth.status === "loading") {
    return (
      <div className="mx-auto max-w-3xl space-y-4">
        <p className="text-sm text-muted-foreground" role="status">
          Starting your guest session…
        </p>
        <Skeleton className="h-32 w-full rounded-3xl" />
      </div>
    );
  }
  if (items === null) {
    return (
      <div className="mx-auto max-w-3xl space-y-4" aria-busy="true">
        <Skeleton className="h-9 w-48" />
        <div className="grid grid-cols-2 gap-4">
          <Skeleton className="h-24 w-full rounded-3xl" />
          <Skeleton className="h-24 w-full rounded-3xl" />
        </div>
        <Skeleton className="h-48 w-full rounded-3xl" />
      </div>
    );
  }

  const scored = items.filter((i) => i.feedback);
  const averages = averagePerMetric(scored.map((i) => i.feedback!.scores));
  const streak = streakDays(items.map((i) => i.createdAt));
  const trend = scored.slice(0, 10).reverse();

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <h1 className="animate-rise font-display text-3xl font-semibold tracking-tight sm:text-4xl">Your progress</h1>

      {items.length === 0 ? (
        <div className="animate-rise space-y-5 rounded-3xl border border-dashed bg-card p-8 text-center">
          <span className="mx-auto flex size-12 items-center justify-center rounded-2xl bg-accent text-accent-foreground">
            <PenLine aria-hidden="true" className="size-6" />
          </span>
          <p className="text-muted-foreground">
            Nothing here yet. Write your first explanation and your progress will show up here.
          </p>
          <Link href="/" className={buttonVariants({ size: "lg", className: "h-12 w-full text-base sm:w-auto sm:px-10" })}>
            Start
          </Link>
        </div>
      ) : (
        <>
          <section className="grid grid-cols-2 gap-4">
            <Stat label="Day streak" value={String(streak)} icon={Flame} index={1} />
            <Stat label="Answers written" value={String(items.length)} icon={PenLine} index={2} />
          </section>

          {trend.length > 1 && (
            <section
              className="animate-rise rounded-3xl border bg-card p-6 shadow-soft"
              style={{ "--i": 3 } as React.CSSProperties}
            >
              <h2 className="text-sm font-semibold">Last {trend.length} scores</h2>
              <div className="relative mt-5">
                <div className="pointer-events-none absolute inset-0 flex flex-col justify-between" aria-hidden="true">
                  {[5, 2.5, 0].map((v) => (
                    <div key={v} className="flex items-center gap-2">
                      <span className="w-6 text-right text-[10px] text-muted-foreground tabular-nums">{v}</span>
                      <span className="h-px flex-1 border-t border-dashed" />
                    </div>
                  ))}
                </div>
                <div
                  className="ml-8 flex h-32 items-end gap-1.5 sm:gap-2.5"
                  role="img"
                  aria-label={`Overall scores, oldest to newest: ${trend.map((t) => Number(t.feedback!.overall).toFixed(1)).join(", ")}`}
                >
                  {trend.map((t, n) => (
                    <div
                      key={t.id}
                      className="animate-grow flex-1 rounded-t-md bg-gradient-to-t from-primary/70 to-primary"
                      style={
                        {
                          height: `${Math.max(6, (Number(t.feedback!.overall) / 5) * 100)}%`,
                          "--i": n,
                        } as React.CSSProperties
                      }
                    />
                  ))}
                </div>
              </div>
              <p className="mt-3 text-xs text-muted-foreground">Oldest on the left, newest on the right. Out of 5.</p>
            </section>
          )}

          {scored.length > 0 && (
            <section
              className="animate-rise rounded-3xl border bg-card p-6 shadow-soft"
              style={{ "--i": 4 } as React.CSSProperties}
            >
              <h2 className="text-sm font-semibold">Average by skill</h2>
              <ul className="mt-4 space-y-3.5">
                {METRICS.map((m, n) => (
                  <li key={m} className="text-sm">
                    <div className="flex justify-between gap-3">
                      <span>{m}</span>
                      <span className="text-muted-foreground tabular-nums">{averages[m]?.toFixed(1) ?? "—"}</span>
                    </div>
                    <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-muted" aria-hidden="true">
                      <div
                        className="animate-fill h-2 rounded-full bg-primary"
                        style={{ width: `${((averages[m] ?? 0) / 5) * 100}%`, "--i": n } as React.CSSProperties}
                      />
                    </div>
                  </li>
                ))}
              </ul>
            </section>
          )}

          <section
            className="animate-rise rounded-3xl border bg-card p-6 shadow-soft"
            style={{ "--i": 5 } as React.CSSProperties}
          >
            <h2 className="text-sm font-semibold">Your answers</h2>
            <ul className="mt-2 divide-y">
              {items.map((item) => (
                <li key={item.id}>
                  <Link
                    href={`/feedback/${item.id}`}
                    className="group -mx-2 flex min-h-14 items-center justify-between gap-3 rounded-xl px-2 py-3 transition-colors hover:bg-secondary/70 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                  >
                    <span className="min-w-0">
                      <span className="block truncate text-sm font-medium">{item.title}</span>
                      <span className="text-xs text-muted-foreground">
                        {dateFormat.format(new Date(item.createdAt))}
                        {item.isRevision ? " · revision" : ""}
                      </span>
                    </span>
                    <span className="flex shrink-0 items-center gap-2">
                      {item.feedback ? (
                        <BandChip band={item.feedback.band} />
                      ) : (
                        <span className="rounded-full bg-primary px-2.5 py-1 text-xs font-medium text-primary-foreground">
                          Get feedback
                        </span>
                      )}
                      <ChevronRight
                        aria-hidden="true"
                        className="size-4 text-muted-foreground transition-transform duration-200 group-hover:translate-x-0.5 motion-reduce:transition-none"
                      />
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

function Stat({
  label,
  value,
  icon: Icon,
  index,
}: {
  label: string;
  value: string;
  icon: LucideIcon;
  index: number;
}) {
  return (
    <div
      className="animate-rise rounded-3xl border bg-card p-5 shadow-soft"
      style={{ "--i": index } as React.CSSProperties}
    >
      <Icon aria-hidden="true" className="size-5 text-primary" />
      <p className="mt-3 font-display text-4xl font-semibold tabular-nums">{value}</p>
      <p className="mt-0.5 text-xs text-muted-foreground">{label}</p>
    </div>
  );
}
