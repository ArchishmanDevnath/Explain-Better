// Shared by the Writer and "Edit answer", so both use the same draft.

export function draftKey(challengeId: string, parentAttemptId?: string | null): string {
  return parentAttemptId ? `eb:draft:${challengeId}:${parentAttemptId}` : `eb:draft:${challengeId}`;
}

export function writeLocalDraft(key: string, value: string) {
  try {
    if (value) localStorage.setItem(key, value);
    else localStorage.removeItem(key);
  } catch {
    // Storage full or blocked: the database copy still works.
  }
}
