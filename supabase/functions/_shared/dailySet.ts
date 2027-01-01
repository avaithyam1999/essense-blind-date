// The daily set: 10 fresh questions per person per day.
//
// Pure functions only. The daily-set edge function plans the day here, asks
// the AI to write the questions, checks them here, and falls back to
// hand-written questions for any slot the AI gets wrong, so a person always
// gets a full set.
//
// Each day has the same mix (approved design, 2026-11-30):
//   4 gap fillers  aimed at the traits we know least that matter most
//   2 story prompts open-ended, voice suggested, touch several traits
//   2 quick picks   one tap, fast and fun
//   1 follow-up     builds on something they said before
//   1 wildcard      pure delight, lightly informative

import { TRAITS, TRAIT_BY_KEY } from "./traits.ts";
import { FALLBACK_BANK } from "./fallbackBank.ts";
import type { TraitState } from "./userModel.ts";

export type Slot = "gap" | "story" | "quick" | "followup" | "wildcard";
export type AnswerFormat = "open" | "tap" | "slider";

export interface TapOption {
  label: string;
  // Where this option puts the question's first target trait, 0-100.
  // Omitted for wildcard options that only add flavor.
  value?: number;
  reply?: string;
}

export interface Question {
  index: number; // 0-9
  slot: Slot;
  text: string;
  format: AnswerFormat;
  targets: string[]; // trait keys this question is meant to inform
  options?: TapOption[]; // tap only, 2-4
  slider_labels?: [string, string]; // slider only: low pole, high pole of targets[0]
  suggest_voice?: boolean;
  reply?: string; // short, warm reply shown after any answer
}

export interface Plan {
  gap: string[]; // 4 trait keys
  story: string[][]; // 2 groups of 2-3 trait keys
  quick: string[]; // 2 trait keys
  followup: boolean;
}

export const SLOT_ORDER: Slot[] = [
  "quick",
  "gap",
  "gap",
  "story",
  "gap",
  "quick",
  "followup",
  "gap",
  "story",
  "wildcard",
];

// --- Planning ---------------------------------------------------------------

// How strongly to avoid a trait asked about recently.
function recencyFactor(daysAgo: number | undefined): number {
  if (daysAgo === undefined) return 1;
  if (daysAgo <= 1) return 0.25;
  if (daysAgo <= 3) return 0.6;
  if (daysAgo <= 6) return 0.85;
  return 1;
}

// Higher = more worth asking about today.
export function traitPriority(state: TraitState | undefined, daysSinceAsked: number | undefined): number {
  const def = state ? TRAIT_BY_KEY[state.trait_key] : undefined;
  const weight = def?.weight ?? 1;
  const confidence = state?.confidence ?? 0;
  return weight * (1 - confidence) * recencyFactor(daysSinceAsked);
}

export function planDay(
  states: Record<string, TraitState>,
  daysSinceAsked: Record<string, number>,
  hasPastAnswers: boolean
): Plan {
  const ranked = TRAITS.map((t) => ({
    key: t.key,
    p: traitPriority(states[t.key] ?? { trait_key: t.key, score: 50, confidence: 0, weight_sum: 0, value_sum: 0, value_sq_sum: 0 }, daysSinceAsked[t.key]),
  }))
    .sort((a, b) => b.p - a.p || a.key.localeCompare(b.key))
    .map((r) => r.key);

  const gap = ranked.slice(0, 4);
  // Story prompts pair a high-priority trait with one from another group,
  // so one good story can move several parts of the picture.
  const rest = ranked.slice(4);
  const story: string[][] = [];
  for (let i = 0; i < 2 && rest.length; i++) {
    const first = rest.shift()!;
    const partnerIdx = rest.findIndex((k) => TRAIT_BY_KEY[k].group !== TRAIT_BY_KEY[first].group);
    const partner = partnerIdx >= 0 ? rest.splice(partnerIdx, 1)[0] : rest.shift();
    story.push(partner ? [first, partner] : [first]);
  }
  // Quick picks favor light, low-weight traits so they stay fun.
  const quick = rest.filter((k) => TRAIT_BY_KEY[k].weight === 1).slice(0, 2);
  while (quick.length < 2 && rest.length) {
    const k = rest.shift()!;
    if (!quick.includes(k)) quick.push(k);
  }
  return { gap, story, quick, followup: hasPastAnswers };
}

