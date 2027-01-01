import { describe, expect, it } from "vitest";
import {
  atlantaOffset,
  fallbackCard,
  lookLine,
  mutuallyOpen,
  nextStart,
  pairScore,
  phaseOf,
  pickPairs,
  type Candidate,
} from "../supabase/functions/_shared/matching";
import { TRAITS } from "../supabase/functions/_shared/traits";

function person(id: string, over: Partial<Candidate> = {}): Candidate {
  const states: Candidate["states"] = {};
  for (const t of TRAITS) states[t.key] = { trait_key: t.key, score: 50, confidence: 0.8, weight_sum: 1, value_sum: 50, value_sq_sum: 2500 };
  return {
    id,
    age: 28,
    gender: "woman",
    seeking: ["man"],
    age_min_pref: 24,
    age_max_pref: 34,
    relationship: "in between",
    availability: ["weekend_nights"],
    interests: ["cooking", "live music"],
    states,
    ...over,
  };
}

describe("who can be paired", () => {
  it("needs mutual interest in gender and age", () => {
    const a = person("a");
    const b = person("b", { gender: "man", seeking: ["woman"] });
    expect(mutuallyOpen(a, b)).toBe(true);
    expect(mutuallyOpen(a, { ...b, age: 40 })).toBe(false);
    expect(mutuallyOpen(a, { ...b, seeking: ["man"] })).toBe(false);
  });
  it("keeps casual and serious apart", () => {
    const a = person("a", { relationship: "casual" });
    const b = person("b", { gender: "man", seeking: ["woman"], relationship: "serious" });
    expect(mutuallyOpen(a, b)).toBe(false);
  });
});

describe("pairing", () => {
  it("scores close people high and pairs each person once", () => {
    const a = person("a");
    const b = person("b", { gender: "man", seeking: ["woman"] });
    const c = person("c", { gender: "man", seeking: ["woman"] });
    expect(pairScore(a, b)).toBeGreaterThan(80);
    const pairs = pickPairs([a, b, c], () => false, () => false);
    expect(pairs).toHaveLength(1);
    expect(pairs[0].shared).toEqual(["cooking", "live music"]);
  });
  it("respects blocks and past pairings", () => {
    const a = person("a");
    const b = person("b", { gender: "man", seeking: ["woman"] });
    expect(pickPairs([a, b], () => true, () => false)).toHaveLength(0);
    expect(pickPairs([a, b], () => false, () => true)).toHaveLength(0);
  });
  it("needs a shared free slot", () => {
    const a = person("a");
    const b = person("b", { gender: "man", seeking: ["woman"], availability: ["weekday_lunch"] });
    expect(pickPairs([a, b], () => false, () => false)).toHaveLength(0);
  });
});

describe("timing", () => {
  it("knows Atlanta's clock changes", () => {
    expect(atlantaOffset(new Date("2027-01-15T12:00:00Z"))).toBe(-5);
    expect(atlantaOffset(new Date("2027-07-15T12:00:00Z"))).toBe(-4);
  });
  it("picks a shared slot at least a day away, at local time", () => {
    // Friday Jan 1 2027, 10:00 UTC = 5am Atlanta.
    const r = nextStart(["weekend_nights"], new Date("2027-01-01T10:00:00Z"));
    expect(r?.slot).toBe("weekend_nights");
    // Saturday Jan 2, 7:30pm EST = 00:30 UTC Jan 3.
    expect(r?.start.toISOString()).toBe("2027-01-03T00:30:00.000Z");
  });
  it("walks through the date's phases", () => {
    const start = new Date("2027-01-10T00:00:00Z");
    expect(phaseOf("proposed", start, new Date("2027-01-08T00:00:00Z"), null)).toBe("proposed");
    expect(phaseOf("proposed", start, new Date("2027-01-08T00:00:00Z"), "accept")).toBe("waiting");
    expect(phaseOf("accepted", start, new Date("2027-01-08T00:00:00Z"), "accept")).toBe("confirmed");
    expect(phaseOf("accepted", start, new Date("2027-01-09T23:00:00Z"), "accept")).toBe("outfits");
    expect(phaseOf("accepted", start, new Date("2027-01-09T23:50:00Z"), "accept")).toBe("reveal");
    expect(phaseOf("accepted", start, new Date("2027-01-10T04:00:00Z"), "accept")).toBe("after");
  });
});

describe("cards", () => {
  it("writes a warm card with no name", () => {
    const c = fallbackCard(["cooking", "live music"], { age: 29, relationship: "serious" });
    expect(c).toContain("cooking and live music");
    expect(c).toContain("29");
  });
  it("describes a look kindly", () => {
    expect(lookLine({ hair_color: "dark brown", height_band: "over 6'2", style_and_vibe: "Classic, Minimal" })).toBe(
      "Look for dark brown hair, on the taller side and a classic style."
    );
    expect(lookLine({})).toBeNull();
  });
});

import { validToken } from "../supabase/functions/_shared/push";
describe("push tokens", () => {
  it("only sends to real Expo tokens", () => {
    expect(validToken("ExponentPushToken[abc123]")).toBe(true);
    expect(validToken("ExpoPushToken[abc123]")).toBe(true);
    expect(validToken("")).toBe(false);
    expect(validToken(null)).toBe(false);
    expect(validToken("https://evil.example")).toBe(false);
  });
});
