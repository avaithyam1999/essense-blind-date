import { describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";

vi.mock("../lib/supabase", () => ({ supabase: {} }));

import { TRAITS, TRAIT_BY_KEY } from "../supabase/functions/_shared/traits";
import { emptyState, type TraitState } from "../supabase/functions/_shared/userModel";
import {
  SLOT_ORDER,
  assembleSet,
  buildSetPrompt,
  checkQuestion,
  fallbackQuestion,
  isBlocked,
  isRepeat,
  planDay,
  similarity,
  slotTargets,
  traitPriority,
  type Question,
} from "../supabase/functions/_shared/dailySet";
import {
  directEvidence,
  parseUnderstanding,
  progressMessage,
  replyFor,
  type StoredAnswer,
} from "../supabase/functions/_shared/understanding";
import { parseJsonText } from "../supabase/functions/_shared/anthropic";
import { answerError, daysSinceAsked, publicQuestion, resolveAskDate } from "../supabase/functions/daily-set/logic";
import { answerQuestion, fetchTodaysSet, localDate, remaining, type DailySet } from "../lib/dailySet";

const states = (conf: Record<string, number> = {}): Record<string, TraitState> =>
  Object.fromEntries(TRAITS.map((t) => [t.key, { ...emptyState(t.key), confidence: conf[t.key] ?? 0 }]));

describe("planning the day", () => {
  it("aims gap fillers at important traits we know least", () => {
    const allKnown = Object.fromEntries(TRAITS.map((t) => [t.key, 0.9]));
    const plan = planDay(states({ ...allKnown, pace: 0, faith_importance: 0.1 }), {}, false);
    expect(plan.gap.slice(0, 2)).toEqual(["pace", "faith_importance"]);
    expect(plan.gap).toHaveLength(4);
    expect(plan.story).toHaveLength(2);
    expect(plan.quick).toHaveLength(2);
    expect(plan.followup).toBe(false);
  });

  it("never plans the same trait twice in a day", () => {
    const plan = planDay(states(), {}, true);
    const all = [...plan.gap, ...plan.story.flat(), ...plan.quick];
    expect(new Set(all).size).toBe(all.length);
  });

  it("backs off traits asked about yesterday", () => {
    const s = states();
    expect(traitPriority(s.pace, 1)).toBeLessThan(traitPriority(s.pace, undefined));
    const plan = planDay(s, { pace: 1, relationship_seriousness: 1, need_for_space: 1, conflict_directness: 1 }, false);
    expect(plan.gap).not.toContain("pace");
  });

  it("pairs story traits from different groups", () => {
    const plan = planDay(states(), {}, false);
    for (const pair of plan.story) {
      if (pair.length === 2) expect(TRAIT_BY_KEY[pair[0]].group).not.toBe(TRAIT_BY_KEY[pair[1]].group);
    }
  });

  it("lays out 10 slots in the agreed mix", () => {
    expect(SLOT_ORDER).toHaveLength(10);
    const count = (s: string) => SLOT_ORDER.filter((x) => x === s).length;
    expect([count("gap"), count("story"), count("quick"), count("followup"), count("wildcard")]).toEqual([4, 2, 2, 1, 1]);
  });
});

describe("checking AI questions", () => {
  const gapTap = {
    text: "Your friend cancels dinner an hour before. What actually goes through your head?",
    format: "tap",
    targets: ["conflict_directness"],
    options: [
      { label: "I tell them it stung", value: 85 },
      { label: "I let it go and mention it later", value: 35 },
    ],
    reply: "Honest answer.",
  };

  it("accepts a well-formed question", () => {
    const q = checkQuestion(gapTap, 1, "gap", []);
    expect(q).toMatchObject({ index: 1, slot: "gap", format: "tap", targets: ["conflict_directness"] });
    expect(q?.options?.[0].value).toBe(85);
  });

  it("rejects options without values for scored slots", () => {
    expect(checkQuestion({ ...gapTap, options: [{ label: "a" }, { label: "b" }] }, 1, "gap", [])).toBeNull();
  });

  it("rejects unknown traits, bad formats and overlong text", () => {
    expect(checkQuestion({ ...gapTap, targets: ["eye_color"] }, 1, "gap", [])).toBeNull();
    expect(checkQuestion({ ...gapTap, format: "essay" }, 1, "gap", [])).toBeNull();
    expect(checkQuestion({ ...gapTap, text: "x".repeat(300) }, 1, "gap", [])).toBeNull();
  });

  it("blocks protected topics without catching ordinary words", () => {
    expect(isBlocked("What's your race?")).toBe(true);
    expect(isBlocked("How much do you weigh these days?")).toBe(true);
    expect(isBlocked("What's your salary like?")).toBe(true);
    expect(isBlocked("Would you rather run a 5K race or bake?")).toBe(false);
    expect(isBlocked("Do you address problems right away?")).toBe(false);
  });

  it("spots repeats of recent questions", () => {
    const old = "You get one free billboard on the Downtown Connector. What does it say?";
    expect(similarity(old, old)).toBe(1);
    expect(isRepeat("You get a free billboard on the Downtown Connector: what would it say?", [old])).toBe(true);
    expect(isRepeat("What's the best taco in Atlanta?", [old])).toBe(false);
  });

  it("marks open story questions as good for voice", () => {
    const q = checkQuestion({ text: "Tell me about a time you surprised yourself.", format: "open", targets: ["curiosity"] }, 3, "story", []);
    expect(q?.suggest_voice).toBe(true);
  });
});

describe("assembling the set", () => {
  const plan = planDay(states(), {}, true);

  it("falls back to hand-written questions when the AI returns nothing", () => {
    const { questions, aiCount } = assembleSet(null, plan, [], 20000);
    expect(questions).toHaveLength(10);
    expect(aiCount).toBe(0);
    questions.forEach((q, i) => {
      expect(q.index).toBe(i);
      expect(q.slot).toBe(SLOT_ORDER[i]);
    });
    // Gap fallbacks are one-tap scenes (or a slider) on the planned trait.
    const targets = slotTargets(plan);
    expect(questions[1].targets[0]).toBe(targets[1][0]);
    expect(["tap", "slider"]).toContain(questions[1].format);
    if (questions[1].format === "tap") for (const o of questions[1].options ?? []) expect(typeof o.value).toBe("number");
  });

  const TOPICS = [
    "Sunrise hike or sleeping in?",
    "How tidy is your kitchen right now?",
    "unused",
    "Tell me about your grandmother's cooking.",
    "Would you skydive tomorrow?",
    "Karaoke: microphone hog or audience?",
    "Which festival never misses?",
    "Board games: ruthless competitor?",
    "Describe your proudest mistake.",
    "Billboard slogan for yourself?",
  ];

  it("keeps good AI questions and replaces bad ones", () => {
    const targets = slotTargets(plan);
    const generated = {
      questions: SLOT_ORDER.map((slot, i) =>
        i === 2
          ? { text: "What's your race?", format: "open", targets: targets[i] }
          : {
              text: TOPICS[i],
              format: "slider",
              targets: targets[i].length ? targets[i] : ["warmth"],
              slider_labels: ["low", "high"],
            }
      ),
    };
    const { questions, aiCount } = assembleSet(generated, plan, [], 20000);
    expect(aiCount).toBe(9);
    expect(questions[2].text).not.toContain("race");
  });

  it("never repeats a recent question", () => {
    const recent = [fallbackQuestion(9, "wildcard", [], 20000).text];
    const { questions } = assembleSet({ questions: [] }, plan, [], 20000);
    expect(questions[9].text).toBe(recent[0]);
    const again = assembleSet({ questions: Array(10).fill({ text: recent[0], format: "open", targets: [] }) }, plan, recent, 20000);
    expect(again.aiCount).toBe(0);
  });

  it("builds a prompt that names every slot and the rules", () => {
    const { system, user } = buildSetPrompt({ plan, portrait: "", openQuestions: [], interests: [], recentQuestions: ["Old q"], recentAnswers: [] });
    expect(system).toContain("every kind of relationship");
    expect(system).toContain("Never call the app a matchmaker");
    expect(user).toContain("- Old q");
    for (let i = 0; i < 10; i++) expect(user).toContain(`${i}. `);
  });
});

describe("turning answers into understanding", () => {
  const slider: Question = { index: 1, slot: "gap", text: "Pace?", format: "slider", targets: ["pace"], slider_labels: ["slow", "fast"] };
  const tap: Question = {
    index: 0,
    slot: "quick",
    text: "Rooftop or dive bar?",
    format: "tap",
    targets: ["drinking"],
    options: [
      { label: "Rooftop", value: 70, reply: "Fancy." },
      { label: "Dive bar", value: 60 },
    ],
    reply: "Nice.",
  };
  const open: Question = { index: 3, slot: "story", text: "Tell me a story", format: "open", targets: ["curiosity"] };
  const ans = (question: Question, extra: Partial<StoredAnswer>): StoredAnswer => ({
    id: `a${question.index}`,
    question,
    answer_text: null,
    answer_value: null,
    skipped: false,
    ...extra,
  });

  it("scores slider and tap answers directly", () => {
    expect(directEvidence(ans(slider, { answer_value: 5 }))).toEqual([
      { trait_key: "pace", value: 100, strength: 2, source: "daily", source_ref: "a1", quote: null },
    ]);
    expect(directEvidence(ans(tap, { answer_value: 0 }))[0]).toMatchObject({ trait_key: "drinking", value: 70, strength: 1, quote: "Rooftop" });
  });

  it("gives no direct evidence for open, skipped or out-of-range answers", () => {
    expect(directEvidence(ans(open, { answer_text: "a story" }))).toEqual([]);
    expect(directEvidence(ans(slider, { skipped: true }))).toEqual([]);
    expect(directEvidence(ans(slider, { answer_value: 9 }))).toEqual([]);
    expect(directEvidence(ans(tap, { answer_value: 5 }))).toEqual([]);
  });

  it("picks the most specific reply", () => {
    expect(replyFor(tap, 0, false)).toBe("Fancy.");
    expect(replyFor(tap, 1, false)).toBe("Nice.");
    expect(replyFor(tap, null, true)).toContain("skip");
  });

  it("keeps only valid AI evidence about today's open answers", () => {
    const answers = [ans(open, { answer_text: "I learned to sail last year" }), ans(slider, { answer_value: 3 })];
    const parsed = parseUnderstanding(
      {
        evidence: [
          { answer_id: "a3", trait_key: "curiosity", value: 85, strength: 2, quote: "learned to sail" },
          { answer_id: "a1", trait_key: "pace", value: 10, strength: 3 }, // slider: already scored directly
          { answer_id: "a3", trait_key: "eye_color", value: 50, strength: 2 }, // not a trait
          { answer_id: "a3", trait_key: "warmth", value: 150, strength: 2 }, // out of range
          { answer_id: "zzz", trait_key: "warmth", value: 50, strength: 2 }, // unknown answer
        ],
        interests: [{ label: "Sailing", category: "outdoors", importance: 3 }, { label: "", category: "x" }],
        portrait: "Curious and outdoorsy.",
        open_questions: ["How do they handle conflict?"],
        recognizable: true,
      },
      answers
    );
    expect(parsed?.evidence).toEqual([
      { trait_key: "curiosity", value: 85, strength: 2, source: "daily", source_ref: "a3", quote: "learned to sail" },
    ]);
    expect(parsed?.interests).toEqual([{ label: "Sailing", category: "outdoors", importance: 3 }]);
    expect(parsed?.recognizable).toBe(true);
  });

  it("rejects a reply without a portrait", () => {
    expect(parseUnderstanding({ evidence: [] }, [])).toBeNull();
  });

  it("describes progress in words, never numbers", () => {
    for (const p of [0, 0.3, 0.6, 0.9, 1]) expect(progressMessage(p)).not.toMatch(/\d/);
  });

  it("parses JSON even when wrapped in fences or a sentence", () => {
    expect(parseJsonText('```json\n{"a":1}\n```')).toEqual({ a: 1 });
    expect(parseJsonText('Here you go: {"a":2} hope it helps')).toEqual({ a: 2 });
    expect(parseJsonText("nope")).toBeNull();
  });
});

describe("daily-set function helpers", () => {
  const tap: Question = {
    index: 0,
    slot: "quick",
    text: "Rooftop or dive bar?",
    format: "tap",
    targets: ["drinking"],
    options: [
      { label: "Rooftop", value: 70 },
      { label: "Dive bar", value: 60 },
    ],
  };

  it("hides targets and option values from the app", () => {
    const pub = publicQuestion(tap);
    expect(pub).toEqual({ index: 0, text: "Rooftop or dive bar?", format: "tap", options: ["Rooftop", "Dive bar"], slider_labels: undefined, suggest_voice: undefined });
    expect(JSON.stringify(pub)).not.toContain("drinking");
    expect(JSON.stringify(pub)).not.toContain("70");
  });

  it("uses the person's local date when it's within a day of UTC", () => {
    const now = new Date("2026-12-01T02:00:00Z"); // 9 PM Nov 30 in Atlanta
    expect(resolveAskDate("2026-11-30", now)).toBe("2026-11-30");
    expect(resolveAskDate("2026-11-20", now)).toBe("2026-12-01");
    expect(resolveAskDate("garbage", now)).toBe("2026-12-01");
  });

  it("validates answers against their question", () => {
    expect(answerError(tap, { index: 0, text: null, value: 1, skipped: false })).toBeNull();
    expect(answerError(tap, { index: 0, text: null, value: 2, skipped: false })).not.toBeNull();
    expect(answerError(tap, { index: 0, text: null, value: null, skipped: true })).toBeNull();
    expect(answerError(undefined, { index: 4, text: "x", value: null, skipped: false })).toBe("question not found");
    const open: Question = { index: 1, slot: "story", text: "Story?", format: "open", targets: [] };
    expect(answerError(open, { index: 1, text: "  ", value: null, skipped: false })).toBe("answer is empty");
  });

  it("finds how long ago each trait was asked", () => {
    const sets = [
      { ask_date: "2026-11-29", questions: [tap] },
      { ask_date: "2026-11-25", questions: [{ ...tap, targets: ["drinking", "pace"] }] },
    ];
    expect(daysSinceAsked(sets, "2026-11-30")).toEqual({ drinking: 1, pace: 5 });
  });
});

describe("app client", () => {
  const set: DailySet = {
    id: "s1",
    ask_date: "2026-11-30",
    questions: [
      { index: 0, text: "Q0", format: "open" },
      { index: 1, text: "Q1", format: "slider", slider_labels: ["a", "b"] },
    ],
    answered: [0],
  };
  const httpError = (status: number, body: unknown = {}) => ({ context: { status, json: async () => body } });

  function fake(results: { data: unknown; error: unknown }[], refreshOk = true) {
    const queue = [...results];
    const raw = {
      functions: { invoke: vi.fn(async () => queue.shift() ?? { data: null, error: httpError(500) }) },
      auth: { refreshSession: vi.fn(async () => ({ data: { session: refreshOk ? {} : null }, error: null })) },
    };
    return { client: raw as unknown as SupabaseClient, raw };
  }

  it("fetches today's set with the local date", async () => {
    const { client, raw } = fake([{ data: { set, progress: "We're just getting started." }, error: null }]);
    const r = await fetchTodaysSet(client, new Date(2026, 10, 30, 21, 0));
    expect(r).toEqual({ status: "ok", set, progress: "We're just getting started." });
    expect(raw.functions.invoke).toHaveBeenCalledWith("daily-set", { body: { action: "today", date: "2026-11-30" } });
  });

  it("refreshes once on 401, then gives up", async () => {
    const ok = fake([{ data: null, error: httpError(401) }, { data: { set }, error: null }]);
    expect((await fetchTodaysSet(ok.client)).status).toBe("ok");
    expect(ok.raw.auth.refreshSession).toHaveBeenCalledTimes(1);
    const bad = fake([{ data: null, error: httpError(401) }], false);
    expect(await fetchTodaysSet(bad.client)).toEqual({ status: "unauthenticated" });
  });

  it("treats a missing function or network failure as unavailable", async () => {
    expect(await fetchTodaysSet(fake([{ data: null, error: httpError(404) }]).client)).toEqual({ status: "unavailable" });
    expect(await fetchTodaysSet(fake([{ data: null, error: new Error("network") }]).client)).toEqual({ status: "unavailable" });
  });

  it("reports server errors with their message", async () => {
    const r = await fetchTodaysSet(fake([{ data: null, error: httpError(500, { error: "boom" }) }]).client);
    expect(r).toEqual({ status: "error", message: "boom" });
  });

  it("sends answers and maps failures", async () => {
    const ok = fake([{ data: { reply: "Nice.", completed: true, progress: "Almost there." }, error: null }]);
    expect(await answerQuestion("s1", { index: 1, value: 4 }, ok.client)).toEqual({ ok: true, reply: "Nice.", completed: true, progress: "Almost there." });
    expect(ok.raw.functions.invoke).toHaveBeenCalledWith("daily-set", { body: { action: "answer", set_id: "s1", index: 1, value: 4 } });
    expect(await answerQuestion("s1", { index: 1, value: 4 }, fake([{ data: null, error: httpError(409) }]).client)).toMatchObject({ ok: false, reason: "already_answered" });
    expect(await answerQuestion("s1", { index: 1, value: 9 }, fake([{ data: null, error: httpError(400) }]).client)).toMatchObject({ ok: false, reason: "invalid" });
  });

  it("knows what's left and today's local date", () => {
    expect(remaining(set).map((q) => q.index)).toEqual([1]);
    expect(localDate(new Date(2026, 0, 5, 23, 59))).toBe("2026-01-05");
  });
});

import { FALLBACK_BANK } from "../supabase/functions/_shared/fallbackBank";
import { TRAITS as ALL_TRAITS } from "../supabase/functions/_shared/traits";
describe("fallback bank", () => {
  it("covers every trait with valid, unblocked one-tap scenes", () => {
    for (const t of ALL_TRAITS) {
      const bank = FALLBACK_BANK[t.key];
      expect(bank?.length, t.key).toBeGreaterThan(0);
      for (const b of bank) {
        expect(isBlocked(b.text)).toBe(false);
        expect(b.options.length).toBeGreaterThanOrEqual(2);
        expect(b.options.length).toBeLessThanOrEqual(4);
        for (const o of b.options) expect(o.value).toBeGreaterThanOrEqual(0);
        const q = checkQuestion({ text: b.text, format: "tap", targets: [t.key], options: b.options }, 0, "gap", []);
        expect(q, b.text).not.toBeNull();
      }
    }
  });
});
