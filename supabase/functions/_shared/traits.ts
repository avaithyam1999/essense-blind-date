// The trait catalog: the dimensions Essense uses to understand a person.
//
// Every trait is a 0-100 score with its own confidence (see userModel.ts).
// 0 is the `low` pole and 100 the `high` pole; neither end is better.
//
// Fields:
//   group    which part of the compatibility score the trait feeds
//   weight   how much knowing it matters for matching (1 = nice to know,
//            3 = essential). Drives overall confidence and the daily
//            question planner.
//   compare  how two people's scores are compared when matching:
//              similar     should line up (values, relationship style)
//              tolerant    a small gap is fine (life shape)
//              complement  some difference can help
//   core     must be known (confidence >= CORE_MIN_CONFIDENCE) before a
//            person can be proposed for a first date
//
// Keep this list in sync with the `traits` insert in
// supabase/user-model.sql (tests/userModel.test.ts checks it).
// Never rename a key once users have evidence stored against it.

export type TraitGroup = "values" | "life_shape" | "character" | "relationship" | "goals";
export type TraitCompare = "similar" | "tolerant" | "complement";

export interface TraitDef {
  key: string;
  group: TraitGroup;
  label: string;
  low: string;
  high: string;
  description: string;
  weight: 1 | 2 | 3;
  compare: TraitCompare;
  core?: boolean;
}

