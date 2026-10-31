// All product thresholds live here.

export const BAND_CLEAR_MIN = 4.0;
export const BAND_MOSTLY_CLEAR_MIN = 2.5;

export const BANDS = ["Clear", "Mostly clear", "Needs work"] as const;
export type Band = (typeof BANDS)[number];

export const WORDS_MIN = 15; // below this we do not call the AI
export const WORDS_GUIDE_LOW = 60;
export const WORDS_GUIDE_HIGH = 150;
export const WORDS_HARD_CAP = 400;
export const BODY_MAX_CHARS = 6000; // matches the database check

export const DRAFT_SAVE_DEBOUNCE_MS = 1500;

export const APP_TIMEZONE = "Asia/Kolkata";

export const AI_PRIVACY_NOTE =
  "Answers are processed by Google's Gemini API. Please don't include personal or confidential information.";

// The homepage promise: revised challenges needed before research suggests gains show.
export const PROMISE_SESSIONS = 3;