// --- Checking what the AI wrote ---------------------------------------------

// Topics that must never be asked about, even playfully.
const BLOCKED = [
  /\byour race\b/i,
  /\bracial\b/i,
  /\bethnic/i,
  /\bskin (colou?r|tone)\b/i,
  /\bhow much do you weigh\b/i,
  /\b(your|body) weight\b/i,
  /\bsalary\b/i,
  /\bincome\b/i,
  /\bhow much (do|did) you (make|earn)\b/i,
  /\bdiagnos/i,
  /\bmedication/i,
  /\bdisabilit/i,
  /\bsexual (history|partners)\b/i,
  /\bbody count\b/i,
  /\bimmigration status\b/i,
  /\bsocial security\b/i,
  /\bhome address\b/i,
  /\bwhere (exactly )?do you live\b/i,
  /\bwhat is your (last|full) name\b/i,
];

export function isBlocked(text: string): boolean {
  return BLOCKED.some((re) => re.test(text));
}

const STOP = new Set(
  "a an the and or but to of in on at for with you your youre is are was were be do does did what whats how would if it its that this as from by about me my i im".split(
    " "
  )
);

function words(text: string): Set<string> {
  return new Set(
    text
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, " ")
      .split(/\s+/)
      .filter((w) => w.length > 2 && !STOP.has(w))
  );
}

// Jaccard overlap of meaningful words, 0-1.
export function similarity(a: string, b: string): number {
  const A = words(a);
  const B = words(b);
  if (!A.size || !B.size) return 0;
  let shared = 0;
  for (const w of A) if (B.has(w)) shared++;
  return shared / (A.size + B.size - shared);
}

export const REPEAT_THRESHOLD = 0.5;

export function isRepeat(text: string, recent: string[]): boolean {
  return recent.some((r) => similarity(text, r) >= REPEAT_THRESHOLD);
}

const str = (v: unknown, max: number) => typeof v === "string" && v.trim().length > 0 && v.length <= max;

// Checks one AI-written question against its slot. Returns a cleaned copy,
// or null if it must be replaced.
export function checkQuestion(raw: unknown, index: number, slot: Slot, recent: string[]): Question | null {
  const q = raw as Partial<Question> | null;
  if (!q || !str(q.text, 280)) return null;
  const text = q.text!.trim();
  if (isBlocked(text) || isRepeat(text, recent)) return null;

  const targets = Array.isArray(q.targets) ? q.targets.filter((t) => typeof t === "string" && TRAIT_BY_KEY[t]) : [];
  if (slot !== "wildcard" && targets.length === 0) return null;

  const format = q.format;
  const reply = str(q.reply, 160) ? q.reply!.trim() : undefined;
  const base = { index, slot, text, targets, reply, suggest_voice: format === "open" && (slot === "story" || Boolean(q.suggest_voice)) };

  if (format === "open") return { ...base, format };

  if (format === "slider") {
    const labels = q.slider_labels;
    if (!Array.isArray(labels) || labels.length !== 2 || !labels.every((l) => str(l, 60))) return null;
    if (targets.length === 0) return null;
    return { ...base, format, slider_labels: [labels[0].trim(), labels[1].trim()] };
  }

  if (format === "tap") {
    const options = q.options;
    if (!Array.isArray(options) || options.length < 2 || options.length > 4) return null;
    const clean: TapOption[] = [];
    for (const o of options) {
      if (!o || !str(o.label, 80)) return null;
      const value = typeof o.value === "number" && o.value >= 0 && o.value <= 100 ? Math.round(o.value) : undefined;
      if (slot !== "wildcard" && value === undefined) return null;
      clean.push({ label: o.label.trim(), value, reply: str(o.reply, 160) ? o.reply!.trim() : undefined });
    }
    return { ...base, format, options: clean };
  }

  return null;
}

// --- Hand-written fallbacks ---------------------------------------------------

const STORY_FALLBACKS = [
  "Tell me about a time you changed your mind about something big. What changed it?",
  "What's a small thing that reliably makes your whole day better?",
  "Describe a perfect ordinary Tuesday, start to finish.",
  "Who in your life do you admire most right now, and why?",
  "What's something you're quietly proud of that most people don't know about?",
  "Tell me about the best trip, outing or night out you've had this year.",
  "What does a good week with someone you're dating look like to you?",
  "What's a belief or value you'd never bend on? Where did it come from?",
];

