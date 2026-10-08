import { createGeminiProvider } from "@/lib/ai/providers/gemini";
import type { AIProvider } from "@/lib/ai/types";

let cached: AIProvider | undefined;

/** The configured AI provider (selected by AI_PROVIDER; only "gemini" exists). */
export function getAIProvider(): AIProvider {
  cached ??= createGeminiProvider();
  return cached;
}

export type * from "@/lib/ai/types";
