"use client";

import { ArrowRight, ChevronRight, Flame, PenLine, RotateCcw, Sparkles, Target } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { useAuth } from "@/components/auth-provider";
import { BandChip } from "@/components/band";
import { RetryState } from "@/components/retry-state";
import { SaveProgressCard } from "@/components/save-progress-card";
import { DeleteAccount } from "@/components/small-forms";
import { buttonVariants } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useCountUp } from "@/components/use-count-up";
import { track } from "@/lib/analytics";
import { APP_TIMEZONE, PROMISE_SESSIONS, type Band } from "@/lib/constants";
import { activityGrid, buildChains, greeting, skillExtremes, type Chain, type DashItem } from "@/lib/dashboard";
import { METRICS, type MetricName } from "@/lib/generated/rubric";
import { averagePerMetric, streakDays } from "@/lib/progress";
import { pickForDate, todayInAppTimezone } from "@/lib/scoring";
import { guestSessionMessage } from "@/lib/session-messages";
import { createClient } from "@/lib/supabase/client";
import { cn } from "@/lib/utils";

type Feedback = { band: Band; overall: number; scores: Record<MetricName, number> };
type Row = {
  id: string;
  created_at: string;
  parent_attempt_id: string | null;
  challenges: { title: string; slug: string } | null;
  feedback: Feedback | Feedback[] | null;
};
type TodayChallenge = { slug: string; title: string; audience: string };

const dateFormat = new Intl.DateTimeFormat("en-IN", { timeZone: APP_TIMEZONE, day: "numeric", month: "short" });
const card = "glint rounded-[2rem] border bg-card/90 p-5 shadow-soft backdrop-blur-sm transition-shadow duration-500 hover:shadow-lifted sm:p-7";
const stagger = (i: number) => ({ "--i": i }) as React.CSSProperties;

