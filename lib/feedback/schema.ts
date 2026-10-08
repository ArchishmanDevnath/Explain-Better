import { z } from "zod";
import { METRICS } from "@/lib/generated/rubric";

const metricEntry = z.object({
  justification: z.string().trim().min(1).max(600),
  score: z.number().int().min(0).max(5),
});

/** What the model must return. Every response is checked against this. */
export const FeedbackOutputSchema = z.object({
  metrics: z.record(z.enum(METRICS), metricEntry),
  strengths: z.array(z.string().trim().min(1)).min(1).max(3),
  issues: z
    .array(
      z.object({
        metric: z.enum(METRICS),
        quote: z.string().trim().min(1),
        problem: z.string().trim().min(1),
        fix: z.string().trim().min(1),
      }),
    )
    .max(3),
  one_priority_fix: z.string().trim().min(1),
  audience_fit_note: z.string().trim().min(1),
  feedback_text: z.string().trim().min(1),
});

export type FeedbackOutput = z.infer<typeof FeedbackOutputSchema>;

const metricJsonSchema = {
  type: "object",
  properties: {
    justification: {
      type: "string",
      description: "One short sentence explaining the score, tied to the rubric.",
    },
    score: { type: "integer", minimum: 0, maximum: 5 },
  },
  required: ["justification", "score"],
  propertyOrdering: ["justification", "score"],
};

/** The same shape as JSON Schema, sent to the model as structured output. */
export const FEEDBACK_JSON_SCHEMA: Record<string, unknown> = {
  type: "object",
  properties: {
    metrics: {
      type: "object",
      properties: Object.fromEntries(METRICS.map((m) => [m, metricJsonSchema])),
      required: [...METRICS],
      propertyOrdering: [...METRICS],
    },
    strengths: {
      type: "array",
      items: { type: "string" },
      minItems: 1,
      maxItems: 3,
    },
    issues: {
      type: "array",
      maxItems: 3,
      items: {
        type: "object",
        properties: {
          metric: { type: "string", enum: [...METRICS] },
          quote: {
            type: "string",
            description: "Exact words copied from the user's answer.",
          },
          problem: { type: "string" },
          fix: { type: "string", description: "A hint, not a rewritten answer." },
        },
        required: ["metric", "quote", "problem", "fix"],
        propertyOrdering: ["metric", "quote", "problem", "fix"],
      },
    },
    one_priority_fix: { type: "string" },
    audience_fit_note: { type: "string" },
    feedback_text: { type: "string" },
  },
  required: [
    "metrics",
    "strengths",
    "issues",
    "one_priority_fix",
    "audience_fit_note",
    "feedback_text",
  ],
  propertyOrdering: [
    "metrics",
    "strengths",
    "issues",
    "one_priority_fix",
    "audience_fit_note",
    "feedback_text",
  ],
};
