import { describe, expect, it } from "vitest";
import { ageOn, parseBirthdate } from "../lib/age";

const today = new Date(2026, 11, 1); // Dec 1, 2026 local

describe("age from date of birth", () => {
  it("counts whole years and ticks over on the birthday", () => {
    expect(ageOn("2000-12-01", today)).toBe(26);
    expect(ageOn("2000-12-02", today)).toBe(25);
    expect(ageOn("2000-11-30", today)).toBe(26);
  });

  it("handles a Feb 29 birthday", () => {
    expect(ageOn("2004-02-29", new Date(2025, 1, 28))).toBe(20);
    expect(ageOn("2004-02-29", new Date(2025, 2, 1))).toBe(21);
  });

  it("parses the three boxes", () => {
    expect(parseBirthdate("3", "7", "1998", today)).toEqual({ birthdate: "1998-03-07", age: 28 });
  });

  it("rejects dates that don't exist or are incomplete", () => {
    expect(parseBirthdate("2", "30", "1998", today)).toHaveProperty("error");
    expect(parseBirthdate("13", "1", "1998", today)).toHaveProperty("error");
    expect(parseBirthdate("1", "1", "98", today)).toHaveProperty("error");
    expect(parseBirthdate("", "1", "1998", today)).toHaveProperty("error");
    expect(parseBirthdate("1", "1", "2030", today)).toHaveProperty("error");
  });
});
