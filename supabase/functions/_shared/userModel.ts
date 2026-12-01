// The user model: how answers become trait scores with confidence.
//
// Pure functions only (no Deno or network APIs), so edge functions and the
// app's test runner share one implementation.
//
// Every answer produces evidence: (trait, value 0-100, strength 1-3, quote).
// A trait's score is the strength-weighted average of its evidence, and its
// confidence grows with the total strength and shrinks when the evidence
// disagrees. Scores are always recomputable from the stored evidence, so
// changing these rules later never loses information.

import { CORE_TRAIT_KEYS, TRAITS, TRAIT_BY_KEY } from "./traits.ts";

export type EvidenceSource = "onboarding" | "daily" | "decline" | "date";

export interface Evidence {
  trait_key: string;
  value: number; // 0-100, 0 = the trait's low pole
  strength: 1 | 2 | 3; // 1 = a hint, 3 = a direct, unambiguous answer
  source: EvidenceSource;
  source_ref: string; // question key or answer id the evidence came from
  quote?: string | null;
}

export interface TraitState {
  trait_key: string;
  score: number; // 0-100
  confidence: number; // 0-1
  weight_sum: number;
  value_sum: number;
  value_sq_sum: number;
}

export interface Interest {
  label: string;
  category: InterestCategory;
  importance: 1 | 2 | 3;
}

export type InterestCategory =
  | "outdoors"
  | "food_drink"
  | "arts_culture"
  | "music"
  | "games"
  | "fitness_sports"
  | "travel"
  | "creative"
  | "community"
  | "learning"
  | "media"
  | "other";

// --- Confidence -------------------------------------------------------------

// Tuned so one strong answer (strength 3) gives about 0.4, two strong answers
// that agree about 0.63, and three about 0.78.
const CONFIDENCE_SCALE = 6;
// How much fully contradictory evidence (a 50-point standard deviation) can
// cut confidence.
const DISAGREEMENT_PENALTY = 0.6;

export const CORE_MIN_CONFIDENCE = 0.5;
export const OVERALL_MIN_CONFIDENCE = 0.7;
export const MIN_QUESTION_DAYS = 5;
export const MIN_INTERESTS = 8;

const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));
const round2 = (n: number) => Math.round(n * 100) / 100;

export function emptyState(trait_key: string): TraitState {
  return { trait_key, score: 50, confidence: 0, weight_sum: 0, value_sum: 0, value_sq_sum: 0 };
}

export function confidenceFor(weightSum: number, valueSum: number, valueSqSum: number): number {
  if (weightSum <= 0) return 0;
  const mean = valueSum / weightSum;
  const variance = Math.max(0, valueSqSum / weightSum - mean * mean);
  const sd = Math.sqrt(variance);
  const base = 1 - Math.exp(-weightSum / CONFIDENCE_SCALE);
  const agreement = 1 - DISAGREEMENT_PENALTY * clamp(sd / 50, 0, 1);
  return round2(clamp(base * agreement, 0, 1));
}

export function applyEvidence(state: TraitState, ev: Evidence): TraitState {
  const value = clamp(ev.value, 0, 100);
  const w = ev.strength;
  const weight_sum = state.weight_sum + w;
  const value_sum = state.value_sum + w * value;
  const value_sq_sum = state.value_sq_sum + w * value * value;
  return {
    trait_key: state.trait_key,
    score: Math.round(value_sum / weight_sum),
    confidence: confidenceFor(weight_sum, value_sum, value_sq_sum),
    weight_sum,
    value_sum,
    value_sq_sum,
  };
}

// Rebuilds every trait from scratch. Unknown trait keys are ignored so a
// retired trait can't break the build.
export function buildTraitStates(evidence: Evidence[]): Record<string, TraitState> {
  const states: Record<string, TraitState> = {};
  for (const t of TRAITS) states[t.key] = emptyState(t.key);
  for (const ev of evidence) {
    if (!TRAIT_BY_KEY[ev.trait_key]) continue;
    states[ev.trait_key] = applyEvidence(states[ev.trait_key], ev);
  }
  return states;
}