export function ProgressView() {
  const auth = useAuth();
  const [items, setItems] = useState<DashItem[] | null>(null);
  const [challenges, setChallenges] = useState<TodayChallenge[]>([]);
  const [error, setError] = useState(false);

  const load = useCallback(async () => {
    setError(false);
    const supabase = createClient();
    let res;
    try {
      const [attempts, published] = await Promise.all([
        supabase
          .from("attempts")
          .select("id, created_at, parent_attempt_id, challenges(title, slug), feedback(band, overall, scores)")
          .order("created_at", { ascending: false })
          .limit(300),
        supabase.from("challenges").select("slug, title, audience").eq("is_published", true).order("slug"),
      ]);
      res = attempts;
      setChallenges((published.data as TodayChallenge[] | null) ?? []);
    } catch {
      return setError(true);
    }
    const { data, error: dbError } = res;
    if (dbError) {
      if (process.env.NODE_ENV === "development") console.error("[dashboard] query failed:", dbError.code);
      return setError(true);
    }
    setItems(
      (data as unknown as Row[]).map((r) => ({
        id: r.id,
        createdAt: r.created_at,
        parentId: r.parent_attempt_id,
        title: r.challenges?.title ?? "Challenge",
        slug: r.challenges?.slug ?? null,
        feedback: (Array.isArray(r.feedback) ? r.feedback[0] : r.feedback) ?? null,
      })),
    );
  }, []);

  // Reload whenever the signed-in person changes (log in, log out, new guest).
  useEffect(() => {
    if (auth.status !== "ready") return;
    // Clear the previous person's data first, so it never flashes for the new one.
    const id = setTimeout(() => {
      setItems(null);
      void load();
    }, 0);
    window.addEventListener("eb:guest-claimed", load);
    return () => {
      clearTimeout(id);
      window.removeEventListener("eb:guest-claimed", load);
    };
  }, [auth.status, auth.userId, load]);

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
        <RetryState message="We couldn't load your dashboard. Please try again." onRetry={load} />
      </div>
    );
  }
  if (auth.status === "loading" || items === null) {
    return (
      <div className="space-y-5" aria-busy="true">
        <p className="sr-only" role="status">
          Loading your dashboard…
        </p>
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-[1.6fr_1fr]">
          <Skeleton className="h-64 rounded-[2rem]" />
          <Skeleton className="h-64 rounded-[2rem]" />
        </div>
        <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          {[0, 1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-28 rounded-3xl" />
          ))}
        </div>
      </div>
    );
  }

  const name = auth.isAnonymous ? null : (auth.email ?? "").split("@")[0];
  const today = pickForDate(challenges, todayInAppTimezone());

  if (items.length === 0) {
    return (
      <div className="space-y-6">
        <Welcome name={name} today={today} />
        <SaveProgressCard context="progress" dismissible={false} />
      </div>
    );
  }

  const chains = buildChains(items);
  const scored = items.filter((i) => i.feedback);
  const averages = averagePerMetric(scored.map((i) => i.feedback!.scores));
  const extremes = skillExtremes(averages);
  const streak = streakDays(items.map((i) => i.createdAt));
  const revised = chains.filter((c) => c.status === "revised");
  const pending = chains.filter((c) => c.status !== "revised");
  const distinctDone = new Set(chains.map((c) => c.slug ?? c.rootId)).size;
  const bestGain = revised.reduce<Chain | null>((best, c) => (c.gain !== null && (best === null || c.gain > (best.gain ?? -9)) ? c : best), null);
  const latestBand = scored[0]?.feedback?.band ?? null;

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-[1.6fr_1fr]">
        <NextStep name={name} pending={pending[0]} today={today} />
        <PromiseRing done={revised.length} />
      </div>

      <section aria-label="At a glance" className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Stat index={2} icon={Flame} value={streak} label="day streak" note={streak ? "Keep it alive today" : "Write today to start one"} />
        <Stat index={3} icon={PenLine} value={items.length} label={items.length === 1 ? "answer written" : "answers written"} note={`${scored.length} with feedback`} />
        <Stat index={4} icon={Target} value={distinctDone} label={`of ${challenges.length || "—"} challenges tried`} note={`${revised.length} revised`} />
        <Stat index={5} icon={Sparkles} value={latestBand ?? "—"} label="latest band" note={bestGain?.gain ? `Best revision: +${bestGain.gain.toFixed(1)}` : "Revise to see your gain"} small />
      </section>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-[1.2fr_1fr]">
        <Activity timestamps={items.map((i) => i.createdAt)} />
        <Skills averages={averages} extremes={extremes} hasData={scored.length > 0} />
      </div>

      {pending.length > 0 && <InProgress chains={pending} />}

      <History chains={chains} />

      <SaveProgressCard context="progress" dismissible={false} />
      <div className="pt-2">
        <DeleteAccount />
      </div>
    </div>
  );
}

function Welcome({ name, today }: { name: string | null; today?: TodayChallenge }) {
  return (
    <section className={cn(card, "relative overflow-hidden py-12 text-center sm:py-16")}>
      <div aria-hidden="true" className="orbit-art opacity-60" />
      <p className="text-xs font-semibold tracking-[0.3em] text-muted-foreground uppercase">{greeting()}{name ? `, ${name}` : ""}</p>
      <h1 className="mx-auto mt-4 max-w-xl font-display text-4xl leading-tight font-semibold sm:text-5xl">
        Your practice <em className="font-medium text-primary">starts here.</em>
      </h1>
      <p className="mx-auto mt-4 max-w-md text-muted-foreground">
        Write your first explanation and this page becomes your learning journal: streaks, scores, revisions and what
        to work on next.
      </p>
      <Link
        href={today ? `/challenge/${today.slug}` : "/challenges"}
        className={buttonVariants({ size: "lg", className: "group mt-8 h-13 px-8 text-base" })}
      >
        {today ? `Start today's challenge` : "Choose a challenge"}
        <ArrowRight aria-hidden="true" className="size-5 transition-transform group-hover:translate-x-0.5" />
      </Link>
      {today && <p className="mt-3 text-sm text-muted-foreground">“{today.title}”</p>}
    </section>
  );
}

