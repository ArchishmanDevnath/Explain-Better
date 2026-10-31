// Friendly, user-facing messages. Provider details never reach the user.

export type FeedbackErrorCode =
  | "missing_key"
  | "bad_config"
  | "timeout"
  | "rate_limited"
  | "quota_exhausted"
  | "safety_block"
  | "empty_response"
  | "truncated"
  | "invalid_output"
  | "provider_error"
  | "daily_limit"
  | "high_demand"
  | "too_short"
  | "too_long"
  | "not_found"
  | "unauthorized"
  | "bad_request"
  | "server_error";

const SAVED = "Your answer is saved. You can find it under Progress.";

export function friendlyFeedbackError(code: FeedbackErrorCode): string {
  switch (code) {
    case "rate_limited":
      return `Our feedback coach is busy right now. Please try again in a minute. ${SAVED}`;
    case "daily_limit":
      return `You've used today's feedback allowance. Come back tomorrow for more. ${SAVED}`;
    case "quota_exhausted":
    case "high_demand":
      return `We're seeing high demand today, so feedback is paused until tomorrow. ${SAVED}`;
    case "timeout":
      return `Our feedback coach is very busy and took too long to answer. Please try again in a minute. ${SAVED}`;
    case "provider_error":
      return `Our feedback coach is overloaded right now. This usually clears within a few minutes, so please try again shortly. ${SAVED}`;
    case "invalid_output":
    case "empty_response":
    case "truncated":
      return `The feedback came back incomplete, so we didn't show it. Please try again. ${SAVED}`;
    case "safety_block":
      return `We couldn't give feedback on this answer. Try rewording it and submitting again. ${SAVED}`;
    case "too_long":
      return "That one is over the 400-word limit. Try trimming it a little.";
    case "too_short":
      return "Add a few more words first. A good explanation usually needs at least 15.";
    case "not_found":
      return "We couldn't find that answer.";
    case "unauthorized":
      return "Your session has ended. Please refresh the page.";
    case "missing_key":
    case "bad_config":
      return `Feedback isn't available right now. ${SAVED}`;
    default:
      return `Couldn't get feedback. ${SAVED}`;
  }
}
