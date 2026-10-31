import { ArrowRight, MessageSquareText, PenLine, RotateCcw, Users } from "lucide-react";
import Link from "next/link";
import { DifficultyBadge, TypeBadge } from "@/components/challenge-card";
import { buttonVariants } from "@/components/ui/button";
import { RetryState } from "@/components/retry-state";
import { getPublishedChallenges } from "@/lib/challenges";
import { RESEARCH_SOURCES } from "@/lib/research-sources";
import { pickForDate, todayInAppTimezone } from "@/lib/scoring";

export const dynamic = "force-dynamic";

const STEPS = [
  { icon: PenLine, title: "Write", body: "Explain one idea to one named person." },
  { icon: MessageSquareText, title: "Get feedback", body: "One priority fix, with quotes from your own words." },
  { icon: RotateCcw, title: "Revise", body: "Try again and see what changed." },
];

const PROMISE_SOURCE = RESEARCH_SOURCES.find((s) => s.id === "fleckenstein-2023")!;

const textLink =
  "inline-flex min-h-11 items-center rounded text-muted-foreground underline underline-offset-4 hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none";

export default async function HomePage() {
  const challenges = await getPublishedChallenges();
  const today = challenges ? pickForDate(challenges, todayInAppTimezone()) : undefined;

  return (
    <div className="mx-auto max-w-3xl space-y-12">
      <section className="relative isolate animate-rise space-y-4 pt-2 text-center sm:pt-6">
        <div className="hero-glow" aria-hidden="true" />
        <h1 className="font-display text-4xl leading-[1.08] font-semibold tracking-tight sm:text-6xl">
          Get better at explaining things.
        </h1>
        <p className="mx-auto max-w-xl text-lg text-muted-foreground">
          Explain one idea to one person. Get honest feedback. Revise it. Watch it get clearer.
        </p>
      </section>

      <section
        aria-labelledby="promise-title"
        className="animate-rise relative overflow-hidden rounded-3xl border border-primary/25 bg-accent p-6 shadow-soft sm:p-8"
        style={{ "--i": 1 } as React.CSSProperties}
      >
        <span aria-hidden="true" className="absolute inset-y-0 left-0 w-1 bg-primary" />
        <p className="text-xs font-semibold tracking-[0.14em] text-primary uppercase">Our promise</p>
        <h2 id="promise-title" className="mt-3 font-display text-2xl leading-snug font-semibold tracking-tight sm:text-3xl">
          Give it three sessions. That&apos;s where the research says practice starts to pay off.
        </h2>
        <p className="mt-3 leading-relaxed">
          A review of 20 studies with 2,828 students found that people who got instant feedback on
          their writing wrote noticeably better than people who didn&apos;t. The large gains came
          from practising more than twice. One or two tries made little difference. So do three
          challenges, revise each one, and compare your first draft with your last.
        </p>
        <p className="mt-4 text-xs text-muted-foreground">
          {PROMISE_SOURCE.authors} ({PROMISE_SOURCE.year}),{" "}
          <em>{PROMISE_SOURCE.journal}</em>.{" "}
          <a
            href={PROMISE_SOURCE.url}
            target="_blank"
            rel="noopener noreferrer"
            className="underline underline-offset-4 hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
          >
            Read the study
          </a>
          {" · "}
          <Link
            href="/why"
            className="underline underline-offset-4 hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
          >
            More research, and what we can&apos;t promise
          </Link>
        </p>
      </section>

      {challenges === null ? (
        <RetryState message="We couldn't load today's challenge. Please try again." />
      ) : !today ? (
        <p className="rounded-2xl border border-dashed bg-card p-8 text-center text-sm text-muted-foreground">
          No challenges yet. Check back soon.
        </p>
      ) : (
        <section
          className="animate-rise relative overflow-hidden rounded-3xl border bg-card p-6 shadow-lifted sm:p-8"
          style={{ "--i": 2 } as React.CSSProperties}
          aria-labelledby="today-title"
        >
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-transparent via-primary/70 to-transparent"
          />
          <p className="text-xs font-semibold tracking-[0.14em] text-primary uppercase">Today&apos;s challenge</p>
          <h2 id="today-title" className="mt-3 font-display text-2xl leading-snug font-semibold tracking-tight sm:text-3xl">
            {today.title}
          </h2>
          <p className="mt-3 text-lg leading-relaxed whitespace-pre-line">{today.prompt}</p>
          <div className="mt-5 flex flex-wrap items-center gap-2">
            <TypeBadge type={today.type} />
            <DifficultyBadge difficulty={today.difficulty} />
            <span className="inline-flex items-center gap-1.5 rounded-full bg-secondary px-2.5 py-1 text-xs text-secondary-foreground">
              <Users aria-hidden="true" className="size-3.5" />
              For: {today.audience}
            </span>
          </div>
          <Link
            href={`/challenge/${today.slug}`}
            className={buttonVariants({ size: "lg", className: "group mt-7 h-14 w-full text-base" })}
          >
            Start
            <ArrowRight
              aria-hidden="true"
              className="size-5 transition-transform duration-200 group-hover:translate-x-0.5 motion-reduce:transition-none"
            />
          </Link>
        </section>
      )}

      <section aria-label="How it works" className="grid gap-3 sm:grid-cols-3">
        {STEPS.map((step, i) => (
          <div
            key={step.title}
            className="animate-rise flex gap-3 rounded-2xl border bg-card/70 p-4 sm:flex-col"
            style={{ "--i": i + 3 } as React.CSSProperties}
          >
            <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-accent text-accent-foreground">
              <step.icon aria-hidden="true" className="size-5" />
            </span>
            <div>
              <p className="font-medium">
                <span className="mr-1.5 font-display text-muted-foreground tabular-nums">{i + 1}.</span>
                {step.title}
              </p>
              <p className="mt-0.5 text-sm text-muted-foreground">{step.body}</p>
            </div>
          </div>
        ))}
      </section>

      <p className="flex flex-wrap items-center justify-center gap-x-2 text-center text-sm">
        <Link href="/challenges" className={textLink}>
          Browse all challenges
        </Link>
        <span aria-hidden="true" className="text-muted-foreground">
          ·
        </span>
        <Link href="/why" className={textLink}>
          Why bother?
        </Link>
      </p>
    </div>
  );
}
