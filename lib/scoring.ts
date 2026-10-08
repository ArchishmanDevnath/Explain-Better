import {
  APP_TIMEZONE,
  BAND_CLEAR_MIN,
  BAND_MOSTLY_CLEAR_MIN,
  type Band,
} from "@/lib/constants";

/** Mean of the scores, rounded to one decimal. */
export function computeOverall(scores: Record<string, number>): number {
  const values = Object.values(scores);
  if (values.length === 0) return 0;
  const mean = values.reduce((sum, v) => sum + v, 0) / values.length;
  return Math.round(mean * 10) / 10;
}

/** Band from the (already rounded) overall score. */
export function bandFor(overall: number): Band {
  if (overall >= BAND_CLEAR_MIN) return "Clear";
  if (overall >= BAND_MOSTLY_CLEAR_MIN) return "Mostly clear";
  return "Needs work";
}

export function countWords(text: string): number {
  const trimmed = text.trim();
  return trimmed ? trimmed.split(/\s+/).length : 0;
}

/** Today's date (YYYY-MM-DD) in the app's time zone. */
export function todayInAppTimezone(now: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: APP_TIMEZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
}

/** Start of today in the app's time zone, as an ISO timestamp. */
export function startOfAppDayIso(now: Date = new Date()): string {
  // Asia/Kolkata has a fixed +05:30 offset (no daylight saving).
  return new Date(`${todayInAppTimezone(now)}T00:00:00+05:30`).toISOString();
}

/** Pick one item per day, the same for everyone on that date. */
export function pickForDate<T>(items: T[], dateYmd: string): T | undefined {
  if (items.length === 0) return undefined;
  const dayNumber = Math.floor(Date.parse(`${dateYmd}T00:00:00Z`) / 86_400_000);
  return items[dayNumber % items.length];
}
