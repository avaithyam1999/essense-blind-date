// The Essense interview: the sign-up conversation, as a deck of full-screen
// moments instead of a form. Formats change every few cards so it never
// feels like a survey: this-or-that duels, five-stop vibe scales, scenario
// picks, finish-the-sentence, a few real stories, and the interest cloud.
//
// How answers are stored (profiles.questionnaire):
//   - The four tap questions matching needs verbatim (relationship_intent,
//     wants_kids, substance_use, top_hobbies) keep their canonical values
//     from lib/questions.ts, under their category.
//   - Everything else becomes an entry in `open_answers` ({ key, prompt,
//     text }), written so the one-time AI read in seed-user-model
//     understands it without knowing the format ("This or that: A or B?" ->
//     "B"). Keys must be unique and stable.
//   - Availability is stored under `availability`.
//
// Never ask about race or ethnicity, weight, income, health or sexual
// history. Copy can change freely; keys and tap `value`s cannot.

import { QUESTIONS, type QuestionDef } from "./questions";

export interface Side {
  label: string;
  emoji: string;
}

export type InterviewStep =
  | { kind: "chapter"; n: number; title: string; line: string }
  | { kind: "duel"; key: string; prompt: string; a: Side; b: Side; quips?: [string, string] }
  | { kind: "scale"; key: string; prompt: string; low: Side; high: Side }
  | { kind: "pick"; question: QuestionDef; ask: string; emojis: Record<string, string>; quips?: Record<string, string> }
  | { kind: "scenario"; key: string; prompt: string; options: Side[]; quip?: string }
  | { kind: "multi"; question: QuestionDef; ask: string; emojis: Record<string, string> }
  | { kind: "open"; key: string; prompt: string; spark: string; skippable?: boolean; note?: string; targets: string[] }
  | { kind: "finish"; key: string; stem: string; placeholder: string; skippable?: boolean }
  | { kind: "availability"; ask: string }
  | { kind: "finale" };

const byKey = new Map(QUESTIONS.map((q) => [q.key, q]));
function tap(key: string): QuestionDef {
  const def = byKey.get(key);
  if (!def) throw new Error(`interview: unknown tap question "${key}"`);
  return def;
}

export const AVAILABILITY = [
  { value: "weekday_evenings", label: "Weeknight evenings", emoji: "🌆" },
  { value: "weekday_lunch", label: "Weekday lunch", emoji: "🥗" },
  { value: "weekend_days", label: "Weekend days", emoji: "☀️" },
  { value: "weekend_nights", label: "Weekend nights", emoji: "🌙" },
] as const;

