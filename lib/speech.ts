// Speaking-pace helpers for voice answers. Pure functions (unit tested).

export const VOICE_MAX_SECONDS = 300;

export const VOICE_LANGUAGES = [
  { code: "en-IN", label: "English (India)" },
  { code: "en-US", label: "English (US)" },
  { code: "en-GB", label: "English (UK)" },
] as const;

/** Words per minute, rounded. Null when there is too little speech to say anything. */
export function wordsPerMinute(words: number, seconds: number | null | undefined): number | null {
  if (!seconds || seconds < 5 || words <= 0) return null;
  return Math.round((words / seconds) * 60);
}

/** One friendly line about pace. A guide, never a score. */
export function paceMessage(wpm: number | null): string {
  if (wpm === null) return "Not enough speech to work out a pace this time.";
  if (wpm < 110) return "That's an unhurried pace. Slower can feel very clear, so this is just a guide.";
  if (wpm <= 170) return "That's around a comfortable conversational pace (about 120 to 160 words a minute).";
  return "That's on the quick side. Slowing down a little can help listeners keep up. Just a guide.";
}

/** Join dictated text onto what is already in the box. */
export function appendDictation(current: string, addition: string): string {
  const add = addition.trim();
  if (!add) return current;
  if (!current.trim()) return add;
  return /\s$/.test(current) ? current + add : `${current} ${add}`;
}
