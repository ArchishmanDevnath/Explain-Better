// LIVE evaluation: runs every golden-set answer through generateFeedback and
// compares the AI's scores with the founder's hand scores.
// Usage: npm run golden [-- --yes] [-- --pause 8000] [-- --id 3]
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { generateFeedback } from "@/lib/feedback";
import { METRICS } from "@/lib/generated/rubric";
import { bandFor, computeOverall } from "@/lib/scoring";
import {
  abortIfFatal,
  argValue,
  audienceFor,
  confirmLiveRun,
  loadGoldenSet,
  sleep,
  type GoldenAnswer,
  type GoldenItem,
} from "./golden-lib";

type Row = {
  item: GoldenItem;
  answer: GoldenAnswer;
  ok: boolean;
  error?: string;
  ai?: Record<string, number>;
  aiFeedback?: string;
  responses: number;
  invalidResponses: number;
  latencyMs: number;
};

const INVALID = new Set(["invalid_output", "truncated", "empty_response"]);

const pct = (n: number, d: number) => (d === 0 ? "n/a" : `${((100 * n) / d).toFixed(0)}%`);
const fix2 = (n: number) => (Number.isFinite(n) ? n.toFixed(2) : "n/a");
const cell = (s: string) => s.replace(/\|/g, "\\|").replace(/\s*\n\s*/g, " ");

async function main() {
  const pauseMs = Number(argValue("pause") ?? 8000);
  const onlyId = argValue("id");
  const items = loadGoldenSet().filter((i) => !onlyId || String(i.id) === onlyId);
  const total = items.reduce((n, i) => n + i.answers.length, 0);
  if (total === 0) throw new Error("No golden answers matched.");
  if (!(await confirmLiveRun(total, pauseMs))) {
    console.log("Cancelled. No calls were made.");
    return;
  }

  const rows: Row[] = [];
  let n = 0;
  for (const item of items) {
    const audience = audienceFor(item.prompt);
    for (const answer of item.answers) {
      n++;
      process.stdout.write(`[${n}/${total}] item ${item.id}${answer.label} (${answer.type})… `);
      const started = Date.now();
      const result = await generateFeedback({
        challengePrompt: item.prompt,
        audience,
        answer: answer.text,
      });
      // A "response" is a call where the model actually replied.
      const responses = result.calls.filter(
        (c) => c.success || (c.error && (INVALID.has(c.error) || c.error === "safety_block")),
      ).length;
      const invalidResponses = result.calls.filter((c) => c.error && INVALID.has(c.error)).length;
      const row: Row = {
        item,
        answer,
        ok: result.ok,
        responses,
        invalidResponses,
        latencyMs: Date.now() - started,
      };
      if (result.ok) {
        row.ai = result.feedback.scores;
        row.aiFeedback = result.feedback.feedback_text;
        console.log(`ok (${(row.latencyMs / 1000).toFixed(1)}s)`);
      } else {
        row.error = result.error;
        console.log(`FAILED: ${result.error}`);
        abortIfFatal(result.error);
      }
      rows.push(row);
      if (n < total) await sleep(pauseMs);
    }
  }

  const report = buildReport(rows);
  const outDir = join(process.cwd(), "scripts/output");
  mkdirSync(outDir, { recursive: true });
  const outPath = join(outDir, "golden_results.md");
  writeFileSync(outPath, report);
  console.log("");
  console.log(report.split("## Per answer")[0]);
  console.log(`Full report saved to ${outPath}`);
}

