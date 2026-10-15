import { createHash } from "node:crypto";
import { CHALLENGE_TYPE_KEYS } from "@/lib/challenge-types";
import { slugify } from "@/lib/slug";

/** SHA-256 of JSON.stringify(first 40 challenges) when the new types were added. They must never change. */
export const ORIGINAL_40_SHA256 = "9397d470488ddd46fd097dafed0f09db3ae714b01f146bbadf7f56f354638f95";
export const ORIGINAL_COUNT = 40;

const FIELDS = ["title", "prompt", "type", "topic", "difficulty", "audience"] as const;
const PROMPT_MIN_WORDS = 8;
const PROMPT_MAX_WORDS = 70;

export interface ValidationResult {
  errors: string[];
  byType: Record<string, number>;
  byTopic: Record<string, number>;
  byDifficulty: Record<string, number>;
  total: number;
}

function tally(items: Record<string, unknown>[], key: string): Record<string, number> {
  const out: Record<string, number> = {};
  for (const item of items) out[String(item[key])] = (out[String(item[key])] ?? 0) + 1;
  return out;
}

/** Checks docs/challenges.json content. Pass the raw file text. */
export function validateChallenges(text: string): ValidationResult {
  const errors: string[] = [];
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    return { errors: ["challenges.json is not valid JSON"], byType: {}, byTopic: {}, byDifficulty: {}, total: 0 };
  }
  if (!Array.isArray(data)) {
    return { errors: ["challenges.json must be an array"], byType: {}, byTopic: {}, byDifficulty: {}, total: 0 };
  }
  const items = data as Record<string, unknown>[];
  const titles = new Set<string>();
  const slugs = new Set<string>();
  const allowed = new Set<string>(CHALLENGE_TYPE_KEYS);

  items.forEach((c, i) => {
    const at = `#${i + 1}${typeof c?.title === "string" ? ` "${c.title}"` : ""}`;
    for (const field of FIELDS) {
      if (c?.[field] === undefined || c[field] === "") errors.push(`${at}: missing ${field}`);
    }
    const extra = Object.keys(c ?? {}).filter((k) => !(FIELDS as readonly string[]).includes(k));
    if (extra.length) errors.push(`${at}: unexpected field(s) ${extra.join(", ")}`);
    if (typeof c.title === "string") {
      if (titles.has(c.title)) errors.push(`${at}: duplicate title`);
      titles.add(c.title);
      const slug = slugify(c.title);
      if (slugs.has(slug)) errors.push(`${at}: duplicate slug "${slug}"`);
      slugs.add(slug);
    }
    if (!Number.isInteger(c.difficulty) || (c.difficulty as number) < 1 || (c.difficulty as number) > 3) {
      errors.push(`${at}: difficulty must be 1, 2 or 3`);
    }
    if (typeof c.type !== "string" || !allowed.has(c.type)) errors.push(`${at}: unknown type "${String(c.type)}"`);
    if (typeof c.audience !== "string" || !c.audience.trim()) errors.push(`${at}: audience is empty`);
    if (typeof c.prompt === "string") {
      const words = c.prompt.trim().split(/\s+/).length;
      if (words < PROMPT_MIN_WORDS || words > PROMPT_MAX_WORDS) {
        errors.push(`${at}: prompt has ${words} words (allowed ${PROMPT_MIN_WORDS}-${PROMPT_MAX_WORDS})`);
      }
    }
  });

  const hash = createHash("sha256").update(JSON.stringify(items.slice(0, ORIGINAL_COUNT))).digest("hex");
  if (hash !== ORIGINAL_40_SHA256) errors.push(`The first ${ORIGINAL_COUNT} challenges were changed. Restore them.`);

  return {
    errors,
    byType: tally(items, "type"),
    byTopic: tally(items, "topic"),
    byDifficulty: tally(items, "difficulty"),
    total: items.length,
  };
}
