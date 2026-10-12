// LIVE smoke test: one tiny structured-output call per model role, through the
// real provider path. Prints only model, success and latency (plus an error code).
// Usage: npm run smoke
import { getAIProvider } from "@/lib/ai";
import type { AIModelRole } from "@/lib/ai/types";

const SCHEMA = {
  type: "object",
  properties: { ok: { type: "boolean" } },
  required: ["ok"],
};

async function main() {
  const provider = getAIProvider();
  let failures = 0;
  const roles: AIModelRole[] = ["feedback", "fast"];
  for (const role of roles) {
    const started = Date.now();
    const result = await provider.generateStructured({
      kind: "smoke",
      role,
      system: "Reply with JSON only.",
      user: 'Return {"ok": true}.',
      jsonSchema: SCHEMA,
    });
    let success = result.ok;
    if (result.ok) {
      try {
        success = JSON.parse(result.text).ok === true;
      } catch {
        success = false;
      }
    }
    if (!success) failures++;
    const error = result.ok ? (success ? "" : " error=invalid_output") : ` error=${result.error}`;
    console.log(
      `role=${role} model=${provider.modelFor(role)} success=${success} latency=${Date.now() - started}ms${error}`,
    );
  }
  process.exit(failures ? 1 : 0);
}

main().catch(() => {
  console.log("success=false error=unexpected");
  process.exit(1);
});