// Weighted average of trait confidences; essential traits count triple.
export function overallConfidence(states: Record<string, TraitState>): number {
  let total = 0;
  let weights = 0;
  for (const t of TRAITS) {
    total += (states[t.key]?.confidence ?? 0) * t.weight;
    weights += t.weight;
  }
  return weights === 0 ? 0 : round2(total / weights);
}

export interface EligibilityInput {
  questionDays: number; // days with a completed daily set after onboarding
  states: Record<string, TraitState>;
  interestCount: number;
  portraitRecognizable: boolean; // AI check: could a friend recognize them?
}

export interface Eligibility {
  eligible: boolean;
  overall: number;
  missing: string[]; // human-readable reasons, for logs and admin tools only
}

export function checkEligibility(input: EligibilityInput): Eligibility {
  const overall = overallConfidence(input.states);
  const missing: string[] = [];
  if (input.questionDays < MIN_QUESTION_DAYS) {
    missing.push(`question days ${input.questionDays}/${MIN_QUESTION_DAYS}`);
  }
  if (overall < OVERALL_MIN_CONFIDENCE) missing.push(`overall confidence ${overall}/${OVERALL_MIN_CONFIDENCE}`);
  for (const key of CORE_TRAIT_KEYS) {
    const c = input.states[key]?.confidence ?? 0;
    if (c < CORE_MIN_CONFIDENCE) missing.push(`core trait ${key} ${c}/${CORE_MIN_CONFIDENCE}`);
  }
  if (input.interestCount < MIN_INTERESTS) missing.push(`interests ${input.interestCount}/${MIN_INTERESTS}`);
  if (!input.portraitRecognizable) missing.push("portrait not yet recognizable");
  return { eligible: missing.length === 0, overall, missing };
}

// Progress for the "we're getting to know you" meter, 0-1. Never shown as a
// number; the app turns it into a friendly message.
export function getToKnowProgress(input: Omit<EligibilityInput, "portraitRecognizable">): number {
  const days = clamp(input.questionDays / MIN_QUESTION_DAYS, 0, 1);
  const conf = clamp(overallConfidence(input.states) / OVERALL_MIN_CONFIDENCE, 0, 1);
  return round2(Math.min(days, conf) * 0.5 + ((days + conf) / 2) * 0.5);
}

// --- Relationship type --------------------------------------------------------

export type RelationshipType = "casual" | "in between" | "serious";

// "in between" pairs with anyone; casual and serious don't pair with each
// other.
export function relationshipTypesCompatible(a: RelationshipType, b: RelationshipType): boolean {
  if (a === "in between" || b === "in between") return true;
  return a === b;
}

// --- Seeding from onboarding --------------------------------------------------

type Scale = 1 | 2 | 3 | 4 | 5;

// Maps a 1-5 answer onto 0-100, low label = 0.
export const scaleTo100 = (v: number) => clamp(Math.round((Number(v) - 1) * 25), 0, 100);

// Single-choice answers: value -> list of [trait, value 0-100, strength].
type ChoiceMap = Record<string, [string, number, 1 | 2 | 3][]>;

