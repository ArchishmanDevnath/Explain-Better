import {
  BookOpen,
  Calculator,
  Compass,
  Feather,
  Heart,
  HeartHandshake,
  Layers,
  ListChecks,
  Lock,
  Megaphone,
  MessageCircle,
  Scale,
  SearchCheck,
  Shapes,
  Sparkles,
  Wrench,
  type LucideIcon,
} from "lucide-react";

export interface ChallengeTypeInfo {
  label: string;
  blurb: string;
  icon: LucideIcon;
}

/** Every challenge type, in the order chips are shown. Keys match docs/challenges.json. */
export const CHALLENGE_TYPES = {
  explain: { label: "Explain", blurb: "Make one idea click for one person.", icon: MessageCircle },
  analogy: { label: "Analogy", blurb: "Borrow a picture they already know.", icon: Shapes },
  simplify: { label: "Simplify", blurb: "Strip it down without making it wrong.", icon: Feather },
  constraint: { label: "Constraint", blurb: "A rule that forces fresh thinking.", icon: Lock },
  summarize: { label: "Summarize", blurb: "Keep only what they must remember.", icon: ListChecks },
  argue: { label: "Argue", blurb: "Make a case that survives an expert.", icon: Scale },
  persuade: { label: "Persuade", blurb: "Change one mind, kindly and honestly.", icon: HeartHandshake },
  "spot-the-flaw": { label: "Spot the flaw", blurb: "Fix a common wrong idea, gently.", icon: SearchCheck },
  pitch: { label: "Pitch", blurb: "Tight limit. Make it stick.", icon: Megaphone },
  story: { label: "Story", blurb: "Explain through a tiny, shaped story.", icon: BookOpen },
  "how-to": { label: "How-to", blurb: "Steps a total beginner can follow.", icon: Wrench },
  decision: { label: "Decision", blurb: "Answer first, then justify it.", icon: Compass },
  estimate: { label: "Estimate", blurb: "Reason out a number anyone can check.", icon: Calculator },
  empathy: { label: "Empathy", blurb: "Hard news, said clearly and kindly.", icon: Heart },
  "two-level": { label: "Two levels", blurb: "One idea, two very different listeners.", icon: Layers },
} satisfies Record<string, ChallengeTypeInfo>;

export type ChallengeTypeKey = keyof typeof CHALLENGE_TYPES;

export const CHALLENGE_TYPE_KEYS = Object.keys(CHALLENGE_TYPES) as ChallengeTypeKey[];

/** Info for any type string; unknown types get a readable label and a generic icon. */
export function challengeTypeInfo(type: string): ChallengeTypeInfo {
  if (type in CHALLENGE_TYPES) return CHALLENGE_TYPES[type as ChallengeTypeKey];
  const label = type.replace(/[-_]+/g, " ").replace(/^\w/, (c) => c.toUpperCase());
  return { label, blurb: "", icon: Sparkles };
}
