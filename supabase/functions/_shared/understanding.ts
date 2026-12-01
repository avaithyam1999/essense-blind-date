// Turning answers into understanding.
//
// Tap and slider answers become evidence directly (no AI call). Open answers,
// typed or dictated, are read by the AI once the day's set is finished, in
// the same call that rewrites the person's portrait. That keeps it to two AI
// calls per person per day: one to write the set, one to understand it.

import { TRAITS, TRAIT_BY_KEY } from "./traits.ts";
import type { Question } from "./dailySet.ts";
import type { Evidence, EvidenceSource, Interest, InterestCategory, TraitState } from "./userModel.ts";

export interface StoredAnswer {
  id: string;
  question: Question;
  answer_text: string | null;
  answer_value: number | null; // tap: option index; slider: 1-5
  skipped: boolean;
}

const strengthFor = (q: Question): 1 | 2 => (q.slot === "gap" ? 2 : 1);

// Evidence from a tap or slider answer. Open and skipped answers give none
// here; open ones are handled by the AI pass.
export function directEvidence(a: StoredAnswer): Evidence[] {
  const q = a.question;
  if (a.skipped || a.answer_value === null || q.targets.length === 0) return [];
  const target = q.targets[0];
  if (!TRAIT_BY_KEY[target]) return [];

  let value: number | undefined;
  if (q.format === "slider") {
    const v = Math.round(a.answer_value);
    if (v < 1 || v > 5) return [];
    value = (v - 1) * 25;
  } else if (q.format === "tap") {
    value = q.options?.[a.answer_value]?.value;
  }
  if (value === undefined) return [];
  return [
    {
      trait_key: target,
      value,
      strength: strengthFor(q),
      source: "daily",
      source_ref: a.id,
      quote: q.format === "tap" ? q.options?.[a.answer_value]?.label ?? null : null,
    },
  ];
}

// The reply shown after an answer: the option's own reply, else the
// question's, else a neutral one.
export function replyFor(q: Question, answerValue: number | null, skipped: boolean): string {
  if (skipped) return "No problem, we'll skip that one.";
  if (q.format === "tap" && answerValue !== null) {
    const r = q.options?.[answerValue]?.reply;
    if (r) return r;
  }
  return q.reply ?? "Got it.";
}

// --- The end-of-day AI pass -----------------------------------------------------

const CATEGORIES: InterestCategory[] = [
  "outdoors",
  "food_drink",
  "arts_culture",
  "music",
  "games",
  "fitness_sports",
  "travel",
  "creative",
  "community",
  "learning",
  "media",
  "other",
];

export function buildUnderstandingPrompt(input: {
  portrait: string;
  states: Record<string, TraitState>;
  answers: StoredAnswer[];
  heading?: string; // defaults to "Today's answers"
}): { system: string; user: string } {
  const catalog = TRAITS.map((t) => `${t.key}: 0 = "${t.low}", 100 = "${t.high}"`).join("\n");
  const known = TRAITS.filter((t) => (input.states[t.key]?.confidence ?? 0) > 0)
    .map((t) => `${t.key} ~${input.states[t.key].score} (confidence ${input.states[t.key].confidence})`)
    .join(", ");
  const today = input.answers
    .filter((a) => !a.skipped)
    .map((a) => {
      const q = a.question;
      let ans = a.answer_text ?? "";
      if (q.format === "tap" && a.answer_value !== null) ans = q.options?.[a.answer_value]?.label ?? ans;
      if (q.format === "slider" && a.answer_value !== null) ans = `${a.answer_value}/5 between "${q.slider_labels?.[0]}" and "${q.slider_labels?.[1]}"`;
      return `[${a.id}] (${q.format}) Q: ${q.text}\nA: ${ans}`;
    })
    .join("\n\n");

  const system = `You help Essense, a dating app, understand a person from their own answers so it can suggest good dates. Be fair, specific and kind. Only infer what the answers actually support. Never infer or mention race, ethnicity, religion beyond what they said, health, or anything about their body.

Respond with ONLY a JSON object:
{
  "evidence": [{"answer_id", "trait_key", "value", "strength", "quote"}],
  "interests": [{"label", "category", "importance"}],
  "portrait": string,
  "open_questions": [string],
  "recognizable": boolean
}
- evidence: only for OPEN answers. value 0-100 on the trait's scale; strength 1 (a hint), 2 (clear), 3 (stated outright); quote = the few words that support it (at most 120 characters). Use only these trait keys:
${catalog}
- interests: specific things they are into, in their words ("Sunday runs on the Beltline"), category one of ${CATEGORIES.join(", ")}, importance 1-3.
- portrait: about 250 words, second-person notes for the app (not shown to them): who they are, what lights them up, what they need in a partner, likely dealbreakers. Update the previous portrait; don't start over or lose earlier facts unless contradicted.
- open_questions: up to 5 short things still unclear that matter for dating.
- recognizable: true only if a friend of theirs would recognize them from the portrait.`;

  const user = `Previous portrait:
${input.portrait || "(none yet)"}

Current trait estimates: ${known || "(none yet)"}

${input.heading ?? "Today's answers"}:
${today || "(all skipped)"}`;

  return { system, user };
}

