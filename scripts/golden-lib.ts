// Shared helpers for the LIVE golden-set scripts. Test harness only:
// golden_set.json is never used by the app or its prompts.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { createInterface } from "node:readline/promises";

export type GoldenAnswer = {
  label: string;
  type: string;
  text: string;
  scores: Record<string, number>;
  feedback: string;
};
export type GoldenItem = { id: number; prompt: string; answers: GoldenAnswer[] };

export function loadGoldenSet(): GoldenItem[] {
  const raw = readFileSync(join(process.cwd(), "docs/golden_set.json"), "utf8");
  return (JSON.parse(raw) as { items: GoldenItem[] }).items;
}

/** Golden items only have a prompt; take the audience from the matching challenge. */
export function audienceFor(prompt: string): string {
  const raw = readFileSync(join(process.cwd(), "docs/challenges.json"), "utf8");
  const challenges = JSON.parse(raw) as { prompt: string; audience: string }[];
  return (
    challenges.find((c) => c.prompt.trim() === prompt.trim())?.audience ??
    "the audience described in the challenge"
  );
}

export function argValue(name: string): string | undefined {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? process.argv[i + 1] : undefined;
}

export function hasFlag(name: string): boolean {
  return process.argv.includes(`--${name}`);
}

export const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Warn about live calls and ask for confirmation unless --yes was passed. */
export async function confirmLiveRun(calls: number, pauseMs: number): Promise<boolean> {
  const model = process.env.AI_FEEDBACK_MODEL || "(AI_FEEDBACK_MODEL not set)";
  console.log("");
  console.log("WARNING: this makes REAL calls to the Google Gemini API.");
  console.log(`  Model: ${model}`);
  console.log(`  About ${calls} answers (up to ${calls * 2} requests with retries).`);
  console.log(`  Pause between answers: ${pauseMs / 1000}s.`);
  console.log("  It uses your free-tier quota, and on the free tier Google may use the");
  console.log("  inputs and outputs to improve its products.");
  console.log("");
  if (hasFlag("yes")) return true;
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  const answer = await rl.question('Type "yes" to continue: ');
  rl.close();
  return answer.trim().toLowerCase() === "yes";
}

const FATAL_MESSAGES: Record<string, string> = {
  bad_config:
    "The model is not available to this API key (or AI_PROVIDER / AI_FEEDBACK_MODEL is wrong). Run `npm run smoke` and check the model in .env.local.",
  missing_key: "GEMINI_API_KEY is missing or was rejected. Check it in .env.local.",
  quota_exhausted:
    "The daily (or zero) free-tier quota for this model is used up. Try again tomorrow or pick another model in .env.local.",
};

/** Stop the whole run on errors that would repeat for every item. */
export function abortIfFatal(error: string) {
  const message = FATAL_MESSAGES[error];
  if (!message) return;
  console.error(`\nStopped early (${error}): ${message}`);
  process.exit(1);
}
