import { METRICS, type MetricName } from "@/lib/generated/rubric";
import { todayInAppTimezone } from "@/lib/scoring";

/** Average score per metric, or null for a metric with no data. */
export function averagePerMetric(
  scoreSets: Record<MetricName, number>[],
): Record<MetricName, number | null> {
  return Object.fromEntries(
    METRICS.map((m) => {
      const values = scoreSets.map((s) => s[m]).filter((v) => typeof v === "number");
      const avg = values.length ? values.reduce((a, b) => a + b, 0) / values.length : null;
      return [m, avg === null ? null : Math.round(avg * 10) / 10];
    }),
  ) as Record<MetricName, number | null>;
}

/**
 * Consecutive days (in the app's time zone) with at least one attempt, ending
 * today, or yesterday if nothing has been written yet today.
 */
export function streakDays(timestamps: string[], now: Date = new Date()): number {
  const days = new Set(timestamps.map((t) => todayInAppTimezone(new Date(t))));
  const dayMs = 86_400_000;
  let cursor = Date.parse(`${todayInAppTimezone(now)}T00:00:00Z`);
  const key = (ms: number) => new Date(ms).toISOString().slice(0, 10);
  if (!days.has(key(cursor))) cursor -= dayMs;
  let streak = 0;
  while (days.has(key(cursor))) {
    streak++;
    cursor -= dayMs;
  }
  return streak;
}
