import type { Band } from "@/lib/constants";
import type { MetricName } from "@/lib/generated/rubric";

export interface Challenge {
  id: string;
  slug: string;
  title: string;
  prompt: string;
  type: string;
  topic: string;
  difficulty: number;
  audience: string;
}

export interface Attempt {
  id: string;
  user_id: string;
  challenge_id: string;
  parent_attempt_id: string | null;
  body: string;
  word_count: number;
  created_at: string;
}

export interface FeedbackIssue {
  metric: MetricName;
  quote: string;
  problem: string;
  fix: string;
}

export interface FeedbackRow {
  id: string;
  attempt_id: string;
  scores: Record<MetricName, number>;
  justifications: Record<MetricName, string> | null;
  overall: number;
  band: Band;
  strengths: string[];
  issues: FeedbackIssue[];
  one_priority_fix: string;
  audience_fit_note: string | null;
  feedback_text: string;
  revision_note: { improved: string[]; not_improved: string[] } | null;
  helpful: boolean | null;
  model: string;
  prompt_version: string;
  created_at: string;
}

export const CHALLENGE_COLUMNS = "id, slug, title, prompt, type, topic, difficulty, audience";

export const FEEDBACK_COLUMNS =
  "id, attempt_id, scores, justifications, overall, band, strengths, issues, one_priority_fix, audience_fit_note, feedback_text, revision_note, helpful, model, prompt_version, created_at";
