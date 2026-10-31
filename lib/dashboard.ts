// Pure helpers for the personal dashboard. Everything is derived from the person's own
// attempts and feedback; nothing here is sample data.
import type { Band } from "@/lib/constants";
import type { MetricName } from "@/lib/generated/rubric";
import { todayInAppTimezone } from "@/lib/scoring";

export type DashFeedback = { band: Band; overall: number; scores: Record<MetricName, number> };

export type DashItem = {
  id: string;
  createdAt: string;
  parentId: string | null;
  title: string;
  slug: string | null;
  feedback: DashFeedback | null;
};

export type ChainStatus = "needs_feedback" | "ready_to_revise" | "revised";

export type Chain = {
  rootId: string;
  title: string;
  slug: string | null;
  /** Oldest first. */
  versions: DashItem[];
  latest: DashItem;
  status: ChainStatus;
  /** Latest scored overall minus first scored overall, when there are two scored versions. */
  gain: number | null;
};

/** Groups each original answer with its revisions. Newest activity first. */
export function buildChains(items: DashItem[]): Chain[] {
  const byId = new Map(items.map((i) => [i.id, i]));
  const rootOf = (item: DashItem) => {
    let cur = item;
    const seen = new Set<string>();
    while (cur.parentId && byId.has(cur.parentId) && !seen.has(cur.id)) {
      seen.add(cur.id);
      cur = byId.get(cur.parentId)!;
    }
    return cur;
  };
  const groups = new Map<string, DashItem[]>();
  for (const item of items) {
    const root = rootOf(item);
    groups.set(root.id, [...(groups.get(root.id) ?? []), item]);
  }
  const chains: Chain[] = [];
  for (const [rootId, versions] of groups) {
    versions.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
    const latest = versions[versions.length - 1];
    const root = byId.get(rootId)!;
    const scored = versions.filter((v) => v.feedback);
    const hasScoredRevision = versions.some((v) => v.parentId && v.feedback);
    const status: ChainStatus = !latest.feedback ? "needs_feedback" : hasScoredRevision ? "revised" : "ready_to_revise";
    const gain =
      scored.length >= 2
        ? Math.round((Number(scored[scored.length - 1].feedback!.overall) - Number(scored[0].feedback!.overall)) * 10) / 10
        : null;
    chains.push({ rootId, title: root.title, slug: root.slug, versions, latest, status, gain });
  }
  return chains.sort((a, b) => b.latest.createdAt.localeCompare(a.latest.createdAt));
}

/** Answers per day for the last `weeks` weeks, oldest first, ending today (app time zone). */
export function activityGrid(timestamps: string[], weeks = 12, now: Date = new Date()) {
  const counts = new Map<string, number>();
  for (const t of timestamps) {
    const day = todayInAppTimezone(new Date(t));
    counts.set(day, (counts.get(day) ?? 0) + 1);
  }
  const today = Date.parse(`${todayInAppTimezone(now)}T00:00:00Z`);
  const days: { date: string; count: number }[] = [];
  for (let i = weeks * 7 - 1; i >= 0; i--) {
    const date = new Date(today - i * 86_400_000).toISOString().slice(0, 10);
    days.push({ date, count: counts.get(date) ?? 0 });
  }
  return days;
}

/** Strongest and weakest skill from per-metric averages (null when there is no data). */
export function skillExtremes(averages: Record<MetricName, number | null>) {
  const entries = (Object.entries(averages) as [MetricName, number | null][]).filter(
    (e): e is [MetricName, number] => e[1] !== null,
  );
  if (entries.length === 0) return null;
  const sorted = [...entries].sort((a, b) => b[1] - a[1]);
  const [strongest, weakest] = [sorted[0], sorted[sorted.length - 1]];
  if (strongest[1] === weakest[1]) return null;
  return { strongest: { metric: strongest[0], score: strongest[1] }, weakest: { metric: weakest[0], score: weakest[1] } };
}

/** "Good morning" etc., in the app's time zone. */
export function greeting(now: Date = new Date(), timeZone = "Asia/Kolkata") {
  const hour = Number(new Intl.DateTimeFormat("en-GB", { hour: "numeric", hourCycle: "h23", timeZone }).format(now));
  if (hour < 5) return "Still up";
  if (hour < 12) return "Good morning";
  if (hour < 17) return "Good afternoon";
  return "Good evening";
}
