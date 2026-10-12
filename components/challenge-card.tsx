import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import type { Challenge } from "@/lib/types";

export function difficultyLabel(difficulty: number): string {
  if (difficulty <= 1) return "Easy";
  if (difficulty === 2) return "Medium";
  return "Hard";
}

export function ChallengeCard({ challenge }: { challenge: Challenge }) {
  return (
    <Link
      href={`/challenge/${challenge.slug}`}
      className="block rounded-xl border bg-card p-4 transition-colors hover:border-primary/40 hover:bg-accent/30 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
    >
      <h3 className="font-medium leading-snug">{challenge.title}</h3>
      <p className="mt-1 line-clamp-2 text-sm text-muted-foreground">{challenge.prompt}</p>
      <div className="mt-3 flex flex-wrap gap-1.5">
        <Badge variant="secondary">{challenge.type}</Badge>
        <Badge variant="outline">{difficultyLabel(challenge.difficulty)}</Badge>
      </div>
    </Link>
  );
}
