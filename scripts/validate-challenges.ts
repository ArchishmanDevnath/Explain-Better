// Checks docs/challenges.json before seeding. No network, no AI.
// Run: npm run validate:challenges
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { validateChallenges } from "@/lib/challenge-validation";

const result = validateChallenges(readFileSync(join(process.cwd(), "docs/challenges.json"), "utf8"));

const show = (label: string, counts: Record<string, number>) =>
  console.log(
    `${label}: ${Object.entries(counts)
      .sort((a, b) => b[1] - a[1])
      .map(([k, n]) => `${k} ${n}`)
      .join(", ")}`,
  );

console.log(`Challenges: ${result.total}`);
show("By type", result.byType);
show("By topic", result.byTopic);
show("By difficulty", result.byDifficulty);

if (result.errors.length) {
  console.log(`\n${result.errors.length} problem(s):`);
  result.errors.forEach((e) => console.log(`  - ${e}`));
  process.exit(1);
}
console.log("\nAll challenges are valid.");
