import { ChallengeList } from "@/components/challenge-list";
import { RetryState } from "@/components/retry-state";
import { getPublishedChallenges } from "@/lib/challenges";

export const dynamic = "force-dynamic";
export const metadata = { title: "All challenges" };

export default async function ChallengesPage() {
  const challenges = await getPublishedChallenges();
  return (
    <div className="space-y-10">
      <header className="relative isolate mx-auto max-w-2xl animate-rise space-y-4 text-center">
        <div className="hero-glow opacity-70" aria-hidden="true" />
        <p className="ornament mx-auto max-w-xs text-xs font-semibold tracking-[0.3em] uppercase">
          <span className="text-accent-foreground">The library</span>
        </p>
        <h1 className="font-display text-[2.75rem] leading-none font-semibold tracking-tight sm:text-6xl">
          {challenges?.length ? (
            <>
              {challenges.length} ideas, <em className="font-medium text-primary">one person each.</em>
            </>
          ) : (
            "All challenges"
          )}
        </h1>
        <p className="text-lg text-muted-foreground">
          Pick one idea and one person. Each challenge has a twist that makes you think about how to explain it.
        </p>
      </header>
      {challenges === null ? (
        <RetryState message="We couldn't load the challenges. Please try again." />
      ) : (
        <ChallengeList challenges={challenges} />
      )}
    </div>
  );
}
