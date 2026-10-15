// Pure helpers for deleting an answer together with its revisions.

export interface AttemptLink {
  id: string;
  user_id: string;
  parent_attempt_id: string | null;
}

/** True only when the attempt exists and belongs to this user. */
export function canDeleteAttempt(attempt: AttemptLink | null | undefined, userId: string): boolean {
  return Boolean(attempt && attempt.user_id === userId);
}

/**
 * The attempt plus every revision that descends from it, deepest first, so
 * children are removed before their parents.
 */
export function collectDescendants(rootId: string, attempts: AttemptLink[]): string[] {
  const children = new Map<string, string[]>();
  for (const a of attempts) {
    if (!a.parent_attempt_id) continue;
    children.set(a.parent_attempt_id, [...(children.get(a.parent_attempt_id) ?? []), a.id]);
  }
  const ordered: string[] = [];
  const seen = new Set<string>();
  const visit = (id: string) => {
    if (seen.has(id)) return; // guards against bad data loops
    seen.add(id);
    for (const child of children.get(id) ?? []) visit(child);
    ordered.push(id);
  };
  visit(rootId);
  return ordered;
}