const CHOICE_EVIDENCE: Record<string, ChoiceMap> = {
  relationship_intent: {
    casual: [["relationship_seriousness", 0, 3]],
    "in between": [["relationship_seriousness", 50, 3]],
    serious: [["relationship_seriousness", 100, 3]],
  },
  conflict_style: {
    "direct and immediate": [["conflict_directness", 90, 2]],
    "collaborative problem-solver": [["conflict_directness", 65, 2], ["warmth", 65, 1]],
    "needs time to process first": [["conflict_directness", 35, 2]],
    "avoids conflict, works on it": [["conflict_directness", 10, 2]],
  },
  substance_use: {
    "non-drinker": [["drinking", 0, 3]],
    sober: [["drinking", 0, 3]],
    "social drinker": [["drinking", 45, 3]],
    "regular drinker": [["drinking", 85, 3]],
    "420-friendly": [["drinking", 20, 2]],
  },
  chronotype: {
    "early bird": [["night_owl", 10, 3]],
    "somewhere in between": [["night_owl", 50, 3]],
    "night owl": [["night_owl", 90, 3]],
  },
  travel_frequency: {
    "rarely travels": [["travel_appetite", 15, 2]],
    "few times a year": [["travel_appetite", 45, 2]],
    "monthly if possible": [["travel_appetite", 75, 2]],
    "constantly on the move": [["travel_appetite", 95, 2]],
  },
  fitness_level: {
    "not really into it": [["fitness", 10, 3]],
    "casually active": [["fitness", 40, 3]],
    "regular gym-goer": [["fitness", 70, 3]],
    "highly active/athlete": [["fitness", 95, 3]],
  },
  food_style: {
    "adventurous eater": [["food_adventure", 90, 2]],
    "comfort food loyalist": [["food_adventure", 20, 2]],
    "foodie/loves fine dining": [["food_adventure", 80, 2]],
  },
  hosting_style: {
    "hosting it": [["social_battery", 75, 1], ["warmth", 70, 1]],
    "the last one to leave": [["social_battery", 90, 1]],
    "there for an hour, then gone": [["social_battery", 45, 1]],
    "not there": [["social_battery", 15, 1]],
  },
  humor_style: {
    "silly/goofy": [["playfulness", 85, 1]],
    punny: [["playfulness", 80, 1]],
    "witty/quick": [["playfulness", 65, 1]],
    observational: [["playfulness", 60, 1]],
    "dark humor": [["playfulness", 55, 1]],
    "dry/sarcastic": [["playfulness", 45, 1]],
  },
  love_language: {
    "physical touch": [["physical_affection", 90, 2]],
    "quality time": [["need_for_space", 25, 1]],
    "words of affirmation": [["emotional_openness", 70, 1]],
  },
  recharge_style: {
    "alone time": [["need_for_space", 80, 2], ["social_battery", 25, 1]],
    "time with close friends": [["social_battery", 70, 1], ["need_for_space", 40, 1]],
    "physical activity": [["fitness", 70, 1]],
    "creative outlets": [["curiosity", 65, 1]],
  },
  communication_style: {
    direct: [["honesty_directness", 85, 2]],
    "gentle/diplomatic": [["honesty_directness", 30, 2]],
    "needs processing time": [["honesty_directness", 45, 1], ["conflict_directness", 35, 1]],
    "very expressive": [["emotional_openness", 85, 1], ["honesty_directness", 65, 1]],
  },
  // Answers collected by the original daily-question bank.
  punctuality_style: {
    "always early": [["punctuality", 95, 2]],
    "right on time": [["punctuality", 80, 2]],
    "fashionably late": [["punctuality", 40, 2]],
    "time optimist": [["punctuality", 20, 2]],
  },
  money_style: {
    saver: [["money_saver", 85, 2]],
    spender: [["money_saver", 20, 2]],
    "generous with others": [["generosity", 85, 2], ["money_saver", 40, 1]],
    "budgeting in progress": [["money_saver", 45, 1]],
  },
  texting_style: {
    "instant replier": [["contact_frequency", 90, 2]],
    "batch replier": [["contact_frequency", 40, 2]],
    "voice notes": [["contact_frequency", 70, 1], ["emotional_openness", 65, 1]],
    "calls over texts": [["contact_frequency", 60, 1]],
  },
  celebration_style: {
    "big party": [["social_battery", 90, 1]],
    "small dinner": [["social_battery", 50, 1]],
    "quiet day": [["social_battery", 20, 1]],
    "spontaneous adventure": [["spontaneity", 85, 1], ["risk_appetite", 70, 1]],
  },
};

// 1-5 scale answers: question key -> [trait, strength, inverted?].
const SCALE_EVIDENCE: Record<string, [string, 1 | 2 | 3, boolean][]> = {
  career_centrality: [["ambition", 2, false]],
  routine_vs_spontaneity: [["spontaneity", 2, false]],
  planner_vs_spontaneous: [["spontaneity", 2, false]],
  religion_importance: [["faith_importance", 3, false]],
  politics_importance: [["politics_importance", 3, false]],
  social_battery: [["social_battery", 2, false]],
  social_energy_scale: [["social_battery", 2, false]],
  emotional_expressiveness: [["emotional_openness", 2, false]],
  // Original daily-question bank.
  tidiness_scale: [["tidiness", 2, false]],
  risk_appetite: [["risk_appetite", 2, false]],
  family_closeness: [["family_closeness", 2, false]],
  novelty_seeking: [["food_adventure", 1, false], ["curiosity", 1, false]],
  outdoors_affinity: [["outdoorsy", 2, false]],
  // "Words of reassurance help me" (1) .. "Steady on my own" (5)
  reassurance_style: [["steadiness", 1, false]],
};

