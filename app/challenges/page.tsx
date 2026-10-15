import { ChallengeList } from "@/components/challenge-list";
import { RetryState } from "@/components/retry-state";
import { getPublishedChallenges } from "@/lib/challenges";

export const dynamic = "force-dynamic";
export const metadata = { title: "All challenges" };

export default async function ChallengesPage() {
  const challenges = await getPublishedChallenges();
  return (
    <div className="animate-rise space-y-8">
      <header className="max-w-2xl space-y-2">
        <h1 className="font-display text-3xl font-semibold tracking-tight sm:text-4xl">All challenges</h1>
        <p className="text-muted-foreground">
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
