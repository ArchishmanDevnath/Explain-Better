/**
 * Pick a random challenge the person hasn't tried and isn't on now.
 * Falls back to any other challenge, then to null if there is none.
 */
export function pickAnotherChallenge(
  slugs: string[],
  attemptedSlugs: Iterable<string>,
  currentSlug: string | null,
  random: () => number = Math.random,
): string | null {
  const attempted = new Set(attemptedSlugs);
  const others = slugs.filter((s) => s !== currentSlug);
  const fresh = others.filter((s) => !attempted.has(s));
  const pool = fresh.length ? fresh : others;
  if (pool.length === 0) return null;
  return pool[Math.floor(random() * pool.length)] ?? pool[0];
}
