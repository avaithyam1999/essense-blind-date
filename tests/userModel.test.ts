import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { CORE_TRAIT_KEYS, TRAITS, TRAIT_KEYS } from "../supabase/functions/_shared/traits";
import {
  applyEvidence,
  buildTraitStates,
  checkEligibility,
  confidenceFor,
  emptyState,
  evidenceFromQuestionnaire,
  getToKnowProgress,
  interestsFromQuestionnaire,
  overallConfidence,
  relationshipTypeOf,
  relationshipTypesCompatible,
  type Evidence,
  type TraitState,
} from "../supabase/functions/_shared/userModel";
import { QUESTIONS } from "../lib/questions";

const ev = (trait_key: string, value: number, strength: 1 | 2 | 3 = 3): Evidence => ({
  trait_key,
  value,
  strength,
  source: "daily",
  source_ref: "test",
});

function allKnown(confidence: number): Record<string, TraitState> {
  return Object.fromEntries(TRAITS.map((t) => [t.key, { ...emptyState(t.key), confidence }]));
}

describe("trait catalog", () => {
  it("has unique keys and a core set", () => {
    expect(new Set(TRAIT_KEYS).size).toBe(TRAIT_KEYS.length);
    expect(CORE_TRAIT_KEYS).toEqual(
      expect.arrayContaining(["relationship_seriousness", "faith_importance", "conflict_directness", "social_battery", "pace"])
    );
  });

  it("matches the traits insert in user-model.sql", () => {
    const sql = readFileSync(join(__dirname, "../supabase/user-model.sql"), "utf8");
    const insert = sql.slice(sql.indexOf("insert into traits"), sql.indexOf("on conflict (key) do update"));
    const sqlKeys = [...insert.matchAll(/^\s*\('([a-z_]+)', '([a-z_]+)'/gm)].map((m) => `${m[1]}:${m[2]}`);
    expect(sqlKeys).toEqual(TRAITS.map((t) => `${t.key}:${t.group}`));
  });
});

describe("confidence", () => {
  it("grows with agreeing evidence on the agreed curve", () => {
    let s = emptyState("faith_importance");
    s = applyEvidence(s, ev("faith_importance", 80));
    expect(s.confidence).toBeCloseTo(0.39, 2);
    s = applyEvidence(s, ev("faith_importance", 80));
    expect(s.confidence).toBeCloseTo(0.63, 2);
    s = applyEvidence(s, ev("faith_importance", 80));
    expect(s.confidence).toBeCloseTo(0.78, 2);
    expect(s.score).toBe(80);
  });

  it("drops when evidence disagrees instead of flipping hard", () => {
    const agree = applyEvidence(applyEvidence(emptyState("pace"), ev("pace", 90)), ev("pace", 90));
    const clash = applyEvidence(applyEvidence(emptyState("pace"), ev("pace", 90)), ev("pace", 10));
    expect(clash.confidence).toBeLessThan(agree.confidence);
    expect(clash.score).toBe(50);
  });

  it("weights stronger evidence more", () => {
    const s = applyEvidence(applyEvidence(emptyState("ambition"), ev("ambition", 100, 3)), ev("ambition", 0, 1));
    expect(s.score).toBe(75);
  });

  it("is zero with no evidence", () => {
    expect(confidenceFor(0, 0, 0)).toBe(0);
  });

  it("ignores unknown trait keys when rebuilding", () => {
    const states = buildTraitStates([ev("retired_trait", 50), ev("warmth", 70)]);
    expect(states.retired_trait).toBeUndefined();
    expect(states.warmth.score).toBe(70);
  });
});

describe("eligibility", () => {
  const base = { questionDays: 5, states: allKnown(0.8), interestCount: 8, portraitRecognizable: true };

  it("passes when every gate holds", () => {
    expect(checkEligibility(base)).toMatchObject({ eligible: true, overall: 0.8, missing: [] });
  });

  it("needs 5 days of questions", () => {
    expect(checkEligibility({ ...base, questionDays: 4 }).eligible).toBe(false);
  });

  it("needs overall confidence of 0.7", () => {
    expect(checkEligibility({ ...base, states: allKnown(0.65) }).eligible).toBe(false);
  });

  it("needs every core trait at 0.5 even when overall is high", () => {
    const states = allKnown(0.9);
    states.pace = { ...states.pace, confidence: 0.4 };
    const result = checkEligibility({ ...base, states });
    expect(overallConfidence(states)).toBeGreaterThan(0.7);
    expect(result.eligible).toBe(false);
    expect(result.missing.join()).toContain("pace");
  });

  it("needs 8 interests and a recognizable portrait", () => {
    expect(checkEligibility({ ...base, interestCount: 7 }).eligible).toBe(false);
    expect(checkEligibility({ ...base, portraitRecognizable: false }).eligible).toBe(false);
  });

  it("reports progress between 0 and 1", () => {
    expect(getToKnowProgress({ questionDays: 0, states: allKnown(0), interestCount: 0 })).toBe(0);
    expect(getToKnowProgress({ questionDays: 5, states: allKnown(0.8), interestCount: 8 })).toBe(1);
    const mid = getToKnowProgress({ questionDays: 3, states: allKnown(0.4), interestCount: 3 });
    expect(mid).toBeGreaterThan(0);
    expect(mid).toBeLessThan(1);
  });
});

describe("relationship type", () => {
  it("pairs in between with anyone, but not casual with serious", () => {
    expect(relationshipTypesCompatible("casual", "casual")).toBe(true);
    expect(relationshipTypesCompatible("serious", "serious")).toBe(true);
    expect(relationshipTypesCompatible("in between", "casual")).toBe(true);
    expect(relationshipTypesCompatible("serious", "in between")).toBe(true);
    expect(relationshipTypesCompatible("casual", "serious")).toBe(false);
  });

  it("reads new and older stored answers", () => {
    const of = (v: string) => relationshipTypeOf({ values_lifestyle: { relationship_intent: v } });
    expect(of("casual")).toBe("casual");
    expect(of("serious")).toBe("serious");
    expect(of("long-term relationship")).toBe("serious");
    expect(of("short-term, open to long-term")).toBe("in between");
    expect(relationshipTypeOf({})).toBeNull();
  });

  it("offers exactly the three types in onboarding", () => {
    const q = QUESTIONS.find((x) => x.key === "relationship_intent");
    expect(q?.options?.map((o) => o.value)).toEqual(["casual", "in between", "serious"]);
  });
});

describe("seeding from onboarding", () => {
  const questionnaire = {
    values_lifestyle: {
      relationship_intent: "serious",
      career_centrality: 5,
      conflict_style: "direct and immediate",
      substance_use: "social drinker",
      chronotype: "night owl",
      religion_importance: 1,
    },
    interests: {
      top_hobbies: ["hiking", "cooking", "board games"],
      social_battery: 4,
      fitness_level: "regular gym-goer",
    },
    personality: { love_language: "physical touch", recharge_style: "alone time" },
    // An answer from the original daily-question bank.
    misc: { punctuality_style: "always early" },
  };

  it("turns answers into evidence on the right traits", () => {
    const states = buildTraitStates(evidenceFromQuestionnaire(questionnaire));
    expect(states.relationship_seriousness.score).toBe(100);
    expect(states.ambition.score).toBe(100);
    expect(states.faith_importance.score).toBe(0);
    expect(states.night_owl.score).toBe(90);
    expect(states.fitness.score).toBe(70);
    expect(states.outdoorsy.score).toBe(85);
    expect(states.physical_affection.score).toBe(90);
    expect(states.punctuality.score).toBe(95);
    expect(states.conflict_directness.confidence).toBeGreaterThan(0);
  });

  it("seeds at modest confidence so daily questions still matter", () => {
    const states = buildTraitStates(evidenceFromQuestionnaire(questionnaire));
    for (const s of Object.values(states)) expect(s.confidence).toBeLessThan(0.7);
    expect(overallConfidence(states)).toBeLessThan(0.7);
  });

  it("skips unanswered and unknown answers", () => {
    expect(evidenceFromQuestionnaire({ values_lifestyle: { conflict_style: "something custom" } })).toEqual([]);
    expect(evidenceFromQuestionnaire(null)).toEqual([]);
  });

  it("only produces evidence for traits in the catalog", () => {
    const every = Object.fromEntries(
      QUESTIONS.map((q) => [q.key, q.type === "scale" ? 3 : q.type === "multi_choice" ? q.options?.map((o) => o.value) : q.options?.[0]?.value])
    );
    for (const e of evidenceFromQuestionnaire({ all: every })) {
      expect(TRAIT_KEYS).toContain(e.trait_key);
      expect(e.value).toBeGreaterThanOrEqual(0);
      expect(e.value).toBeLessThanOrEqual(100);
    }
  });

  it("lists hobbies as interests with a category", () => {
    expect(interestsFromQuestionnaire(questionnaire)).toEqual([
      { label: "hiking", category: "outdoors", importance: 2 },
      { label: "cooking", category: "food_drink", importance: 2 },
      { label: "board games", category: "games", importance: 2 },
    ]);
  });
});
