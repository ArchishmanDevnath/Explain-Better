import { ArrowRight, MessageSquareText, PenLine, RotateCcw, Users } from "lucide-react";
import Link from "next/link";
import { DifficultyBadge, TypeBadge } from "@/components/challenge-card";
import { WordRise } from "@/components/fx";
import { RetryState } from "@/components/retry-state";
import { buttonVariants } from "@/components/ui/button";
import { getPublishedChallenges } from "@/lib/challenges";
import { APP_TIMEZONE } from "@/lib/constants";
import { RESEARCH_SOURCES } from "@/lib/research-sources";
import { pickForDate, todayInAppTimezone } from "@/lib/scoring";

export const dynamic = "force-dynamic";

const STEPS = [
  { n: "I", icon: PenLine, title: "Write", body: "Explain one idea to one named person, in your own words." },
  { n: "II", icon: MessageSquareText, title: "Get feedback", body: "One priority fix, with quotes from your own writing." },
  { n: "III", icon: RotateCcw, title: "Revise", body: "Try again, then compare your drafts side by side." },
];

const PROMISE_SOURCE = RESEARCH_SOURCES.find((s) => s.id === "fleckenstein-2023")!;

const textLink =
  "ink-link inline-flex min-h-11 items-center rounded text-muted-foreground hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none";

const stagger = (i: number) => ({ "--i": i }) as React.CSSProperties;

/** Fine-line sunburst behind the headline. Purely decorative. */
function Halo() {
  const rays = Array.from({ length: 48 }, (_, i) => i * 7.5);
  return (
    <svg aria-hidden="true" viewBox="0 0 400 400" className="halo" fill="none" stroke="currentColor">
      <circle cx="200" cy="200" r="70" strokeWidth="0.75" />
      <circle cx="200" cy="200" r="110" strokeWidth="0.5" strokeDasharray="1 5" />
      <circle cx="200" cy="200" r="190" strokeWidth="0.4" />
      {rays.map((deg, i) => (
        <line
          key={deg}
          x1="200"
          y1={i % 2 ? 72 : 60}
          x2="200"
          y2={i % 2 ? 50 : 20}
          strokeWidth="0.6"
          transform={`rotate(${deg} 200 200)`}
        />
      ))}
    </svg>
  );
}