function NextStep({ name, pending, today }: { name: string | null; pending?: Chain; today?: TodayChallenge }) {
  let eyebrow = "Your next step";
  let title = "Try today's challenge";
  let body = today ? `“${today.title}”, explained for ${today.audience}.` : "Pick any challenge and explain it to one person.";
  let href = today ? `/challenge/${today.slug}` : "/challenges";
  let cta = "Start writing";
  if (pending?.status === "ready_to_revise") {
    eyebrow = "Pick up where you left off";
    title = `Revise “${pending.title}”`;
    body = "You have feedback waiting. A second draft is where most of the improvement happens.";
    href = `/revise/${pending.latest.id}`;
    cta = "Revise now";
  } else if (pending?.status === "needs_feedback") {
    eyebrow = "Pick up where you left off";
    title = `Get feedback on “${pending.title}”`;
    body = "Your answer is saved. Get feedback to see what's working and what to fix.";
    href = `/feedback/${pending.latest.id}`;
    cta = "Get feedback";
  }
  return (
    <section className={cn(card, "relative flex flex-col justify-between overflow-hidden")} style={stagger(0)}>
      <div aria-hidden="true" className="pointer-events-none absolute -top-24 -right-24 size-72 rounded-full bg-[radial-gradient(circle,var(--glow-1),transparent_70%)]" />
      <div className="relative">
        <p className="text-xs font-semibold tracking-[0.3em] text-muted-foreground uppercase">
          {greeting()}
          {name ? `, ${name}` : ""}
        </p>
        <p className="mt-6 text-xs font-semibold tracking-[0.2em] text-accent-foreground uppercase">{eyebrow}</p>
        <h1 className="mt-2 font-display text-3xl leading-tight font-semibold text-balance sm:text-4xl">{title}</h1>
        <p className="mt-3 max-w-lg text-muted-foreground">{body}</p>
      </div>
      <Link href={href} className={buttonVariants({ size: "lg", className: "group relative mt-6 h-12 self-start px-6" })}>
        {cta}
        <ArrowRight aria-hidden="true" className="size-4 transition-transform group-hover:translate-x-0.5" />
      </Link>
    </section>
  );
}

/** Progress toward the homepage promise: three revised challenges. */
function PromiseRing({ done }: { done: number }) {
  const count = Math.min(done, PROMISE_SESSIONS);
  const r = 52;
  const circ = 2 * Math.PI * r;
  const gap = 10;
  const seg = circ / PROMISE_SESSIONS - gap;
  return (
    <section className={cn(card, "flex flex-col items-center justify-center text-center")} style={stagger(1)} aria-labelledby="promise-ring">
      <h2 id="promise-ring" className="text-xs font-semibold tracking-[0.3em] text-muted-foreground uppercase">
        The three-session promise
      </h2>
      <div className="relative mt-4 size-36">
        <svg viewBox="0 0 120 120" className="size-full -rotate-90" aria-hidden="true">
          {Array.from({ length: PROMISE_SESSIONS }, (_, i) => (
            <circle
              key={i}
              cx="60"
              cy="60"
              r={r}
              fill="none"
              strokeWidth="9"
              strokeLinecap="round"
              strokeDasharray={`${seg} ${circ - seg}`}
              strokeDashoffset={-i * (seg + gap)}
              className={cn("ring-seg transition-[stroke] duration-700", i < count ? "stroke-primary" : "stroke-muted")}
              style={{ "--i": i } as React.CSSProperties}
            />
          ))}
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center">
          <span className="text-5xl leading-none font-light tabular-nums"><CountUp value={count} /></span>
          <span className="text-xs text-muted-foreground">of {PROMISE_SESSIONS}</span>
        </div>
      </div>
      <p className="mt-4 max-w-xs text-sm text-muted-foreground">
        {count >= PROMISE_SESSIONS
          ? "Done. You've revised three challenges, which is where research says practice starts to pay off. Keep going."
          : `Revise ${PROMISE_SESSIONS - count} more challenge${PROMISE_SESSIONS - count === 1 ? "" : "s"} to complete it.`}{" "}
        <Link href="/why" className="underline underline-offset-4 hover:text-foreground">
          Why three?
        </Link>
      </p>
    </section>
  );
}