const FOLLOWUP_FALLBACKS = [
  "Is there anything you've told me so far that you'd want to add to or take back?",
  "What's something you've been looking forward to lately?",
  "What's been on your mind most this week?",
];

const WILDCARDS = [
  "You get one free billboard on the Downtown Connector. What does it say?",
  "Your friends are naming a cocktail after you. What's in it?",
  "You can master one skill overnight. Which one?",
  "Pick a song that would play when you walk into a room.",
  "You're hosting a dinner for four people, living or not. Who's coming?",
  "What's your most defensible unpopular food opinion?",
  "You have a free Saturday and $100 in Atlanta. How do you spend it?",
];

const TAP_REPLIES = ["Noted.", "Ha, fair.", "Good to know.", "Filed away.", "Love that.", "Honest. Thank you."];

const pick = <T>(list: T[], seed: number) => list[((seed % list.length) + list.length) % list.length];

export function fallbackQuestion(index: number, slot: Slot, targets: string[], daySeed: number, recent: string[] = []): Question {
  if (slot === "gap" || slot === "quick") {
    const t = TRAIT_BY_KEY[targets[0]];
    // A playful one-tap scene for this trait, if we have one not asked lately.
    const bank = (FALLBACK_BANK[t.key] ?? []).filter((b) => !isRepeat(b.text, recent));
    if (bank.length) {
      const b = pick(bank, daySeed + index);
      return {
        index,
        slot,
        text: b.text,
        format: "tap",
        targets: [t.key],
        options: b.options.map((o) => ({ label: o.label, value: o.value })),
        reply: pick(TAP_REPLIES, daySeed + index),
      };
    }
    return {
      index,
      slot,
      text: `Be honest: are you more “${t.low.toLowerCase()}” or “${t.high.toLowerCase()}”?`,
      format: "slider",
      targets: [t.key],
      slider_labels: [t.low, t.high],
      reply: "Got it. That helps more than you'd think.",
    };
  }
  if (slot === "story") {
    return {
      index,
      slot,
      text: pick(STORY_FALLBACKS, daySeed + index),
      format: "open",
      targets,
      suggest_voice: true,
      reply: "Thank you for sharing that.",
    };
  }
  if (slot === "followup") {
    return { index, slot, text: pick(FOLLOWUP_FALLBACKS, daySeed), format: "open", targets, reply: "Noted." };
  }
  return { index, slot, text: pick(WILDCARDS, daySeed), format: "open", targets: [], reply: "Love that." };
}

// Targets for each slot position, in SLOT_ORDER.
export function slotTargets(plan: Plan): string[][] {
  const gap = [...plan.gap];
  const story = [...plan.story];
  const quick = [...plan.quick];
  return SLOT_ORDER.map((slot) => {
    if (slot === "gap") return [gap.shift()!].filter(Boolean);
    if (slot === "story") return story.shift() ?? [];
    if (slot === "quick") return [quick.shift()!].filter(Boolean);
    if (slot === "followup") return plan.gap.slice(0, 1);
    return [];
  });
}

// Builds the final set: the AI's question where it passed the checks, a
// fallback where it didn't. Also stops the AI repeating itself within a set.
export function assembleSet(
  generated: unknown,
  plan: Plan,
  recent: string[],
  daySeed: number
): { questions: Question[]; aiCount: number } {
  const list = Array.isArray((generated as { questions?: unknown })?.questions)
    ? ((generated as { questions: unknown[] }).questions as unknown[])
    : [];
  const targets = slotTargets(plan);
  const seen = [...recent];
  const questions: Question[] = [];
  let aiCount = 0;
  SLOT_ORDER.forEach((slot, i) => {
    let q = checkQuestion(list[i], i, slot, seen);
    if (q) {
      // Gap and quick questions must aim at what was planned.
      if ((slot === "gap" || slot === "quick") && q.targets[0] !== targets[i][0]) q = { ...q, targets: [targets[i][0], ...q.targets] };
      aiCount++;
    } else {
      q = fallbackQuestion(i, slot, targets[i].length ? targets[i] : plan.gap.slice(0, 1), daySeed, seen);
    }
    questions.push(q);
    seen.push(q.text);
  });
  return { questions, aiCount };
}

