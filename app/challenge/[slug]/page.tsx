import { ArrowLeft, Users } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { DifficultyBadge, TypeBadge } from "@/components/challenge-card";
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
    return (
      <div className="mx-auto max-w-2xl">
        <RetryState message="We couldn't load this challenge. Please try again." />
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <Link
        href="/challenges"
        className="inline-flex min-h-11 items-center gap-1.5 rounded text-sm text-muted-foreground hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
      >
        <ArrowLeft aria-hidden="true" className="size-4" />
        All challenges
      </Link>
      <section className="animate-rise rounded-3xl border bg-card p-6 shadow-soft sm:p-8">
        <div className="flex flex-wrap gap-2">
          <TypeBadge type={challenge.type} />
          <DifficultyBadge difficulty={challenge.difficulty} />
        </div>
        <h1 className="mt-4 font-display text-2xl leading-snug font-semibold tracking-tight sm:text-3xl">
          {challenge.title}
        </h1>
        <p className="mt-3 text-lg leading-relaxed whitespace-pre-line">{challenge.prompt}</p>
        <p className="mt-5 inline-flex items-center gap-2 rounded-full bg-secondary px-3 py-1.5 text-sm text-secondary-foreground">
          <Users aria-hidden="true" className="size-4 shrink-0" />
          Explaining to: {challenge.audience}
        </p>
      </section>
      <div className="animate-rise" style={{ "--i": 1 } as React.CSSProperties}>
        <Writer challenge={challenge} />
      </div>
    </div>
  );
}