function Stat({
  icon: Icon,
  value,
  label,
  note,
  index,
  small = false,
}: {
  icon: typeof Flame;
  value: string | number;
  label: string;
  note: string;
  index: number;
  small?: boolean;
}) {
  return (
    <div className="glint animate-rise rounded-3xl border bg-card/90 p-4 shadow-soft sm:p-5" data-tilt="6" style={stagger(index)}>
      <Icon aria-hidden="true" className="size-5 text-accent-foreground" />
      <p className={cn("mt-3 leading-none tracking-tight tabular-nums", small ? "font-display text-2xl font-semibold sm:text-3xl" : "text-4xl font-light sm:text-5xl")}>
        {typeof value === "number" ? <CountUp value={value} /> : value}
      </p>
      <p className="mt-1.5 text-sm">{label}</p>
      <p className="mt-0.5 text-xs text-muted-foreground">{note}</p>
    </div>
  );
}

function Activity({ timestamps }: { timestamps: string[] }) {
  const days = activityGrid(timestamps, 12);
  const weeks = Array.from({ length: days.length / 7 }, (_, w) => days.slice(w * 7, w * 7 + 7));
  const activeDays = days.filter((d) => d.count > 0).length;
  const level = (n: number) => (n === 0 ? "bg-muted" : n === 1 ? "bg-primary/40" : n === 2 ? "bg-primary/70" : "bg-primary");
  return (
    <section data-reveal className={card} style={stagger(6)} aria-labelledby="activity-title">
      <div className="flex items-baseline justify-between gap-3">
        <h2 id="activity-title" className="font-display text-2xl font-semibold">
          Practice rhythm
        </h2>
        <p className="text-sm text-muted-foreground">
          {activeDays} active day{activeDays === 1 ? "" : "s"} in 12 weeks
        </p>
      </div>
      <div className="mt-5 flex justify-between gap-1 sm:gap-1.5" role="img" aria-label={`${activeDays} days with practice in the last 12 weeks`}>
        {weeks.map((week, w) => (
          <div key={w} className="flex flex-1 flex-col gap-1 sm:gap-1.5">
            {week.map((d) => (
              <span
                key={d.date}
                title={`${d.date}: ${d.count} answer${d.count === 1 ? "" : "s"}`}
                className={cn("animate-fade aspect-square w-full rounded-[4px]", level(d.count))}
                style={stagger(w)}
              />
            ))}
          </div>
        ))}
      </div>
      <div className="mt-3 flex items-center justify-end gap-1.5 text-xs text-muted-foreground" aria-hidden="true">
        Less
        {[0, 1, 2, 3].map((n) => (
          <span key={n} className={cn("size-3 rounded-[3px]", level(n))} />
        ))}
        More
      </div>
    </section>
  );
}

