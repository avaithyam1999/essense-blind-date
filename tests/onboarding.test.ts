import { describe, expect, it } from "vitest";
import { QUESTIONS } from "../lib/questions";
import { SCRIPT, scriptQuestionKeys } from "../lib/onboardingScript";
import { TRAIT_KEYS } from "../supabase/functions/_shared/traits";
import { onboardingAnswers, parseUnderstanding } from "../supabase/functions/_shared/understanding";
import { evidenceFromQuestionnaire } from "../supabase/functions/_shared/userModel";

describe("onboarding questions", () => {
  it("asks every question exactly once", () => {
    const asked = scriptQuestionKeys(SCRIPT);
    expect(new Set(asked).size).toBe(asked.length);
    expect([...asked].sort()).toEqual(QUESTIONS.map((q) => q.key).sort());
  });

  it("is mostly open-ended, with taps only where matching needs a clear answer", () => {
    const taps = QUESTIONS.filter((q) => q.type !== "text").map((q) => q.key);
    expect(taps.sort()).toEqual(["relationship_intent", "substance_use", "top_hobbies", "wants_kids"]);
  });

  it("aims open questions only at real traits", () => {
    for (const q of QUESTIONS.filter((x) => x.type === "text")) {
      for (const t of q.targets ?? []) expect(TRAIT_KEYS).toContain(t);
    }
  });
});

describe("reading open onboarding answers", () => {
  const questionnaire = {
    values_lifestyle: { relationship_intent: "serious", late_date: "I'd tell them it bugged me." },
    interests: {},
    personality: {},
    open_answers: [
      { key: "late_date", prompt: "Your date is 25 minutes late...", text: "I'd tell them it bugged me." },
      { key: "laugh", prompt: "What makes you laugh?", text: "   " },
      { bogus: true },
    ],
  };

  it("builds one answer per non-empty open answer", () => {
    const answers = onboardingAnswers(questionnaire);
    expect(answers).toHaveLength(1);
    expect(answers[0]).toMatchObject({ id: "onboarding:late_date", answer_text: "I'd tell them it bugged me." });
    expect(answers[0].question.format).toBe("open");
    expect(onboardingAnswers(null)).toEqual([]);
  });

  it("keeps onboarding evidence at modest strength", () => {
    const answers = onboardingAnswers(questionnaire);
    const parsed = parseUnderstanding(
      {
        portrait: "Direct, kind.",
        evidence: [
          { answer_id: "onboarding:late_date", trait_key: "conflict_directness", value: 85, strength: 3, quote: "tell them" },
          { answer_id: "onboarding:laugh", trait_key: "playfulness", value: 80, strength: 2 },
        ],
      },
      answers,
      { source: "onboarding", maxStrength: 2 }
    );
    expect(parsed?.evidence).toEqual([
      { trait_key: "conflict_directness", value: 85, strength: 2, source: "onboarding", source_ref: "onboarding:late_date", quote: "tell them" },
    ]);
  });

  it("doesn't treat the open answer list as tap answers", () => {
    const ev = evidenceFromQuestionnaire(questionnaire);
    expect(ev.every((e) => e.source_ref !== "0" && e.source_ref !== "open_answers")).toBe(true);
    expect(ev.some((e) => e.trait_key === "relationship_seriousness")).toBe(true);
  });
});