export const TRAITS: TraitDef[] = [
  // --- Values ---
  { key: "family_closeness", group: "values", label: "Family closeness", low: "Independent from family", high: "Family is woven into every week", description: "How close and in touch the person is with their family. Distance is not a flaw.", weight: 2, compare: "similar" },
  { key: "faith_importance", group: "values", label: "Faith", low: "Not part of life", high: "Central to life", description: "How important religion or spirituality is in their life and in a partner.", weight: 3, compare: "similar", core: true },
  { key: "politics_importance", group: "values", label: "Politics", low: "Rarely matters", high: "Very important", description: "How much political views matter to them day to day and in a partner.", weight: 2, compare: "similar" },
  { key: "ambition", group: "values", label: "Ambition", low: "A job is a job", high: "Career is a big part of me", description: "How central work and career growth are to their identity and time.", weight: 2, compare: "similar" },
  { key: "money_saver", group: "values", label: "Money style", low: "Money is for living now", high: "Careful saver", description: "Everyday relationship with money, from enjoying it now to saving for later. Never judgmental.", weight: 2, compare: "tolerant" },
  { key: "generosity", group: "values", label: "Generosity", low: "Keeps things even", high: "Gives freely", description: "How readily they give time, money and effort to the people around them.", weight: 1, compare: "similar" },
  { key: "honesty_directness", group: "values", label: "Honesty style", low: "Tactful, softens things", high: "Says it straight", description: "Whether they lean toward blunt honesty or careful tact when the truth is uncomfortable.", weight: 2, compare: "tolerant" },

  // --- Life shape ---
  { key: "spontaneity", group: "life_shape", label: "Plans vs spontaneity", low: "Loves a plan and a routine", high: "Throws out the plan", description: "Preference for routine and planning versus going with the flow.", weight: 2, compare: "complement" },
  { key: "night_owl", group: "life_shape", label: "Daily rhythm", low: "Early bird", high: "Night owl", description: "When in the day they come alive.", weight: 1, compare: "tolerant" },
  { key: "social_battery", group: "life_shape", label: "Social battery", low: "Recharges alone", high: "Energized by people", description: "How much social time energizes versus drains them.", weight: 3, compare: "tolerant", core: true },
  { key: "outdoorsy", group: "life_shape", label: "Outdoors", low: "Happiest indoors", high: "Happiest outside", description: "How much of their happy place is outdoors versus indoors.", weight: 1, compare: "tolerant" },
  { key: "tidiness", group: "life_shape", label: "Tidiness", low: "Comfortably lived-in", high: "Everything in its place", description: "How tidy and organized they keep their space day to day.", weight: 1, compare: "tolerant" },
  { key: "drinking", group: "life_shape", label: "Drinking", low: "Doesn't drink", high: "Drinks regularly", description: "How much alcohol is part of their social life.", weight: 2, compare: "tolerant" },
  { key: "travel_appetite", group: "life_shape", label: "Travel", low: "Rarely travels", high: "Always on the move", description: "How much they travel or want to.", weight: 1, compare: "tolerant" },
  { key: "fitness", group: "life_shape", label: "Active lifestyle", low: "Not really into it", high: "Training is part of who I am", description: "How much exercise and physical activity shape their week.", weight: 2, compare: "tolerant" },
  { key: "food_adventure", group: "life_shape", label: "Food", low: "Loyal to favorites", high: "Will try anything", description: "Openness to new food, places and experiences around eating.", weight: 1, compare: "tolerant" },
  { key: "punctuality", group: "life_shape", label: "Punctuality", low: "Runs on their own time", high: "Always early", description: "How they relate to time and being on time.", weight: 1, compare: "tolerant" },

  // --- Character ---
  { key: "warmth", group: "character", label: "Warmth", low: "Reserved at first", high: "Warm from the first minute", description: "How quickly and openly warm they are with people.", weight: 2, compare: "similar" },
  { key: "emotional_openness", group: "character", label: "Emotional openness", low: "Keeps feelings close", high: "Wears their heart on their sleeve", description: "How readily they share what they feel.", weight: 2, compare: "similar" },
  { key: "conflict_directness", group: "character", label: "Conflict style", low: "Needs space before talking", high: "Addresses it right away", description: "How they handle disagreement: right away, together, after time to think, or by avoiding it.", weight: 3, compare: "similar", core: true },
  { key: "curiosity", group: "character", label: "Curiosity", low: "Content with what they know", high: "Always learning something", description: "Appetite for new ideas, skills and questions.", weight: 2, compare: "similar" },
  { key: "playfulness", group: "character", label: "Playfulness", low: "Dry and understated", high: "Silly and playful", description: "How playful and goofy their humor and energy are.", weight: 2, compare: "similar" },
  { key: "steadiness", group: "character", label: "Steadiness", low: "Feels things intensely", high: "Calm under pressure", description: "How steady they stay when life gets stressful.", weight: 2, compare: "complement" },
  { key: "risk_appetite", group: "character", label: "Risk appetite", low: "Plays it safe", high: "Rolls the dice", description: "Comfort with uncertainty and new risks in everyday choices.", weight: 1, compare: "tolerant" },

  // --- Relationship style ---
  { key: "need_for_space", group: "relationship", label: "Space vs togetherness", low: "Wants lots of time together", high: "Needs plenty of own time", description: "How much independent time they need inside a relationship.", weight: 3, compare: "similar" },
  { key: "pace", group: "relationship", label: "Pace", low: "Takes it slow", high: "Moves fast when it feels right", description: "How quickly they like things to progress once there is a spark.", weight: 3, compare: "similar", core: true },
  { key: "contact_frequency", group: "relationship", label: "Keeping in touch", low: "Checks in now and then", high: "Talks all day", description: "How often they like to text or talk with someone they are seeing.", weight: 2, compare: "similar" },
  { key: "physical_affection", group: "relationship", label: "Affection", low: "Shows care in other ways", high: "Very physically affectionate", description: "How much physical closeness is part of how they show and feel care.", weight: 2, compare: "similar" },

  // --- Goals ---
  { key: "relationship_seriousness", group: "goals", label: "What they're looking for", low: "Something casual", high: "Something serious", description: "Whether they want something casual, serious, or in between right now.", weight: 3, compare: "similar", core: true },
  { key: "rootedness", group: "goals", label: "Staying put", low: "Could move anywhere", high: "Rooted in Atlanta", description: "How settled they are in the city and how likely to stay.", weight: 1, compare: "tolerant" },
];

export const TRAIT_KEYS = TRAITS.map((t) => t.key);
export const TRAIT_BY_KEY: Record<string, TraitDef> = Object.fromEntries(TRAITS.map((t) => [t.key, t]));
export const CORE_TRAIT_KEYS = TRAITS.filter((t) => t.core).map((t) => t.key);
