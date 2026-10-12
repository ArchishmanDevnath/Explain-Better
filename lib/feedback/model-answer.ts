import { getAIProvider } from "@/lib/ai";
import type { AICallLog, AIErrorCode, AIProvider } from "@/lib/ai/types";
import { buildModelAnswerPrompt } from "./prompt";
import { MODEL_ANSWER_JSON_SCHEMA, ModelAnswerSchema } from "./schema";

export type ModelAnswerResult =
  | { ok: true; modelAnswer: string; calls: AICallLog[] }
  | { ok: false; error: AIErrorCode; calls: AICallLog[] };

/** One example explanation for a challenge. Pure: no database. Never throws. */
export async function generateModelAnswer(
  input: { challengePrompt: string; audience: string },
  deps: { provider?: AIProvider } = {},
): Promise<ModelAnswerResult> {
  const provider = deps.provider ?? getAIProvider();
  const { system, user } = buildModelAnswerPrompt(input);
  const result = await provider.generateStructured({
    kind: "model_answer",
    role: "fast",
    system,
    user,
    jsonSchema: MODEL_ANSWER_JSON_SCHEMA,
  });
  if (!result.ok) return result;
  try {
    const parsed = ModelAnswerSchema.safeParse(JSON.parse(result.text));
    if (parsed.success) return { ok: true, modelAnswer: parsed.data.model_answer, calls: result.calls };
  } catch {
    // fall through
  }
  const calls = result.calls.map((c, i) =>
    i === result.calls.length - 1 ? { ...c, success: false, error: "invalid_output" as const } : c,
  );
  return { ok: false, error: "invalid_output", calls };
}
