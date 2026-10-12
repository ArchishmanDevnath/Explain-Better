"use client";

import { useState } from "react";
import { ChallengeCard, difficultyLabel } from "@/components/challenge-card";
import type { Challenge } from "@/lib/types";
import { cn } from "@/lib/utils";

function Chip({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={cn(
        "rounded-full border px-3 py-1.5 text-sm capitalize transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
        active ? "border-primary bg-primary text-primary-foreground" : "bg-card hover:bg-accent/40",
      )}
    >
      {children}
    </button>
  );
}

export function ChallengeList({ challenges }: { challenges: Challenge[] }) {
  const [type, setType] = useState<string | null>(null);
  const [difficulty, setDifficulty] = useState<string | null>(null);

  if (challenges.length === 0) {
    return <p className="text-sm text-muted-foreground">No challenges yet. Check back soon.</p>;
  }

  const types = [...new Set(challenges.map((c) => c.type))].sort();
  const difficulties = ["Easy", "Medium", "Hard"].filter((d) =>
    challenges.some((c) => difficultyLabel(c.difficulty) === d),
  );
  const shown = challenges.filter(
    (c) =>
      (!type || c.type === type) && (!difficulty || difficultyLabel(c.difficulty) === difficulty),
  );

  return (
    <div className="space-y-5">
      <div className="space-y-2">
        <div className="flex flex-wrap gap-2">
          <Chip active={type === null} onClick={() => setType(null)}>
            All types
          </Chip>
          {types.map((t) => (
            <Chip key={t} active={type === t} onClick={() => setType(type === t ? null : t)}>
              {t}
            </Chip>
          ))}
        </div>
        <div className="flex flex-wrap gap-2">
          <Chip active={difficulty === null} onClick={() => setDifficulty(null)}>
            Any level
          </Chip>
          {difficulties.map((d) => (
            <Chip
              key={d}
              active={difficulty === d}
              onClick={() => setDifficulty(difficulty === d ? null : d)}
            >
              {d}
            </Chip>
          ))}
        </div>
      </div>

      {shown.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          Nothing matches those filters. Try another combination.
        </p>
      ) : (
        <div className="grid gap-3">
          {shown.map((c) => (
            <ChallengeCard key={c.id} challenge={c} />
          ))}
        </div>
      )}
    </div>
  );
}