export interface Understanding {
  evidence: Evidence[];
  interests: Interest[];
  portrait: string;
  openQuestions: string[];
  recognizable: boolean;
}

// Keeps only well-formed evidence about the given open answers. Onboarding
// reads pass source "onboarding" and cap strength at 2, so a first read never
// counts as much as something said outright in a daily answer.
export function parseUnderstanding(
  raw: unknown,
  answers: StoredAnswer[],
  opts: { source?: EvidenceSource; maxStrength?: 1 | 2 | 3 } = {}
): Understanding | null {
  const source = opts.source ?? "daily";
  const maxStrength = opts.maxStrength ?? 3;
  const r = raw as Record<string, unknown> | null;
  if (!r || typeof r.portrait !== "string" || !r.portrait.trim()) return null;
  const openIds = new Set(answers.filter((a) => !a.skipped && a.question.format === "open").map((a) => a.id));

  const evidence: Evidence[] = [];
  for (const e of Array.isArray(r.evidence) ? r.evidence : []) {
    const x = e as Record<string, unknown>;
    if (typeof x.answer_id !== "string" || !openIds.has(x.answer_id)) continue;
    if (typeof x.trait_key !== "string" || !TRAIT_BY_KEY[x.trait_key]) continue;
    const value = Number(x.value);
    const strength = Number(x.strength);
    if (!Number.isFinite(value) || value < 0 || value > 100) continue;
    if (![1, 2, 3].includes(strength)) continue;
    evidence.push({
      trait_key: x.trait_key,
      value: Math.round(value),
      strength: Math.min(strength, maxStrength) as 1 | 2 | 3,
      source,
      source_ref: x.answer_id,
      quote: typeof x.quote === "string" ? x.quote.slice(0, 200) : null,
    });
  }

  const interests: Interest[] = [];
  for (const i of Array.isArray(r.interests) ? r.interests : []) {
    const x = i as Record<string, unknown>;
    if (typeof x.label !== "string" || !x.label.trim() || x.label.length > 80) continue;
    const category = CATEGORIES.includes(x.category as InterestCategory) ? (x.category as InterestCategory) : "other";
    const imp = Number(x.importance);
    interests.push({ label: x.label.trim(), category, importance: ([1, 2, 3].includes(imp) ? imp : 2) as 1 | 2 | 3 });
  }

  const openQuestions = (Array.isArray(r.open_questions) ? r.open_questions : [])
    .filter((q): q is string => typeof q === "string" && q.trim().length > 0)
    .slice(0, 5)
    .map((q) => q.trim().slice(0, 200));

  return {
    evidence,
    interests,
    portrait: r.portrait.trim().slice(0, 4000),
    openQuestions,
    recognizable: r.recognizable === true,
  };
}

// --- Onboarding ------------------------------------------------------------------

export interface OnboardingOpenAnswer {
  key: string;
  prompt: string;
  text: string;
}

// The open onboarding answers (profiles.questionnaire.open_answers) in the
// shape the AI pass reads. Ids are "onboarding:<question key>".
export function onboardingAnswers(questionnaire: unknown): StoredAnswer[] {
  const list = (questionnaire as { open_answers?: unknown } | null)?.open_answers;
  if (!Array.isArray(list)) return [];
  return list
    .filter(
      (a): a is OnboardingOpenAnswer =>
        !!a &&
        typeof (a as OnboardingOpenAnswer).key === "string" &&
        typeof (a as OnboardingOpenAnswer).prompt === "string" &&
        typeof (a as OnboardingOpenAnswer).text === "string" &&
        (a as OnboardingOpenAnswer).text.trim().length > 0
    )
    .slice(0, 30)
    .map((a, i) => ({
      id: `onboarding:${a.key}`,
      question: { index: i, slot: "story", text: a.prompt.slice(0, 300), format: "open", targets: [] },
      answer_text: a.text.slice(0, 4000),
      answer_value: null,
      skipped: false,
    }));
}

// --- The "getting to know you" message ------------------------------------------

// The person never sees a number. They see where they are in the journey.
export function progressMessage(progress: number): string {
  if (progress < 0.25) return "We're just getting started.";
  if (progress < 0.5) return "We're starting to get a feel for you.";
  if (progress < 0.8) return "We're getting a real picture of who you are.";
  if (progress < 1) return "Almost there. Your first date isn't far off.";
  return "We know you well. Keep answering; it helps us find the right person.";
}