export const INTERVIEW: InterviewStep[] = [
  { kind: "chapter", n: 1, title: "First impressions", line: "Quick ones first. Don't overthink it, your gut is the point." },
  {
    kind: "duel",
    key: "duel_saturday",
    prompt: "Saturday morning. Pick one.",
    a: { label: "Farmers market, coffee in hand", emoji: "☕️" },
    b: { label: "Sleeping in, zero alarms", emoji: "😴" },
  },
  {
    kind: "duel",
    key: "duel_trip",
    prompt: "Booking a trip.",
    a: { label: "Every day planned", emoji: "🗺️" },
    b: { label: "Land first, figure it out", emoji: "🎲" },
  },
  {
    kind: "duel",
    key: "duel_party",
    prompt: "At a party you don't know many people at.",
    a: { label: "Working the room by 10pm", emoji: "🪩" },
    b: { label: "One great conversation in the kitchen", emoji: "🫖" },
  },
  {
    kind: "duel",
    key: "duel_truth",
    prompt: "A friend asks if their new haircut works. It doesn't.",
    a: { label: "Tell them, kindly", emoji: "🗣️" },
    b: { label: "“It's growing on me”", emoji: "🙂" },
  },
  {
    kind: "scenario",
    key: "last_minute_plans",
    prompt: "6:04pm. A friend texts: “drinks in an hour?” You had no plans.",
    options: [
      { label: "Already looking for my keys", emoji: "🏃" },
      { label: "Depends who's going", emoji: "🤔" },
      { label: "Counter-offer: my couch, a movie", emoji: "🛋️" },
      { label: "Rain check, I'm in for the night", emoji: "🌧️" },
    ],
    quip: "Noted. That says more than you'd think.",
  },
  {
    kind: "open",
    key: "ideal_weekend",
    prompt: "Walk me through a really good Saturday, from when you wake up to when you get home.",
    spark: "Start with what you'd eat first…",
    targets: ["night_owl", "social_battery", "spontaneity", "outdoorsy"],
  },

  { kind: "chapter", n: 2, title: "The honest part", line: "The answers that save everyone time. No wrong ones." },
  {
    kind: "pick",
    question: tap("relationship_intent"),
    ask: "What are you *actually* hoping to find here?",
    emojis: { casual: "🍸", "in between": "🌱", serious: "💍" },
    quips: {
      casual: "Honest. Plenty of people here want exactly that.",
      "in between": "Open to whatever's real. Good place to start.",
      serious: "Good. Nobody's time gets wasted that way.",
    },
  },
  {
    kind: "pick",
    question: tap("wants_kids"),
    ask: "Kids, someday?",
    emojis: {
      yes: "👶",
      no: "🙅",
      unsure: "🤷",
      "already have kids, open to more": "🏡",
      "already have kids, done": "🧸",
    },
  },
  {
    kind: "pick",
    question: tap("substance_use"),
    ask: "Where do you land on drinking?",
    emojis: { "non-drinker": "🫖", "social drinker": "🥂", "regular drinker": "🍷", "420-friendly": "🌿", sober: "💧" },
  },
  {
    kind: "open",
    key: "late_date",
    prompt: "Your date is 25 minutes late and just texted “omw lol.” It bugs you. What do you actually say or do?",
    spark: "Be honest, not polite…",
    targets: ["conflict_directness", "honesty_directness", "punctuality"],
  },
  {
    kind: "scale",
    key: "scale_pace",
    prompt: "When there's a spark, how fast do you like things to move?",
    low: { label: "Slow burn", emoji: "🕯️" },
    high: { label: "All in", emoji: "🔥" },
  },
  {
    kind: "open",
    key: "working_toward",
    prompt: "What are you working toward right now, and how much of your week does it take up?",
    spark: "A career thing, a body thing, a side project…",
    targets: ["ambition", "need_for_space"],
  },

  { kind: "chapter", n: 3, title: "A life with you", line: "The everyday stuff. This is where chemistry actually lives." },
  {
    kind: "multi",
    question: tap("top_hobbies"),
    ask: "Pick the three things you *actually* spend your time on.",
    emojis: {
      hiking: "🥾",
      cooking: "🍳",
      reading: "📚",
      gaming: "🎮",
      "live music": "🎸",
      travel: "✈️",
      fitness: "🏋️",
      "art & museums": "🖼️",
      "board games": "🎲",
      dancing: "💃",
      photography: "📷",
      gardening: "🪴",
      volunteering: "🤝",
      sports: "🏀",
      writing: "✍️",
      crafting: "🧶",
    },
  },
  {
    kind: "duel",
    key: "duel_food",
    prompt: "New restaurant, menu in a language you can't read.",
    a: { label: "Point at something and pray", emoji: "🤞" },
    b: { label: "Find the chicken dish", emoji: "🍗" },
  },
  {
    kind: "duel",
    key: "duel_outdoors",
    prompt: "Perfect 72° afternoon.",
    a: { label: "Trail, patio, anywhere outside", emoji: "🌳" },
    b: { label: "Honestly? A cozy room and a good show", emoji: "📺" },
  },
  {
    kind: "duel",
    key: "duel_travel",
    prompt: "Free week off. Where are you?",
    a: { label: "On a plane somewhere new", emoji: "🌍" },
    b: { label: "Home, finally catching up on life", emoji: "🏠" },
  },
  {
    kind: "finish",
    key: "show_care",
    stem: "I show someone I care by…",
    placeholder: "remembering the tiny things they said once",
  },
  {
    kind: "open",
    key: "first_date_activity",
    prompt: "Describe a first date you'd genuinely enjoy. Not the polite answer.",
    spark: "Where, what time, what are you doing…",
    skippable: true,
    targets: ["food_adventure", "curiosity", "pace"],
  },
  { kind: "availability", ask: "When are you usually free for a first date?" },

  { kind: "chapter", n: 4, title: "How you're wired", line: "Almost there. These help us find someone you won't have to explain yourself to." },
  {
    kind: "scale",
    key: "scale_texting",
    prompt: "Seeing someone new. How much texting?",
    low: { label: "A check-in is plenty", emoji: "📵" },
    high: { label: "Good morning to good night", emoji: "💬" },
  },
  {
    kind: "scale",
    key: "scale_space",
    prompt: "In a relationship, how much time do you need to yourself?",
    low: { label: "Attached at the hip", emoji: "🫶" },
    high: { label: "Lots of me-time", emoji: "🎧" },
  },
  {
    kind: "scale",
    key: "scale_tidy",
    prompt: "Be honest. Your place right now.",
    low: { label: "Lived-in chaos", emoji: "🌪️" },
    high: { label: "Could host a photo shoot", emoji: "✨" },
  },
  {
    kind: "open",
    key: "rough_week",
    prompt: "After a rough week, what puts you back together?",
    spark: "People, a place, a ritual…",
    skippable: true,
    targets: ["social_battery", "need_for_space", "emotional_openness"],
  },
  {
    kind: "finish",
    key: "laugh",
    stem: "I laugh until I can't breathe when…",
    placeholder: "my friends start doing impressions",
    skippable: true,
  },
  {
    kind: "open",
    key: "faith",
    prompt: "Does faith or spirituality play a part in your life? How much would you want it in a partner's?",
    spark: "However much or little it matters…",
    skippable: true,
    note: "Only ever used to suggest better dates. Never shown to anyone.",
    targets: ["faith_importance"],
  },
  {
    kind: "open",
    key: "politics",
    prompt: "How much do you need a partner to see the world the way you do politically? Where's the line?",
    spark: "Dealbreakers, or room to disagree?",
    skippable: true,
    note: "Only ever used to suggest better dates. Never shown to anyone.",
    targets: ["politics_importance"],
  },

  { kind: "chapter", n: 5, title: "Lightning round", line: "Three quick ones and you're done." },
  {
    kind: "finish",
    key: "described_by_friends",
    stem: "My best friend would describe me as…",
    placeholder: "the one who always has a plan B",
    skippable: true,
  },
  {
    kind: "finish",
    key: "hot_take",
    stem: "My most harmless hot take:",
    placeholder: "brunch is just lunch with a cover charge",
    skippable: true,
  },
  {
    kind: "finish",
    key: "music_taste",
    stem: "On repeat lately:",
    placeholder: "a song, a show, a book, anything",
    skippable: true,
  },
  { kind: "finale" },
];