export default async function HomePage() {
  const challenges = await getPublishedChallenges();
  const today = challenges ? pickForDate(challenges, todayInAppTimezone()) : undefined;

  return (
    <div className="space-y-16 sm:space-y-28">
      <section className="relative isolate mx-auto max-w-3xl animate-rise space-y-6 pt-4 text-center sm:pt-10">
        <div className="hero-glow" aria-hidden="true" />
        <Halo />
        <Motes />
        <p className="text-xs font-medium tracking-[0.3em] text-muted-foreground uppercase">
          A daily practice in clear thinking
        </p>
        <h1 className="font-display text-[3.25rem] leading-[0.98] font-semibold tracking-tight sm:text-8xl">
          <WordRise text="Get better at" />{" "}
          <em className="font-medium text-primary">
            <WordRise text="explaining" start={3} />
          </em>{" "}
          <WordRise text="things." start={4} />
        </h1>
        <p className="mx-auto max-w-xl text-lg leading-relaxed text-muted-foreground sm:text-xl">
          Explain one idea to one person. Get honest feedback. Revise it. Watch it get clearer.
        </p>
        {today && (
          <div className="animate-rise pt-2" style={stagger(6)}>
            <span className="cta-aura" data-magnetic>
              <Link
                href={`/challenge/${today.slug}`}
                className={buttonVariants({ size: "lg", className: "group h-14 rounded-2xl px-9 text-base shadow-lifted" })}
              >
              Start today&apos;s challenge
              <ArrowRight
                aria-hidden="true"
                className="size-5 transition-transform duration-200 group-hover:translate-x-1 motion-reduce:transition-none"
              />
              </Link>
            </span>
            <p className="mt-4 text-sm text-muted-foreground">Free. No sign-up needed. About five minutes.</p>
          </div>
        )}
      </section>

      {challenges && challenges.length > 3 && <TopicMarquee items={challenges.map((c) => ({ slug: c.slug, title: c.title }))} />}

      <div className="mx-auto grid max-w-5xl gap-6 lg:grid-cols-2">
        {challenges === null ? (
          <div className="lg:col-span-2">
            <RetryState message="We couldn't load today's challenge. Please try again." />
          </div>
        ) : !today ? (
          <p className="rounded-[2rem] border border-dashed bg-card p-8 text-center text-sm text-muted-foreground lg:col-span-2">
            No challenges yet. Check back soon.
          </p>
        ) : (
          <section
            className="glint flex flex-col overflow-hidden rounded-[2rem] border bg-card p-6 shadow-soft hover:shadow-lifted sm:p-9"
            data-reveal="left"
            data-tilt="3"
            aria-labelledby="today-title"
          >
            <div className="flex items-start justify-between gap-3">
              <p className="text-xs font-semibold tracking-[0.3em] text-accent-foreground uppercase">Today&apos;s challenge</p>
              <DateMark />
            </div>
            <h2 id="today-title" className="mt-4 font-display text-3xl leading-tight font-semibold tracking-tight sm:text-4xl">
              {today.title}
            </h2>
            <p className="mt-3 text-lg leading-relaxed whitespace-pre-line text-muted-foreground">{today.prompt}</p>
            <div className="mt-5 flex flex-wrap items-center gap-2">
              <TypeBadge type={today.type} />
              <DifficultyBadge difficulty={today.difficulty} />
              <span className="inline-flex items-center gap-1.5 rounded-full bg-secondary px-2.5 py-1 text-xs text-secondary-foreground">
                <Users aria-hidden="true" className="size-3.5" />
                For: {today.audience}
              </span>
            </div>
            <div className="mt-auto pt-7">
              <Link href={`/challenge/${today.slug}`} className={buttonVariants({ size: "lg", className: "group h-13 w-full text-base" })}>
                Start writing
                <ArrowRight
                  aria-hidden="true"
                  className="size-5 transition-transform duration-200 group-hover:translate-x-0.5 motion-reduce:transition-none"
                />
              </Link>
            </div>
          </section>
        )}

        <section
          aria-labelledby="promise-title"
          className="relative flex flex-col overflow-hidden rounded-[2rem] bg-primary p-6 text-primary-foreground shadow-lifted sm:p-9"
          data-reveal="right"
          data-tilt="3"
        >
          <div aria-hidden="true" className="orbit-art" />
          <p className="text-xs font-semibold tracking-[0.3em] uppercase opacity-80">Our promise</p>
          <h2 id="promise-title" className="mt-4 font-display text-3xl leading-tight font-semibold tracking-tight sm:text-4xl">
            Give it three sessions. That&apos;s where the research says practice starts to pay off.
          </h2>
          <p className="mt-4 leading-relaxed opacity-85">
            A review of 20 studies with 2,828 students found that people who got instant feedback on their writing
            wrote noticeably better than people who didn&apos;t. The large gains came from practising more than
            twice. One or two tries made little difference. So do three challenges, revise each one, and compare
            your first draft with your last.
          </p>
          <p className="mt-auto pt-6 text-xs opacity-80">
            {PROMISE_SOURCE.authors} ({PROMISE_SOURCE.year}), <em>{PROMISE_SOURCE.journal}</em>.{" "}
            <a
              href={PROMISE_SOURCE.url}
              target="_blank"
              rel="noopener noreferrer"
              className="underline underline-offset-4 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
            >
              Read the study
            </a>
            {" · "}
            <Link href="/why" className="underline underline-offset-4 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none">
              More research, and what we can&apos;t promise
            </Link>
          </p>
        </section>
      </div>

      <section aria-labelledby="loop-title" className="mx-auto max-w-5xl" data-reveal>
        <div className="text-center">
          <p className="ornament mx-auto max-w-xs text-xs font-semibold tracking-[0.3em] uppercase">
            <span className="text-accent-foreground">The loop</span>
          </p>
          <h2 id="loop-title" className="mt-4 font-display text-4xl font-semibold tracking-tight sm:text-5xl">
            Clarity is a skill. <em className="font-medium text-primary">Practise it.</em>
          </h2>
        </div>
        <ol className="relative mt-12 grid gap-10 sm:grid-cols-3 sm:gap-6">
          <span
            aria-hidden="true"
            className="absolute top-8 right-[16%] left-[16%] hidden h-px bg-gradient-to-r from-transparent via-ring/60 to-transparent sm:block"
          />
          {STEPS.map((step, i) => (
            <li key={step.title} className="group relative text-center" data-reveal style={stagger(i + 1)}>
              <span className="relative mx-auto flex size-16 items-center justify-center rounded-full border bg-card text-primary shadow-soft transition-all duration-500 group-hover:-translate-y-1 group-hover:scale-110 group-hover:rotate-6 group-hover:border-ring group-hover:shadow-lifted motion-reduce:transition-none">
                <step.icon aria-hidden="true" className="size-6" />
                <span className="absolute -top-2 -right-2 flex size-7 items-center justify-center rounded-full bg-primary font-display text-xs font-semibold text-primary-foreground italic">
                  {step.n}
                </span>
              </span>
              <h3 className="mt-5 font-display text-2xl font-semibold">{step.title}</h3>
              <p className="mx-auto mt-1 max-w-[16rem] text-sm text-muted-foreground">{step.body}</p>
            </li>
          ))}
        </ol>
      </section>

      <RevisionVignette />

      <nav aria-label="More" className="flex flex-wrap items-center justify-center gap-x-8 text-center text-sm">
        <Link href="/challenges" className={textLink}>
          Browse all challenges
        </Link>
        <Link href="/why" className={textLink}>
          Why bother?
        </Link>
        <Link href="/progress" className={textLink}>
          Your dashboard
        </Link>
      </nav>
    </div>
  );
}