function Skills({
  averages,
  extremes,
  hasData,
}: {
  averages: Record<MetricName, number | null>;
  extremes: ReturnType<typeof skillExtremes>;
  hasData: boolean;
}) {
  return (
    <section data-reveal className={card} style={stagger(7)} aria-labelledby="skills-title">
      <h2 id="skills-title" className="font-display text-2xl font-semibold">
        Your six skills
      </h2>
      {!hasData ? (
        <p className="mt-3 text-sm text-muted-foreground">Get feedback on an answer to see your skill averages here.</p>
      ) : (
        <>
          {extremes && (
            <p className="mt-2 text-sm text-muted-foreground">
              Strongest: <span className="font-medium text-foreground">{extremes.strongest.metric}</span>. Most room to
              grow: <span className="font-medium text-foreground">{extremes.weakest.metric}</span>.
            </p>
          )}
          <ul className="mt-5 space-y-3.5">
            {METRICS.map((m, n) => (
              <li key={m} className="text-sm">
                <div className="flex justify-between gap-3">
                  <span>{m}</span>
                  <span className="text-muted-foreground tabular-nums">{averages[m]?.toFixed(1) ?? "—"} / 5</span>
                </div>
                <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-muted" aria-hidden="true">
                  <div
                    className={cn(
                      "animate-fill h-full rounded-full",
                      extremes?.weakest.metric === m ? "bg-ring" : "bg-primary",
                    )}
                    style={{ width: `${((averages[m] ?? 0) / 5) * 100}%`, "--i": n } as React.CSSProperties}
                  />
                </div>
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}

function InProgress({ chains }: { chains: Chain[] }) {
  return (
    <section data-reveal className={card} style={stagger(8)} aria-labelledby="pending-title">
      <h2 id="pending-title" className="font-display text-2xl font-semibold">
        In progress
      </h2>
      <p className="mt-1 text-sm text-muted-foreground">Challenges waiting for feedback or a second draft.</p>
      <ul className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
        {chains.slice(0, 6).map((c) => {
          const revise = c.status === "ready_to_revise";
          return (
            <li key={c.rootId}>
              <Link
                href={revise ? `/revise/${c.latest.id}` : `/feedback/${c.latest.id}`}
                className="group flex h-full items-center gap-4 rounded-2xl border bg-background/60 p-4 transition-all hover:-translate-y-0.5 hover:border-primary/40 hover:shadow-soft focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none motion-reduce:hover:translate-y-0"
              >
                <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-accent text-accent-foreground">
                  {revise ? <RotateCcw aria-hidden="true" className="size-4" /> : <Sparkles aria-hidden="true" className="size-4" />}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-medium">{c.title}</span>
                  <span className="text-xs text-muted-foreground">{revise ? "Ready to revise" : "Waiting for feedback"}</span>
                </span>
                <ChevronRight aria-hidden="true" className="size-4 text-muted-foreground transition-transform group-hover:translate-x-0.5" />
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

function History({ chains }: { chains: Chain[] }) {
  return (
    <section data-reveal className={card} style={stagger(9)} aria-labelledby="history-title">
      <h2 id="history-title" className="font-display text-2xl font-semibold">
        Your journal
      </h2>
      <p className="mt-1 text-sm text-muted-foreground">Every explanation you&apos;ve written, with each draft in order.</p>
      <ol className="relative mt-6 space-y-6 border-l border-border pl-6">
        {chains.map((c) => (
          <li key={c.rootId} className="relative">
            <span aria-hidden="true" className="absolute top-1.5 -left-[31px] size-3 rounded-full border-2 border-card bg-ring" />
            <div className="flex flex-wrap items-baseline justify-between gap-x-3">
              <h3 className="font-display text-lg font-semibold">{c.title}</h3>
              {c.gain !== null && (
                <span className={cn("text-xs font-medium tabular-nums", c.gain > 0 ? "text-success-foreground" : "text-muted-foreground")}>
                  {c.gain > 0 ? `+${c.gain.toFixed(1)}` : c.gain.toFixed(1)} after revising
                </span>
              )}
            </div>
            <ul className="mt-2 flex flex-wrap gap-2">
              {[...c.versions].map((v, i) => (
                <li key={v.id}>
                  <Link
                    href={`/feedback/${v.id}`}
                    className="inline-flex min-h-11 items-center gap-2 rounded-full border bg-background/60 py-1.5 pr-2 pl-3.5 text-sm transition-colors hover:border-primary/40 hover:bg-accent/60 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                  >
                    <span className="text-muted-foreground">
                      {i === 0 ? "Draft 1" : `Draft ${i + 1}`} · {dateFormat.format(new Date(v.createdAt))}
                    </span>
                    {v.feedback ? (
                      <BandChip band={v.feedback.band} />
                    ) : (
                      <span className="rounded-full bg-primary px-2.5 py-1 text-xs font-medium text-primary-foreground">Get feedback</span>
                    )}
                  </Link>
                </li>
              ))}
            </ul>
          </li>
        ))}
      </ol>
    </section>
  );
}

/** A number that counts up from zero when it first appears. */
function CountUp({ value }: { value: number }) {
  return <>{Math.round(useCountUp(value, 900))}</>;
}
