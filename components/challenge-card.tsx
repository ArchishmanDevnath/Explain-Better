import { ArrowRight } from "lucide-react";
import Link from "next/link";
import { challengeTypeInfo } from "@/lib/challenge-types";
import type { Challenge } from "@/lib/types";
import { cn } from "@/lib/utils";

export function difficultyLabel(difficulty: number): string {
  if (difficulty <= 1) return "Easy";
  if (difficulty === 2) return "Medium";
  return "Hard";
}

/** Type badge with its icon; shared by cards, the landing page and the challenge page. */
export function TypeBadge({ type, className }: { type: string; className?: string }) {
  const info = challengeTypeInfo(type);
  const Icon = info.icon;
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full bg-accent px-2.5 py-1 text-xs font-medium text-accent-foreground",
        className,
      )}
    >
      <Icon aria-hidden="true" className="size-3.5" />
      {info.label}
    </span>
  );
}

/** Three small pips: filled up to the difficulty. */
export function DifficultyBadge({ difficulty }: { difficulty: number }) {
  const label = difficultyLabel(difficulty);
  const filled = Math.min(3, Math.max(1, difficulty));
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs text-muted-foreground">
      <span aria-hidden="true" className="flex gap-0.5">
        {[1, 2, 3].map((n) => (
          <span key={n} className={cn("size-1.5 rounded-full", n <= filled ? "bg-primary" : "bg-border")} />
        ))}
      </span>
      {label}
    </span>
  );
}

export function ChallengeCard({ challenge }: { challenge: Challenge }) {
  return (
    <Link
      href={`/challenge/${challenge.slug}`}
      data-tilt="5"
      className="glint group flex h-full flex-col overflow-hidden rounded-3xl border bg-card p-5 shadow-soft hover:border-primary/30 hover:shadow-lifted sm:p-6 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
    >
      <div className="flex flex-wrap gap-1.5">
        <TypeBadge type={challenge.type} />
        <DifficultyBadge difficulty={challenge.difficulty} />
      </div>
      <h3 className="mt-4 font-display text-2xl leading-tight font-semibold tracking-tight transition-colors group-hover:text-primary">{challenge.title}</h3>
      <p className="mt-1.5 line-clamp-3 flex-1 text-sm leading-relaxed whitespace-pre-line text-muted-foreground">
        {challenge.prompt}
      </p>
      <p className="mt-5 flex items-center justify-between gap-3 border-t pt-4 text-xs text-muted-foreground">
        <span className="truncate">For: {challenge.audience}</span>
        <ArrowRight
          aria-hidden="true"
          className="size-4 shrink-0 text-primary transition-transform duration-200 group-hover:translate-x-0.5 motion-reduce:transition-none"
        />
      </p>
    </Link>
  );
}
