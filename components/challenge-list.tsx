"use client";

import { Search, X } from "lucide-react";
import { useState } from "react";
import { ChallengeCard, difficultyLabel } from "@/components/challenge-card";
import { CHALLENGE_TYPE_KEYS, challengeTypeInfo } from "@/lib/challenge-types";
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
        "press inline-flex h-11 shrink-0 items-center gap-1.5 rounded-full border px-4 text-sm whitespace-nowrap transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
        active
          ? "border-primary bg-primary text-primary-foreground shadow-soft"
          : "bg-card text-foreground hover:border-primary/30 hover:bg-accent/50",
      )}
    >
      {children}
    </button>
  );
}

/** Known types first in a fixed order, then any unknown ones alphabetically. */
function orderTypes(types: string[]): string[] {
  const known = CHALLENGE_TYPE_KEYS.filter((k) => types.includes(k));
  const unknown = types.filter((t) => !(CHALLENGE_TYPE_KEYS as string[]).includes(t)).sort();
  return [...known, ...unknown];
}

export function ChallengeList({ challenges }: { challenges: Challenge[] }) {
  const [type, setType] = useState<string | null>(null);
  const [difficulty, setDifficulty] = useState<string | null>(null);
  const [query, setQuery] = useState("");

  if (challenges.length === 0) {
    return (
      <p className="rounded-2xl border border-dashed bg-card p-8 text-center text-sm text-muted-foreground">
        No challenges yet. Check back soon.
      </p>
    );
  }

  const types = orderTypes([...new Set(challenges.map((c) => c.type))]);
  const difficulties = ["Easy", "Medium", "Hard"].filter((d) =>
    challenges.some((c) => difficultyLabel(c.difficulty) === d),
  );
  const q = query.trim().toLowerCase();
  const shown = challenges.filter(
    (c) =>
      (!type || c.type === type) &&
      (!difficulty || difficultyLabel(c.difficulty) === difficulty) &&
      (!q || c.title.toLowerCase().includes(q) || c.prompt.toLowerCase().includes(q)),
  );

  return (
    <div className="space-y-6">
      <div className="space-y-3">
        <div className="relative">
          <label htmlFor="challenge-search" className="sr-only">
            Search challenges
          </label>
          <Search
            aria-hidden="true"
            className="pointer-events-none absolute top-1/2 left-4 size-4 -translate-y-1/2 text-muted-foreground"
          />
          <input
            id="challenge-search"
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search by title or prompt"
            className="h-12 w-full rounded-2xl border border-input bg-card pr-4 pl-11 text-base shadow-soft outline-none transition-[border-color,box-shadow] duration-200 placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/40"
          />
        </div>
        <div
          className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none] sm:mx-0 sm:flex-wrap sm:overflow-visible sm:px-0"
          role="group"
          aria-label="Filter by type"
        >
          <Chip active={type === null} onClick={() => setType(null)}>
            All types
          </Chip>
          {types.map((t) => {
            const info = challengeTypeInfo(t);
            const Icon = info.icon;
            return (
              <Chip key={t} active={type === t} onClick={() => setType(type === t ? null : t)}>
                <Icon aria-hidden="true" className="size-4" />
                {info.label}
              </Chip>
            );
          })}
        </div>
        <div className="flex flex-wrap gap-2" role="group" aria-label="Filter by difficulty">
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
        {type && challengeTypeInfo(type).blurb && (
          <p className="text-sm text-muted-foreground">{challengeTypeInfo(type).blurb}</p>
        )}
      </div>

      {shown.length === 0 ? (
        <div className="rounded-2xl border border-dashed bg-card p-8 text-center">
          <p className="text-sm text-muted-foreground">
            Nothing matches those filters. Try another combination.
          </p>
          <button
            type="button"
            onClick={() => {
              setType(null);
              setDifficulty(null);
              setQuery("");
            }}
            className="mt-3 inline-flex min-h-11 items-center gap-1.5 rounded-full px-4 text-sm font-medium text-primary hover:underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
          >
            <X aria-hidden="true" className="size-4" />
            Clear filters
          </button>
        </div>
      ) : (
        <>
          <p className="text-xs text-muted-foreground" aria-live="polite">
            {shown.length} {shown.length === 1 ? "challenge" : "challenges"}
          </p>
          <ul className="grid gap-4 sm:grid-cols-2">
            {shown.map((c, i) => (
              <li key={c.id} className="animate-rise" style={{ "--i": Math.min(i, 12) } as React.CSSProperties}>
                <ChallengeCard challenge={c} />
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}
