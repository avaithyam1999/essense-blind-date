// The onboarding conversation: the questions from lib/questions.ts, asked
// one at a time. Most are open-ended and answered in the person's own words
// (typed or dictated); a few are taps. This file only decides the order,
// the framing and the short reply after each answer. Copy here can be
// rewritten freely; question keys and option `value`s cannot.
//
// Replies to open answers are generic on purpose: nothing reads the answer
// until onboarding finishes (see supabase/functions/seed-user-model).
//
// In narrator copy, *asterisks* mark the plum-italic emphasis spans.

import { QUESTIONS, type QuestionDef } from "./questions";

export interface Payoff {
  quip?: string; // short reply line
  stat?: string; // mono stat pill
}

export type Step =
  | { kind: "phase"; label: string } // updates the header eyebrow
  | { kind: "say"; text: string; delay?: number }
  | { kind: "button"; label: string }
  | {
      kind: "chips";
      question: QuestionDef;
      ask?: string; // scenario framing; defaults to question.prompt
      payoffs?: Record<string, Payoff>;
      customPayoff?: Payoff; // reply to a write-your-own answer
    }
  | { kind: "multi"; question: QuestionDef; payoff?: Payoff }
  | { kind: "text"; question: QuestionDef; payoff?: Payoff; skipQuip?: string }
  | { kind: "finale" };

const byKey = new Map(QUESTIONS.map((q) => [q.key, q]));

function q(key: string): QuestionDef {
  const def = byKey.get(key);
  if (!def) throw new Error(`onboardingScript: unknown question key "${key}"`);
  return def;
}

export const SCRIPT: Step[] = [
  { kind: "phase", label: "getting to know you" },
  { kind: "say", text: "Hi. Welcome to Essense." },
  {
    kind: "say",
    text: "No photos here. Dates start from *who you actually are*, so I need to get to know you a little.",
    delay: 1100,
  },
  { kind: "say", text: "Not with a form. Real questions, your words." },
  {
    kind: "say",
    text: "A few sentences is perfect. Tap the mic on your keyboard if you'd rather just talk.",
    delay: 1100,
  },
  { kind: "button", label: "Okay, let's go" },

  {
    kind: "text",
    question: q("ideal_weekend"),
    payoff: { quip: "I can picture it. That's the point of asking." },
  },
  {
    kind: "text",
    question: q("last_minute_plans"),
    payoff: { quip: "Honest answer. That tells me a lot." },
  },

  { kind: "phase", label: "the honest part" },
  {
    kind: "chips",
    question: q("relationship_intent"),
    ask: "Now the honest one. What are you *actually* hoping to find here?",
    payoffs: {
      casual: { quip: "Honest. Plenty of people here want exactly that." },
      "in between": { quip: "Open to whatever's real. That's a good place to start." },
      serious: { quip: "Good. Nobody's time gets wasted that way." },
    },
  },  {
    kind: "chips",
    question: q("wants_kids"),
    payoffs: {
      yes: { quip: "Noted — in ink." },
      no: { quip: "Clear. Clarity saves everyone time." },
      unsure: { quip: "Fair. It's a big question — I only match it, I don't rush it." },
      "already have kids, open to more": { quip: "A full house that might get fuller. Lovely." },
      "already have kids, done": { quip: "Hands full, heart full. Got it." },
    },
  },  {
    kind: "text",
    question: q("late_date"),
    payoff: { quip: "Noted. How someone handles the small stuff says a lot." },
  },
  {
    kind: "chips",
    question: q("substance_use"),
    ask: "Quick logistics one. Where do you land on drinking?",
    payoffs: {
      "non-drinker": { quip: "Noted. Plenty of great first dates run on coffee." },
      "social drinker": { quip: "The classic. A drink with friends, and that's the shape of it." },
      "regular drinker": { quip: "A person of ritual. Noted." },
      "420-friendly": { quip: "Understood. I'll keep it in mind." },
      sober: { quip: "And happy about it — that part matters. Noted." },
    },
  },  {
    kind: "text",
    question: q("working_toward"),
    payoff: { quip: "Good to know what you're building." },
  },

  { kind: "phase", label: "a life with you" },
  {
    kind: "multi",
    question: q("top_hobbies"),
    payoff: { quip: "A person emerges. I'm starting to see the shape of your Saturdays." },
  },  {
    kind: "text",
    question: q("staying_active"),
    payoff: { quip: "Got it." },
    skipQuip: "No problem. Skipping is never held against you.",
  },
  {
    kind: "text",
    question: q("travel"),
    payoff: { quip: "Adding it to the file." },
    skipQuip: "No problem. Skipping is never held against you.",
  },

  { kind: "phase", label: "how you're wired" },
  {
    kind: "text",
    question: q("rough_week"),
    payoff: { quip: "Everyone needs their reset. Noted." },
    skipQuip: "No problem. Skipping is never held against you.",
  },
  {
    kind: "text",
    question: q("show_care"),
    payoff: { quip: "That's a good one to know." },
  },
  {
    kind: "text",
    question: q("laugh"),
    payoff: { quip: "Noted. Shared humor goes a long way." },
    skipQuip: "No problem. Skipping is never held against you.",
  },
  {
    kind: "say",
    text: "The next two are only ever used to *suggest better dates*. Your answers are never shown to anyone.",
    delay: 1100,
  },
  {
    kind: "text",
    question: q("faith"),
    payoff: { quip: "Thanks for being straight with me." },
    skipQuip: "No problem. Skipping is never held against you.",
  },
  {
    kind: "text",
    question: q("politics"),
    payoff: { quip: "Clear, and useful." },
    skipQuip: "No problem. Skipping is never held against you.",
  },

  { kind: "phase", label: "last few" },
  { kind: "say", text: "Last stretch. Four quick ones." },
  {
    kind: "text",
    question: q("first_date_activity"),
    payoff: { quip: "Now *that* sounds like a date." },
    skipQuip: "No problem. Skipping is never held against you.",
  },
  {
    kind: "text",
    question: q("biggest_pet_peeve"),
    payoff: { quip: "Noted, and I'll quietly keep it in mind." },
    skipQuip: "No problem. Skipping is never held against you.",
  },
  {
    kind: "text",
    question: q("music_taste"),
    payoff: { quip: "Taste travels well. Noted." },
    skipQuip: "No problem. Skipping is never held against you.",
  },
  {
    kind: "text",
    question: q("described_by_friends"),
    payoff: { quip: "Good friends, good sentence." },
    skipQuip: "No problem. Skipping is never held against you.",
  },

  { kind: "phase", label: "all set" },
  {
    kind: "say",
    text: "That's everything for today. From here, a few new questions each day and I'll keep getting to know you.",
    delay: 1100,
  },
  { kind: "finale" },
];

// Every question key must be asked exactly once, or the questionnaire
// silently loses signals. Checked at import time in dev builds.
export function scriptQuestionKeys(script: Step[]): string[] {
  const keys: string[] = [];
  for (const step of script) {
    if (step.kind === "chips" || step.kind === "multi" || step.kind === "text") keys.push(step.question.key);
  }
  return keys;
}

if (typeof __DEV__ !== "undefined" && __DEV__) {
  const asked = scriptQuestionKeys(SCRIPT);
  const askedSet = new Set(asked);
  const missing = QUESTIONS.filter((def) => !askedSet.has(def.key)).map((def) => def.key);
  const dupes = asked.filter((k, i) => asked.indexOf(k) !== i);
  const unknown = asked.filter((k) => !byKey.has(k));
  if (missing.length || dupes.length || unknown.length) {
    console.warn("onboardingScript coverage problem", { missing, dupes, unknown });
  }
}
