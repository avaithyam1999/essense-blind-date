// The onboarding questions. Most are open-ended but pointed: each one is
// written to reveal specific traits (listed in `targets`, keys from
// supabase/functions/_shared/traits.ts). When onboarding finishes, the
// seed-user-model function has the AI read the open answers once and turn
// them into trait evidence and a first portrait.
//
// A few stay as taps because matching needs a clear answer: relationship
// type, kids, drinking, and favorite activities. Their `value`s are the
// canonical strings stored in profiles.questionnaire -- NEVER change existing
// values without migrating stored answers. `label` is what people see.
//
// Older profiles still hold answers to the earlier tap and scale questions
// (conflict_style, chronotype, career_centrality, ...). Those keys are still
// understood by evidenceFromQuestionnaire in _shared/userModel.ts.
//
// Questions with `allowCustom` also accept a free-text answer, stored under
// `<key>_custom` with the canonical key left unset.

export type QuestionType = "scale" | "single_choice" | "multi_choice" | "text";

export interface QuestionOption {
  value: string;
  label: string;
}

export interface QuestionDef {
  key: string;
  category: "values_lifestyle" | "interests" | "personality";
  type: QuestionType;
  prompt: string;
  options?: QuestionOption[]; // for single_choice / multi_choice
  scaleLabels?: [string, string]; // for scale, e.g. ["Routine", "Spontaneous"]
  skippable?: boolean;
  allowCustom?: boolean; // single_choice only: offer a write-your-own answer
  maxSelect?: number; // for multi_choice, e.g. top 3 hobbies
  targets?: string[]; // text only: trait keys the question is aimed at
}

export const QUESTIONS: QuestionDef[] = [
  // --- Values & lifestyle ---
  {
    key: "relationship_intent",
    category: "values_lifestyle",
    type: "single_choice",
    prompt: "What are you hoping to find here?",
    options: [
      { value: "casual", label: "Something casual — fun, no pressure" },
      { value: "in between", label: "Somewhere in between — let's see where it goes" },
      { value: "serious", label: "Something serious — a real partner" },
    ],
  },  {
    key: "wants_kids",
    category: "values_lifestyle",
    type: "single_choice",
    prompt: "Do you see kids in your future?",
    options: [
      { value: "yes", label: "Yes, definitely" },
      { value: "no", label: "No — not for me" },
      { value: "unsure", label: "Not sure yet" },
      { value: "already have kids, open to more", label: "I have kids, and I'm open to more" },
      { value: "already have kids, done", label: "I have kids, and my hands are full" },
    ],
  },  {
    key: "substance_use",
    category: "values_lifestyle",
    type: "single_choice",
    prompt: "Where do you land on drinking?",
    options: [
      { value: "non-drinker", label: "I don't drink" },
      { value: "social drinker", label: "Drinks with friends, that's about it" },
      { value: "regular drinker", label: "A good drink is one of life's regular pleasures" },
      { value: "420-friendly", label: "Not big on alcohol — 420-friendly though" },
      { value: "sober", label: "Sober, and happy about it" },
    ],
  },  {
    key: "late_date",
    category: "values_lifestyle",
    type: "text",
    prompt: "Your date is 25 minutes late and just texted “omw lol.” It bugs you. What do you actually say or do?",
    targets: ["conflict_directness", "honesty_directness", "punctuality"],
  },
  {
    key: "working_toward",
    category: "values_lifestyle",
    type: "text",
    prompt: "What are you working toward right now, and how much of your week does it take up?",
    targets: ["ambition", "need_for_space"],
  },
  {
    key: "faith",
    category: "values_lifestyle",
    type: "text",
    prompt: "Does faith or spirituality play a part in your life? How much would you want it in a partner's?",
    targets: ["faith_importance"],
    skippable: true,
  },
  {
    key: "politics",
    category: "values_lifestyle",
    type: "text",
    prompt: "How much do you need a partner to see the world the way you do politically? Where's the line?",
    targets: ["politics_importance"],
    skippable: true,
  },

  // --- Interests & activities ---
  {
    key: "top_hobbies",
    category: "interests",
    type: "multi_choice",
    prompt: "Pick the three things you actually spend your time on.",
    maxSelect: 3,
    options: [
      { value: "hiking", label: "Hiking" },
      { value: "cooking", label: "Cooking" },
      { value: "reading", label: "Reading" },
      { value: "gaming", label: "Gaming" },
      { value: "live music", label: "Live music" },
      { value: "travel", label: "Travel" },
      { value: "fitness", label: "Fitness" },
      { value: "art & museums", label: "Art & museums" },
      { value: "board games", label: "Board games" },
      { value: "dancing", label: "Dancing" },
      { value: "photography", label: "Photography" },
      { value: "gardening", label: "Gardening" },
      { value: "volunteering", label: "Volunteering" },
      { value: "sports", label: "Sports" },
      { value: "writing", label: "Writing" },
      { value: "crafting", label: "Crafting" },
    ],
  },  {
    key: "ideal_weekend",
    category: "interests",
    type: "text",
    prompt: "Walk me through a really good Saturday, from when you wake up to when you get home.",
    targets: ["night_owl", "social_battery", "spontaneity", "outdoorsy"],
  },
  {
    key: "staying_active",
    category: "interests",
    type: "text",
    prompt: "How do you like to stay active, if at all?",
    targets: ["fitness", "outdoorsy"],
    skippable: true,
  },
  {
    key: "travel",
    category: "interests",
    type: "text",
    prompt: "Last trip you took, and the next one you're itching to take?",
    targets: ["travel_appetite", "curiosity"],
    skippable: true,
  },
  {
    key: "first_date_activity",
    category: "interests",
    type: "text",
    prompt: "Describe a first date you'd genuinely enjoy, not the polite answer.",
    targets: ["food_adventure", "curiosity", "pace"],
    skippable: true,
  },
  {
    key: "music_taste",
    category: "interests",
    type: "text",
    prompt: "What's on repeat lately? A song, a show, a book, anything.",
    targets: [],
    skippable: true,
  },

  // --- Personality ---
  {
    key: "last_minute_plans",
    category: "personality",
    type: "text",
    prompt: "A friend texts at 6pm: “drinks in an hour?” You had no plans. What happens next, honestly?",
    targets: ["spontaneity", "social_battery"],
  },
  {
    key: "rough_week",
    category: "personality",
    type: "text",
    prompt: "After a rough week, what puts you back together?",
    targets: ["social_battery", "need_for_space", "emotional_openness"],
    skippable: true,
  },
  {
    key: "show_care",
    category: "personality",
    type: "text",
    prompt: "How do you show someone you care, without saying it?",
    targets: ["physical_affection", "warmth", "emotional_openness"],
  },
  {
    key: "laugh",
    category: "personality",
    type: "text",
    prompt: "What makes you laugh until you can't breathe?",
    targets: ["playfulness", "curiosity"],
    skippable: true,
  },
  {
    key: "biggest_pet_peeve",
    category: "personality",
    type: "text",
    prompt: "What's a tiny thing that drives you up the wall?",
    targets: [],
    skippable: true,
  },
  {
    key: "described_by_friends",
    category: "personality",
    type: "text",
    prompt: "Your best friend describes you in one sentence. What do they say?",
    targets: [],
    skippable: true,
  },
];