/** Today's date as a small typographic mark. */
function DateMark() {
  const now = new Date();
  const fmt = (o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat("en-IN", { timeZone: APP_TIMEZONE, ...o }).format(now);
  return (
    <span className="shrink-0 text-right leading-none" aria-hidden="true">
      <span className="block font-display text-3xl font-semibold">{fmt({ day: "numeric" })}</span>
      <span className="text-[10px] tracking-[0.2em] text-muted-foreground uppercase">{fmt({ month: "short" })}</span>
    </span>
  );
}

/** Real challenge titles drifting past; each one opens its challenge. Pauses on hover. */
function TopicMarquee({ items }: { items: { slug: string; title: string }[] }) {
  const row = items.slice(0, 16);
  const chip =
    "rounded-full border bg-card/70 px-4 py-2 font-display text-lg whitespace-nowrap text-muted-foreground italic transition-colors hover:border-ring hover:bg-accent hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none";
  return (
    <nav aria-label="Some of the challenges" className="marquee-mask -mx-4 overflow-hidden py-2">
      <div className="marquee flex w-max gap-3">
        {row.map((c) => (
          <Link key={c.slug} href={`/challenge/${c.slug}`} className={chip}>
            {c.title}
          </Link>
        ))}
        {/* Second copy makes the loop seamless; hidden from screen readers and keyboard. */}
        {row.map((c) => (
          <Link key={`dup-${c.slug}`} href={`/challenge/${c.slug}`} className={chip} aria-hidden="true" tabIndex={-1}>
            {c.title}
          </Link>
        ))}
      </div>
    </nav>
  );
}

/** Motes of light rising through the hero. Fixed positions so server and client match. */
function Motes() {
  const motes = [
    [8, 0, 11, 30], [18, 3.5, 9, -20], [27, 7, 12, 40], [36, 1.5, 10, -30], [45, 5, 13, 20],
    [55, 2.5, 9, -40], [63, 8, 11, 30], [72, 4, 12, -20], [81, 6.5, 10, 35], [90, 1, 13, -25],
  ];
  return (
    <div className="motes" aria-hidden="true">
      {motes.map(([left, delay, dur, dx], i) => (
        <span key={i} style={{ left: `${left}%`, "--d": `${delay}s`, "--t": `${dur}s`, "--dx": `${dx}px` } as React.CSSProperties} />
      ))}
    </div>
  );
}

/** Illustration of a revision. Labelled as an example; it is not anyone's data. */
function RevisionVignette() {
  return (
    <section aria-labelledby="vignette-title" className="mx-auto grid max-w-5xl items-center gap-12 lg:grid-cols-[1fr_1.1fr]">
      <div className="text-center lg:text-left" data-reveal="left">
        <p className="text-xs font-semibold tracking-[0.3em] text-accent-foreground uppercase">What feedback feels like</p>
        <h2 id="vignette-title" className="mt-4 font-display text-4xl leading-tight font-semibold tracking-tight sm:text-5xl">
          Notes in the margin, <em className="font-medium text-primary">not a red pen.</em>
        </h2>
        <p className="mx-auto mt-4 max-w-md text-muted-foreground lg:mx-0">
          You get one priority fix, quotes from your own words and six clear scores. Then you rewrite it and see
          exactly what changed.
        </p>
      </div>
      <div className="group/vig relative mx-auto w-full max-w-md" aria-hidden="true" data-reveal="right">
        <div className="absolute inset-0 translate-x-3 translate-y-4 rotate-3 rounded-3xl border bg-secondary transition-transform duration-700 group-hover/vig:translate-x-6 group-hover/vig:rotate-6" />
        <div className="relative -rotate-1 rounded-3xl border bg-card p-6 shadow-lifted transition-transform duration-700 group-hover/vig:-translate-y-2 group-hover/vig:rotate-0 motion-reduce:transition-none">
          <p className="text-[10px] font-semibold tracking-[0.25em] text-muted-foreground uppercase">Example · Draft 1</p>
          <p className="mt-3 font-display text-xl leading-snug">
            Inflation is when the{" "}
            <span className="underline decoration-ring decoration-wavy decoration-1 underline-offset-4">aggregate price level rises</span>{" "}
            over time, eroding purchasing power…
          </p>
          <div className="mt-4 rounded-2xl border-l-2 border-ring bg-accent px-4 py-3 text-sm text-accent-foreground">
            <span className="font-semibold">Priority fix:</span> your reader is twelve. Swap the jargon for something
            they buy every week.
          </div>
          <div className="mt-5 flex items-center justify-between border-t pt-4 text-sm">
            <span className="text-muted-foreground">After revising</span>
            <span className="flex items-center gap-2">
              <span className="rounded-full bg-band-mostly px-2.5 py-1 text-xs font-medium text-band-mostly-foreground opacity-70">
                Mostly clear
              </span>
              <ArrowRight className="size-3.5 text-muted-foreground" />
              <span className="rounded-full bg-band-clear px-2.5 py-1 text-xs font-medium text-band-clear-foreground">Clear</span>
            </span>
          </div>
        </div>
      </div>
    </section>
  );
}