const HOBBY_INTERESTS: Record<string, InterestCategory> = {
  hiking: "outdoors",
  cooking: "food_drink",
  reading: "learning",
  gaming: "games",
  "live music": "music",
  travel: "travel",
  fitness: "fitness_sports",
  "art & museums": "arts_culture",
  "board games": "games",
  dancing: "music",
  photography: "creative",
  gardening: "outdoors",
  volunteering: "community",
  sports: "fitness_sports",
  writing: "creative",
  crafting: "creative",
};

// Light hints from hobbies; strength 1 so a direct answer always outweighs.
const HOBBY_EVIDENCE: Record<string, [string, number][]> = {
  hiking: [["outdoorsy", 85]],
  gardening: [["outdoorsy", 70]],
  fitness: [["fitness", 75]],
  sports: [["fitness", 70]],
  travel: [["travel_appetite", 75]],
  reading: [["curiosity", 70]],
  "art & museums": [["curiosity", 65]],
  volunteering: [["generosity", 80]],
  dancing: [["playfulness", 70]],
};

type Questionnaire = Record<string, Record<string, unknown> | unknown[] | undefined> | null | undefined;

function allAnswers(questionnaire: Questionnaire): Record<string, unknown> {
  const flat: Record<string, unknown> = {};
  for (const [name, group] of Object.entries(questionnaire ?? {})) {
    // open_answers repeats the open answers with their prompts, for the AI.
    if (name === "open_answers" || Array.isArray(group)) continue;
    if (group && typeof group === "object") Object.assign(flat, group);
  }
  return flat;
}

// Evidence from the onboarding chat plus any answers to the original
// daily-question bank (both live in profiles.questionnaire).
export function evidenceFromQuestionnaire(questionnaire: Questionnaire): Evidence[] {
  const answers = allAnswers(questionnaire);
  const out: Evidence[] = [];
  const push = (trait_key: string, value: number, strength: 1 | 2 | 3, source_ref: string) =>
    out.push({ trait_key, value, strength, source: "onboarding", source_ref });

  for (const [key, map] of Object.entries(CHOICE_EVIDENCE)) {
    const v = answers[key];
    if (typeof v !== "string") continue;
    for (const [trait, value, strength] of map[v] ?? []) push(trait, value, strength, key);
  }

  for (const [key, targets] of Object.entries(SCALE_EVIDENCE)) {
    const v = answers[key];
    if (v === undefined || v === null || Number.isNaN(Number(v))) continue;
    const base = scaleTo100(Number(v) as Scale);
    for (const [trait, strength, inverted] of targets) push(trait, inverted ? 100 - base : base, strength, key);
  }

  const hobbies = Array.isArray(answers.top_hobbies) ? (answers.top_hobbies as string[]) : [];
  for (const h of hobbies) {
    for (const [trait, value] of HOBBY_EVIDENCE[h] ?? []) push(trait, value, 1, "top_hobbies");
  }

  return out;
}

export function interestsFromQuestionnaire(questionnaire: Questionnaire): Interest[] {
  const answers = allAnswers(questionnaire);
  const hobbies = Array.isArray(answers.top_hobbies) ? (answers.top_hobbies as string[]) : [];
  return hobbies
    .filter((h) => typeof h === "string" && h.trim())
    .map((h) => ({ label: h, category: HOBBY_INTERESTS[h] ?? "other", importance: 2 as const }));
}

// Maps the questionnaire's relationship answer (including values stored
// before the three-way choice) onto the three relationship types.
export function relationshipTypeOf(questionnaire: Questionnaire): RelationshipType | null {
  const v = allAnswers(questionnaire).relationship_intent;
  switch (v) {
    case "casual":
      return "casual";
    case "serious":
    case "long-term relationship":
      return "serious";
    case "in between":
    case "long-term, open to short-term":
    case "short-term, open to long-term":
    case "not sure yet, figuring it out":
      return "in between";
    default:
      return null;
  }
}