function buildReport(rows: Row[]): string {
  const done = rows.filter((r) => r.ok && r.ai);
  const pairs = done.flatMap((r) =>
    METRICS.map((m) => ({ metric: m, human: r.answer.scores[m], ai: r.ai![m] })),
  );
  const exact = pairs.filter((p) => p.human === p.ai).length;
  const within1 = pairs.filter((p) => Math.abs(p.human - p.ai) <= 1).length;
  const mae = pairs.reduce((s, p) => s + Math.abs(p.human - p.ai), 0) / pairs.length;
  const responses = rows.reduce((s, r) => s + r.responses, 0);
  const invalid = rows.reduce((s, r) => s + r.invalidResponses, 0);
  const failed = rows.filter((r) => !r.ok).length;
  const bandMatches = done.filter(
    (r) => bandFor(computeOverall(r.answer.scores)) === bandFor(computeOverall(r.ai!)),
  ).length;

  const lines: string[] = [];
  lines.push(`# Golden set results`, "");
  lines.push(`- Date: ${new Date().toISOString()}`);
  lines.push(`- Model: ${process.env.AI_FEEDBACK_MODEL ?? "unknown"}`);
  lines.push(`- Answers: ${rows.length} (scored: ${done.length}, failed: ${failed})`, "");

  lines.push(`## Overall`, "");
  lines.push(`| Measure | Value |`, `|---|---|`);
  lines.push(`| Exact-match rate (all metric scores) | ${pct(exact, pairs.length)} (${exact}/${pairs.length}) |`);
  lines.push(`| Mean absolute error | ${fix2(mae)} |`);
  lines.push(`| Scores within ±1 | ${pct(within1, pairs.length)} (${within1}/${pairs.length}) |`);
  lines.push(`| Band agreement (Clear / Mostly clear / Needs work) | ${pct(bandMatches, done.length)} (${bandMatches}/${done.length}) |`);
  lines.push(`| Invalid-response rate (model replied, output rejected) | ${pct(invalid, responses)} (${invalid}/${responses}) |`);
  lines.push(`| Failed-request rate (no feedback after retries) | ${pct(failed, rows.length)} (${failed}/${rows.length}) |`);
  lines.push("");

  lines.push(`## Per metric`, "");
  lines.push(`| Metric | Exact | Within ±1 | MAE | Bias (AI − you) |`, `|---|---|---|---|---|`);
  for (const m of METRICS) {
    const ps = pairs.filter((p) => p.metric === m);
    const ex = ps.filter((p) => p.human === p.ai).length;
    const w1 = ps.filter((p) => Math.abs(p.human - p.ai) <= 1).length;
    const e = ps.reduce((s, p) => s + Math.abs(p.human - p.ai), 0) / ps.length;
    const bias = ps.reduce((s, p) => s + (p.ai - p.human), 0) / ps.length;
    lines.push(`| ${m} | ${pct(ex, ps.length)} | ${pct(w1, ps.length)} | ${fix2(e)} | ${bias >= 0 ? "+" : ""}${fix2(bias)} |`);
  }
  lines.push("");

  lines.push(`## Per answer`, "");
  lines.push(`Each cell is "you → AI".`, "");
  lines.push(`| Answer | Type | ${METRICS.join(" | ")} | Overall |`);
  lines.push(`|---|---|${METRICS.map(() => "---").join("|")}|---|`);
  for (const r of rows) {
    const id = `${r.item.id}${r.answer.label}`;
    if (!r.ai) {
      lines.push(`| ${id} | ${r.answer.type} | ${METRICS.map(() => "—").join(" | ")} | failed: ${r.error} |`);
      continue;
    }
    const cells = METRICS.map((m) => {
      const h = r.answer.scores[m];
      const a = r.ai![m];
      return h === a ? `${h} → ${a}` : `**${h} → ${a}**`;
    });
    lines.push(`| ${id} | ${r.answer.type} | ${cells.join(" | ")} | ${computeOverall(r.answer.scores)} → ${computeOverall(r.ai)} |`);
  }
  lines.push("");

  lines.push(`## Three biggest disagreements`, "");
  const ranked = done
    .map((r) => ({
      r,
      gap: METRICS.reduce((s, m) => s + Math.abs(r.answer.scores[m] - r.ai![m]), 0),
    }))
    .sort((a, b) => b.gap - a.gap)
    .slice(0, 3);
  for (const { r, gap } of ranked) {
    lines.push(`### Item ${r.item.id}${r.answer.label} (${r.answer.type}): total gap ${gap}`, "");
    lines.push(`> ${cell(r.answer.text)}`, "");
    lines.push(`| Your feedback | AI feedback |`, `|---|---|`);
    lines.push(`| ${cell(r.answer.feedback)} | ${cell(r.aiFeedback ?? "")} |`, "");
  }
  return lines.join("\n") + "\n";
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
