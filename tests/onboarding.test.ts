import { describe, expect, it } from "vitest";
import { INTERVIEW, QUESTION_STEPS, buildQuestionnaire, stepKey } from "../lib/interview";
import { TRAIT_KEYS } from "../supabase/functions/_shared/traits";
import { onboardingAnswers, parseUnderstanding } from "../supabase/functions/_shared/understanding";
import { evidenceFromQuestionnaire } from "../supabase/functions/_shared/userModel";

describe("the sign-up interview", () => {
  it("uses each answer key once", () => {
    const keys = QUESTION_STEPS.map(stepKey);
    expect(new Set(keys).size).toBe(keys.length);
  });

  it("asks every tap question matching needs", () => {
    const keys = QUESTION_STEPS.map(stepKey);
    for (const k of ["relationship_intent", "wants_kids", "substance_use", "top_hobbies", "availability"]) expect(keys).toContain(k);
  });

  it("aims open questions only at real traits", () => {
    for (const s of QUESTION_STEPS) if (s.kind === "open") for (const t of s.targets) expect(TRAIT_KEYS).toContain(t);
  });

  it("never asks about race or ethnicity", () => {
    const text = JSON.stringify(INTERVIEW).toLowerCase();
    expect(text).not.toMatch(/\brace\b|ethnic|skin|weigh/);
  });

  it("stores taps canonically and everything else as readable open answers", () => {
    const q = buildQuestionnaire({
      relationship_intent: { kind: "choice", value: "serious" },
      top_hobbies: { kind: "multi", values: ["cooking", "hiking"] },
      availability: { kind: "multi", values: ["weekend_nights"] },
      duel_trip: { kind: "choice", value: "Every day planned" },
      scale_pace: { kind: "scale", value: 2 },
      show_care: { kind: "text", text: "cooking for them" },
      laugh: { kind: "skip" },
    });
    expect(q.values_lifestyle.relationship_intent).toBe("serious");
    expect(q.interests.top_hobbies).toEqual(["cooking", "hiking"]);
    expect(q.availability).toEqual(["weekend_nights"]);
    const byKey = Object.fromEntries(q.open_answers.map((a) => [a.key, a]));
    expect(byKey.duel_trip.prompt).toContain("This or that");
    expect(byKey.duel_trip.text).toBe("Every day planned");
    expect(byKey.scale_pace.text).toContain('leaning "Slow burn"');
    expect(byKey.show_care.text).toBe("I show someone I care by… cooking for them");
    expect(byKey.laugh).toBeUndefined();
    // The server reads at most 30 open answers.
    expect(QUESTION_STEPS.filter((s) => !["pick", "multi", "availability"].includes(s.kind)).length).toBeLessThanOrEqual(30);
  });

  it("feeds the AI read and the tap evidence", () => {
    const q = buildQuestionnaire({
      relationship_intent: { kind: "choice", value: "casual" },
      late_date: { kind: "text", text: "I'd say it bugged me" },
    });
    expect(onboardingAnswers(q)).toHaveLength(1);
    expect(evidenceFromQuestionnaire(q as never).length).toBeGreaterThan(0);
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

import { scaleLabel } from "../lib/scaleLabel";
describe("scale labels for screen readers", () => {
  it("names the ends and the middle in words", () => {
    expect(scaleLabel(1, "Slow burn", "All in")).toBe("Slow burn");
    expect(scaleLabel(5, "Slow burn", "All in")).toBe("All in");
    expect(scaleLabel(2, "Slow burn", "All in")).toBe("Leaning toward Slow burn");
    expect(scaleLabel(3, "Slow burn", "All in")).toContain("middle");
  });
});
