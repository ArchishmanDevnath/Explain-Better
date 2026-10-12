import { ChallengeList } from "@/components/challenge-list";
import { RetryState } from "@/components/retry-state";
import { getPublishedChallenges } from "@/lib/challenges";

export const dynamic = "force-dynamic";
export const metadata = { title: "All challenges" };

export default async function ChallengesPage() {
  const challenges = await getPublishedChallenges();
  return (
    <div className="space-y-5">
      <h1 className="text-2xl font-semibold tracking-tight">All challenges</h1>
      {challenges === null ? (
        <RetryState message="We couldn't load the challenges. Please try again." />
      ) : (
        <ChallengeList challenges={challenges} />
      )}
    </div>
  );
}
