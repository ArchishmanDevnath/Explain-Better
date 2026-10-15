// LIVE latency check: sends the SAME golden answer (item 3, label B) through
// generateFeedback with different model / thinking-level settings.
// At most 6 real calls (3 configs x 2 runs; retries disabled). Never prints answer text.
// Usage: npm run latency -- --yes [--models a,b] [--why]
import { createGeminiProvider } from "@/lib/ai/providers/gemini";
import type { ThinkingLevelSetting } from "@/lib/ai/config";
import { buildSystemPrompt, buildUserMessage, generateFeedback } from "@/lib/feedback";
import { quoteAppearsIn } from "@/lib/feedback/quotes";
import { FEEDBACK_JSON_SCHEMA, FeedbackOutputSchema } from "@/lib/feedback/schema";
import { argValue, audienceFor, hasFlag, loadGoldenSet, sleep } from "./golden-lib";

const RUNS = Number(argValue("runs") ?? 2);

async function main() {
  const primary = process.env.AI_FEEDBACK_MODEL?.trim();
  const fallback = process.env.AI_FALLBACK_MODEL?.trim() || process.env.AI_FAST_MODEL?.trim();
  if (!primary) throw new Error("AI_FEEDBACK_MODEL is not set.");

  // --models a,b tests other models (at "low") instead of the configured ones.
  const override = argValue("models")?.split(",").map((m) => m.trim()).filter(Boolean);
  const configs: { model: string; level: ThinkingLevelSetting }[] = override?.length
    ? override.map((model) => ({ model, level: "low" as const }))
    : [
        { model: primary, level: "low" },
        { model: primary, level: "minimal" },
        ...(fallback && fallback !== primary ? [{ model: fallback, level: "low" as const }] : []),
      ];

  console.log("WARNING: this makes REAL Gemini calls and uses free-tier quota.");
  console.log(`  Up to ${configs.length * RUNS} calls, one golden answer (3B), no retries.`);
  if (!hasFlag("yes")) {
    console.log("Add --yes to run it: npm run latency -- --yes");
    return;
  }

  const item = loadGoldenSet().find((i) => i.id === 3);
  const answer = item?.answers.find((a) => a.label === "B");
  if (!item || !answer) throw new Error("Golden answer 3B not found.");
  const input = { challengePrompt: item.prompt, audience: audienceFor(item.prompt), answer: answer.text };

  console.log("\nmodel                     level     run  latency   result");
  const summary: string[] = [];
  for (const config of configs) {
    const provider = createGeminiProvider({
      env: { ...process.env, AI_FEEDBACK_MODEL: config.model },
      // One model, one try per request: we are measuring the model, not the retry plan.
      settings: { thinkingLevel: config.level, fallbackAttempts: 0, primaryRetries: 0, rateLimitBackoffMs: 0 },
    });
    const latencies: number[] = [];
    let valid = 0;
    for (let run = 1; run <= RUNS; run++) {
      const started = Date.now();
      const result = hasFlag("why")
        ? await diagnose(provider, input)
        : await generateFeedback(input, { provider, retryDeadlineMs: -1 });
      const ms = Date.now() - started;
      latencies.push(ms);
      if (result.ok) valid++;
      console.log(
        `${config.model.padEnd(25)} ${config.level.padEnd(9)} ${String(run).padEnd(4)} ${`${(ms / 1000).toFixed(1)}s`.padEnd(9)} ${result.ok ? "valid" : `FAILED ${result.error}`}`,
      );
      await sleep(3000);
    }
    const sorted = [...latencies].sort((a, b) => a - b);
    const median = (sorted[0] + sorted[sorted.length - 1]) / 2;
    summary.push(
      `${config.model} @ ${config.level}: median ${(median / 1000).toFixed(1)}s, valid ${valid}/${RUNS}`,
    );
  }
  console.log("\nSummary:");
  for (const line of summary) console.log(`  ${line}`);
}

/**
 * --why: same request, but reports WHICH check failed (JSON, schema path, quotes).
 * Prints field paths and counts only, never the model's text or the answer.
 */
async function diagnose(
  provider: ReturnType<typeof createGeminiProvider>,
  input: { challengePrompt: string; audience: string; answer: string },
): Promise<{ ok: boolean; error: string }> {
  const result = await provider.generateStructured({
    kind: "latency_diag",
    role: "feedback",
    system: buildSystemPrompt(),
    user: buildUserMessage(input),
    jsonSchema: FEEDBACK_JSON_SCHEMA,
  });
  if (!result.ok) return { ok: false, error: result.error };
  let json: unknown;
  try {
    json = JSON.parse(result.text);
  } catch {
    return { ok: false, error: "not valid JSON" };
  }
  const parsed = FeedbackOutputSchema.safeParse(json);
  if (!parsed.success) {
    const paths = parsed.error.issues.slice(0, 4).map((i) => `${i.path.join(".")} (${i.code})`);
    return { ok: false, error: `schema: ${paths.join("; ")}` };
  }
  const badQuotes = parsed.data.issues.filter((i) => !quoteAppearsIn(input.answer, i.quote)).length;
  if (badQuotes) return { ok: false, error: `${badQuotes} quote(s) not found verbatim in the answer` };
  return { ok: true, error: "" };
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : "Unexpected error");
  process.exit(1);
});
