// Resume support for the golden run: finished items are saved after each one,
// so a re-run skips them. Stores AI results only; golden scores stay in docs/.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";

export type SavedResult = {
  ai: Record<string, number>;
  aiFeedback: string;
  responses: number;
  invalidResponses: number;
  latencyMs: number;
  model: string | null;
  savedAt: string;
};

export type Partial = Record<string, SavedResult>;

export const goldenKey = (id: number, label: string) => `${id}${label}`;

/** Waits before retrying an item after a provider_error. */
export const ITEM_RETRY_DELAYS_MS = [20_000, 40_000, 60_000];
export const MAX_CONSECUTIVE_FAILED_ITEMS = 3;

export function loadPartial(path: string): Partial {
  if (!existsSync(path)) return {};
  try {
    return JSON.parse(readFileSync(path, "utf8")) as Partial;
  } catch {
    return {};
  }
}

export function savePartial(path: string, partial: Partial) {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, JSON.stringify(partial, null, 2));
}

/** Items still to run, in order, skipping finished ones. */
export function pendingItems<T extends { id: number; answers: { label: string }[] }>(
  items: T[],
  partial: Partial,
): { item: T; answer: T["answers"][number] }[] {
  return items.flatMap((item) =>
    item.answers
      .filter((answer) => !partial[goldenKey(item.id, answer.label)])
      .map((answer) => ({ item, answer })),
  );
}

/** Counts consecutive failed items; reset by a success. */
export function failureStreak() {
  let streak = 0;
  return {
    record(ok: boolean) {
      streak = ok ? 0 : streak + 1;
      return streak;
    },
    get value() {
      return streak;
    },
  };
}
