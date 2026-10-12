import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { RetryState } from "@/components/retry-state";
import { getPublishedChallenges } from "@/lib/challenges";
import { pickForDate, todayInAppTimezone } from "@/lib/scoring";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const challenges = await getPublishedChallenges();
  const today = challenges ? pickForDate(challenges, todayInAppTimezone()) : undefined;

  return (
    <div className="space-y-8">
      <section className="space-y-2 pt-2">
        <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">
          Get better at explaining things.
        </h1>
        <p className="text-muted-foreground">
          Explain one idea to one person. Get honest feedback. Revise it. Watch it get clearer.
        </p>
      </section>

      {challenges === null ? (
        <RetryState message="We couldn't load today's challenge. Please try again." />
      ) : !today ? (
        <p className="rounded-xl border bg-card p-6 text-sm text-muted-foreground">
          No challenges yet. Check back soon.
        </p>
      ) : (
        <section className="rounded-2xl border bg-card p-5 shadow-sm sm:p-6">
          <p className="text-xs font-medium uppercase tracking-wider text-primary">
            Today&apos;s challenge
          </p>
          <h2 className="mt-2 text-xl font-semibold leading-snug">{today.title}</h2>
          <p className="mt-3 leading-relaxed">{today.prompt}</p>
          <div className="mt-4">
            <Badge variant="secondary">For: {today.audience}</Badge>
          </div>
          <Link
            href={`/challenge/${today.slug}`}
            className={buttonVariants({ size: "lg", className: "mt-6 h-12 w-full text-base" })}
          >
            Start
          </Link>
        </section>
      )}

      <p className="text-center text-sm">
        <Link
          href="/challenges"
          className="text-muted-foreground underline underline-offset-4 hover:text-foreground"
        >
          Browse all challenges
        </Link>
        <span aria-hidden="true" className="mx-2 text-muted-foreground">
          ·
        </span>
        <Link
          href="/why"
          className="text-muted-foreground underline underline-offset-4 hover:text-foreground"
        >
          Why bother?
        </Link>
      </p>
    </div>
  );
}
