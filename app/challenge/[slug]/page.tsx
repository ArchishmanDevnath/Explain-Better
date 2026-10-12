import { notFound } from "next/navigation";
import { Badge } from "@/components/ui/badge";
import { RetryState } from "@/components/retry-state";
import { Writer } from "@/components/writer";
import { getChallengeBySlug } from "@/lib/challenges";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: PageProps<"/challenge/[slug]">) {
  const challenge = await getChallengeBySlug((await params).slug);
  return challenge
    ? { title: challenge.title, description: challenge.prompt, openGraph: { title: challenge.title, description: challenge.prompt } }
    : { title: "Challenge" };
}

export default async function ChallengePage({ params }: PageProps<"/challenge/[slug]">) {
  const { slug } = await params;
  const challenge = await getChallengeBySlug(slug);
  if (challenge === undefined) notFound();
  if (challenge === null) {
    return <RetryState message="We couldn't load this challenge. Please try again." />;
  }

  return (
    <div className="space-y-6">
      <section className="space-y-3">
        <h1 className="text-2xl font-semibold leading-snug tracking-tight">{challenge.title}</h1>
        <p className="leading-relaxed">{challenge.prompt}</p>
        <Badge variant="secondary">Explaining to: {challenge.audience}</Badge>
      </section>
      <Writer challenge={challenge} />
    </div>
  );
}
