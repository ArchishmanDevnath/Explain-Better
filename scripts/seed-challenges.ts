// Loads docs/challenges.json into the challenges table (upsert by title).
// Run: npm run seed
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { z } from "zod";
import { createAdminClient } from "@/lib/supabase/admin";
import { slugify } from "@/lib/slug";

const ChallengeSchema = z.object({
  title: z.string().min(1),
  prompt: z.string().min(1),
  type: z.string().min(1),
  topic: z.string().min(1),
  difficulty: z.number().int().min(1).max(5),
  audience: z.string().min(1),
});

async function main() {
  const raw = JSON.parse(readFileSync(join(process.cwd(), "docs/challenges.json"), "utf8"));
  const challenges = z.array(ChallengeSchema).parse(raw);

  const rows = challenges.map((c) => ({ ...c, slug: slugify(c.title), is_published: true }));
  const slugs = new Set<string>();
  for (const row of rows) {
    if (slugs.has(row.slug)) throw new Error(`Two challenges share the slug "${row.slug}"`);
    slugs.add(row.slug);
  }

  const supabase = createAdminClient();
  const { error } = await supabase.from("challenges").upsert(rows, { onConflict: "title" });
  if (error) throw new Error(`Seeding failed: ${error.message}`);
  console.log(`Seeded ${rows.length} challenges.`);
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