// --- Prompts --------------------------------------------------------------------

export function daySeedOf(isoDate: string): number {
  return Math.floor(Date.parse(isoDate) / 86_400_000);
}

export function buildSetPrompt(input: {
  plan: Plan;
  portrait: string;
  openQuestions: string[];
  interests: string[];
  recentQuestions: string[];
  recentAnswers: { question: string; answer: string }[];
}): { system: string; user: string } {
  const describe = (k: string) => {
    const t = TRAIT_BY_KEY[k];
    return `${k} (${t.label}: 0 = "${t.low}", 100 = "${t.high}". ${t.description})`;
  };
  const targets = slotTargets(input.plan);
  const slots = SLOT_ORDER.map((slot, i) => {
    const tk = targets[i];
    switch (slot) {
      case "gap":
        return `${i}. gap filler. Target: ${describe(tk[0])}. A vivid everyday scenario, answered with "tap" (2-4 options, each with a 0-100 value for the target) or "slider" (slider_labels = [low pole, high pole] in that order).`;
      case "quick":
        return `${i}. quick pick. Target: ${describe(tk[0])}. One tap, playful, answerable in two seconds. "tap" with 2-3 options, each with a 0-100 value for the target.`;
      case "story":
        return `${i}. story prompt. Targets: ${tk.map(describe).join("; ")}. Open-ended ("open"), invites a real story; good to answer out loud.`;
      case "followup":
        return `${i}. follow-up. Build on something specific from their recent answers below (never quote them word for word). "open". targets: the traits it informs.`;
      default:
        return `${i}. wildcard. Pure fun, a little revealing, Atlanta flavor welcome. Any format; targets may be empty.`;
    }
  }).join("\n");

  const system = `You write the daily questions for Essense, a dating app for every kind of relationship: casual, serious, or in between. The voice is warm, witty and curious, like a perceptive friend; never clinical, never cheesy, never like a survey. Never call the app a matchmaker.

Rules:
- Exactly 10 questions, in the order given, each at most 220 characters.
- Every question must be fresh: nothing close to the recent questions listed.
- Never ask about race, ethnicity, body weight, income or salary, health conditions, sexual history, exact address, or full name.
- Questions are about the person themselves, not about what they want in a partner, unless the slot says so.
- Make every question a small scene, a dilemma or a game, never a survey item. Each one should be fun to answer in the first second of reading it.
  Boring: "How important is punctuality to you?"  Good: "Dinner's at 7:30. What time do you actually walk in?"
  Boring: "Are you introverted or extroverted?"  Good: "Three nights out in a row. Night four: round four, or phone on do not disturb?"
  Boring: "What are your hobbies?"  Good: "What's the thing you could talk about for 45 minutes without noticing?"
- Vary the shape across the 10: two-option "this or that" taps, 3-option taps, sliders with vivid poles, stories, and one playful wildcard. Avoid two questions in a row with the same shape or topic.
- Tap option labels are short (under 40 characters), specific and equally appealing. No option should be the obviously "good" answer.
- Slider poles are vivid and human ("Forgotten by lunch" / "Powers my whole week"), never "Low" / "High" or "Disagree" / "Agree".
- You may wrap one or two words of a question in *asterisks* to emphasize them.
- "reply" is a short warm reaction (at most 100 characters) shown after they answer. For "tap" options you may also give each option its own "reply".
- Respond with ONLY a JSON object: {"questions":[{"text","format","targets","options"?,"slider_labels"?,"suggest_voice"?,"reply"}]}. format is "open", "tap" or "slider". targets are trait keys from the slot. Tap options are {"label","value","reply"?}.`;

  const user = `What we know so far (private notes, never reveal them):
${input.portrait || "(nothing yet beyond their onboarding answers)"}

Still unclear about them: ${input.openQuestions.length ? input.openQuestions.join("; ") : "(nothing listed)"}
Interests: ${input.interests.length ? input.interests.join(", ") : "(none listed)"}

Recent answers:
${input.recentAnswers.length ? input.recentAnswers.map((a) => `Q: ${a.question}\nA: ${a.answer}`).join("\n") : "(none yet)"}

Recent questions to avoid repeating:
${input.recentQuestions.length ? input.recentQuestions.map((q) => `- ${q}`).join("\n") : "(none)"}

Today's 10 slots:
${slots}`;

  return { system, user };
}