export type InterviewAnswerStep = Exclude<InterviewStep, { kind: "chapter" } | { kind: "finale" }>;

export function isQuestion(step: InterviewStep): step is InterviewAnswerStep {
  return step.kind !== "chapter" && step.kind !== "finale";
}

export function stepKey(step: InterviewAnswerStep): string {
  if (step.kind === "pick" || step.kind === "multi") return step.question.key;
  if (step.kind === "availability") return "availability";
  return step.key;
}

export const QUESTION_STEPS = INTERVIEW.filter(isQuestion);

// --- Turning answers into the stored questionnaire --------------------------

export type InterviewAnswer =
  | { kind: "choice"; value: string } // duel / scenario: the chosen label; pick: canonical value
  | { kind: "scale"; value: 1 | 2 | 3 | 4 | 5 }
  | { kind: "multi"; values: string[] }
  | { kind: "text"; text: string }
  | { kind: "skip" };

function scaleWords(step: Extract<InterviewStep, { kind: "scale" }>, v: number): string {
  const lean = v <= 2 ? step.low.label : v >= 4 ? step.high.label : "right in the middle";
  return `${v} of 5 (1 = "${step.low.label}", 5 = "${step.high.label}"), so ${v === 3 ? lean : `leaning "${lean}"`}`;
}

export interface StoredQuestionnaire {
  values_lifestyle: Record<string, unknown>;
  interests: Record<string, unknown>;
  personality: Record<string, unknown>;
  open_answers: { key: string; prompt: string; text: string }[];
  availability: string[];
  format: "interview_v2";
}

export function buildQuestionnaire(answers: Record<string, InterviewAnswer>): StoredQuestionnaire {
  const out: StoredQuestionnaire = {
    values_lifestyle: {},
    interests: {},
    personality: {},
    open_answers: [],
    availability: [],
    format: "interview_v2",
  };
  for (const step of QUESTION_STEPS) {
    const key = stepKey(step);
    const a = answers[key];
    if (!a || a.kind === "skip") continue;
    switch (step.kind) {
      case "pick":
        if (a.kind === "choice") out[step.question.category][key] = a.value;
        break;
      case "multi":
        if (a.kind === "multi" && a.values.length) out[step.question.category][key] = a.values;
        break;
      case "availability":
        if (a.kind === "multi") out.availability = a.values;
        break;
      case "duel":
        if (a.kind === "choice")
          out.open_answers.push({ key, prompt: `This or that: ${step.prompt} "${step.a.label}" or "${step.b.label}"?`, text: a.value });
        break;
      case "scenario":
        if (a.kind === "choice")
          out.open_answers.push({
            key,
            prompt: `${step.prompt} Options: ${step.options.map((o) => `"${o.label}"`).join(", ")}.`,
            text: a.value,
          });
        break;
      case "scale":
        if (a.kind === "scale") out.open_answers.push({ key, prompt: step.prompt, text: scaleWords(step, a.value) });
        break;
      case "open":
        if (a.kind === "text" && a.text.trim()) out.open_answers.push({ key, prompt: step.prompt, text: a.text.trim() });
        break;
      case "finish":
        if (a.kind === "text" && a.text.trim())
          out.open_answers.push({ key, prompt: `Finish the sentence: "${step.stem}"`, text: `${step.stem} ${a.text.trim()}` });
        break;
    }
  }
  return out;
}
