// LIVE consistency check: scores one golden answer several times and shows
// how much each metric moves between runs.
// Usage: npm run golden:consistency -- --id 3 --label B [--runs 5] [--yes] [--pause 8000]
import { generateFeedback } from "@/lib/feedback";
import { METRICS } from "@/lib/generated/rubric";
import { computeOverall } from "@/lib/scoring";
import { abortIfFatal, argValue, audienceFor, confirmLiveRun, loadGoldenSet, sleep } from "./golden-lib";

async function main() {
  const id = argValue("id");
  const label = argValue("label")?.toUpperCase();
  const runs = Number(argValue("runs") ?? 5);
  const pauseMs = Number(argValue("pause") ?? 8000);
  if (!id || !label) throw new Error("Usage: npm run golden:consistency -- --id 3 --label B");

  const item = loadGoldenSet().find((i) => String(i.id) === id);
  const answer = item?.answers.find((a) => a.label.toUpperCase() === label);
  if (!item || !answer) throw new Error(`No golden answer ${id}${label}`);
  if (!(await confirmLiveRun(runs, pauseMs))) {
    console.log("Cancelled. No calls were made.");
    return;
  }

  const audience = audienceFor(item.prompt);
  const results: Record<string, number>[] = [];
  let failures = 0;
  for (let i = 1; i <= runs; i++) {
    process.stdout.write(`Run ${i}/${runs}… `);
    const r = await generateFeedback({ challengePrompt: item.prompt, audience, answer: answer.text });
    if (r.ok) {
      results.push(r.feedback.scores);
      console.log(`ok (overall ${r.feedback.overall})`);
    } else {
      failures++;
      console.log(`FAILED: ${r.error}`);
      abortIfFatal(r.error);
    }
    if (i < runs) await sleep(pauseMs);
  }

  console.log("");
  console.log(`Answer ${id}${label} (${answer.type}), ${results.length} successful runs, ${failures} failed`);
  console.log("");
  const header = ["Metric".padEnd(26), "You", "AI runs".padEnd(16), "Min", "Max", "Spread"];
  console.log(header.join("  "));
  for (const m of [...METRICS, "Overall"]) {
    const values =
      m === "Overall"
        ? results.map((s) => computeOverall(s))
        : results.map((s) => s[m as (typeof METRICS)[number]]);
    const human = m === "Overall" ? computeOverall(answer.scores) : answer.scores[m];
    const min = values.length ? Math.min(...values) : NaN;
    const max = values.length ? Math.max(...values) : NaN;
    console.log(
      [
        m.padEnd(26),
        String(human).padEnd(3),
        values.join(", ").padEnd(16),
        String(min).padEnd(3),
        String(max).padEnd(3),
        values.length ? String(Math.round((max - min) * 10) / 10) : "n/a",
      ].join("  "),
    );
  }
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
