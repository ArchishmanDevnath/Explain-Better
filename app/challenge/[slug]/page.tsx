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
      <section className="glint animate-rise relative overflow-hidden rounded-[2rem] border bg-card p-6 shadow-soft sm:p-10">
        <div aria-hidden="true" className="orbit-art text-primary opacity-50" />
        <div className="flex flex-wrap gap-2">
          <TypeBadge type={challenge.type} />
          <DifficultyBadge difficulty={challenge.difficulty} />
        </div>
        <h1 className="mt-5 font-display text-[2.4rem] leading-[1.05] font-semibold tracking-tight sm:text-5xl">
          {challenge.title}
        </h1>
        <p className="mt-4 text-lg leading-relaxed whitespace-pre-line">{challenge.prompt}</p>
        <div className="mt-6 flex items-center gap-3 border-t pt-5">
          <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-accent text-accent-foreground">
            <Users aria-hidden="true" className="size-4" />
          </span>
          <p className="leading-tight">
            <span className="block text-[11px] font-semibold tracking-[0.2em] text-muted-foreground uppercase">You&apos;re explaining to</span>
            <span className="font-display text-xl font-semibold italic">{challenge.audience}</span>
          </p>
        </div>
      </section>
      <div className="animate-rise" style={{ "--i": 1 } as React.CSSProperties}>
        <Writer challenge={challenge} />
      </div>
    </div>
  );
}
