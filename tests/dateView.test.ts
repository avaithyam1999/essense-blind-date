import { describe, expect, it } from "vitest";
import { viewFor, type ProposalRow } from "../supabase/functions/_shared/dateView";

const base: ProposalRow = {
  id: "p1",
  user_a: "A",
  user_b: "B",
  card_for_a: "about B",
  card_for_b: "about A",
  look_for_a: "B's look",
  look_for_b: "A's look",
  shared: ["cooking"],
  starts_at: "2027-01-10T00:00:00Z",
  status: "proposed",
  a_response: null,
  b_response: null,
  a_outfit: "A's outfit",
  b_outfit: "B's outfit",
  a_checked_in_at: null,
  b_checked_in_at: null,
  a_feedback: null,
  b_feedback: null,
  venue: { name: "Spot", area: "Midtown", address: "1 St" },
};

describe("what each person can see", () => {
  it("shows each person the card about the other, never names or places before both say yes", () => {
    const v = viewFor(base, "A", "Bea", new Date("2027-01-08T00:00:00Z"));
    expect(v.card).toBe("about B");
    expect(v.their_name).toBeNull();
    expect(v.venue).toBeNull();
    expect(v.look).toBeNull();
    expect(v.their_outfit).toBeNull();
    expect(viewFor(base, "B", "Al", new Date("2027-01-08T00:00:00Z")).card).toBe("about A");
  });

  it("adds the place and look once confirmed, outfits from 2 hours out", () => {
    const row = { ...base, status: "accepted", a_response: "accept", b_response: "accept" };
    const days = viewFor(row, "A", "Bea", new Date("2027-01-08T00:00:00Z"));
    expect(days.venue?.name).toBe("Spot");
    expect(days.look).toBe("B's look");
    expect(days.their_outfit).toBeNull();
    expect(days.their_name).toBeNull();
    const close = viewFor(row, "A", "Bea", new Date("2027-01-09T22:30:00Z"));
    expect(close.their_outfit).toBe("B's outfit");
    expect(close.their_name).toBeNull();
  });

  it("reveals the first name only in the last 15 minutes", () => {
    const row = { ...base, status: "accepted", a_response: "accept", b_response: "accept" };
    expect(viewFor(row, "A", "Bea", new Date("2027-01-09T23:44:00Z")).their_name).toBeNull();
    expect(viewFor(row, "A", "Bea", new Date("2027-01-09T23:46:00Z")).their_name).toBe("Bea");
  });

  it("opens the 24-hour chat after both want a second date, then closes it", () => {
    const row = { ...base, status: "completed", a_response: "accept", b_response: "accept", chat_closes_at: "2027-01-11T04:00:00Z" };
    const open = viewFor(row, "A", "Bea", new Date("2027-01-10T10:00:00Z"));
    expect(open.phase).toBe("chat");
    expect(open.their_name).toBe("Bea");
    expect(viewFor(row, "A", "Bea", new Date("2027-01-11T05:00:00Z")).phase).toBe("closed");
  });
});
