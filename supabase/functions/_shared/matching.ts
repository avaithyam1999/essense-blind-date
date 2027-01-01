// Pairing people for blind dates. Pure functions only, so they're tested
// directly (tests/matching.test.ts) and shared by the propose-dates and home
// edge functions.

import { TRAITS } from "./traits.ts";
import { relationshipTypesCompatible, type RelationshipType, type TraitState } from "./userModel.ts";

export interface Candidate {
  id: string;
  age: number;
  gender: string;
  seeking: string[];
  age_min_pref: number | null;
  age_max_pref: number | null;
  relationship: RelationshipType | null;
  availability: string[];
  interests: string[];
  states: Record<string, TraitState>;
}

export const MIN_SCORE = 62;

// Both people must be open to each other's gender and age.
export function mutuallyOpen(a: Candidate, b: Candidate): boolean {
  const ageOk = (me: Candidate, them: Candidate) =>
    (me.age_min_pref == null || them.age >= me.age_min_pref) && (me.age_max_pref == null || them.age <= me.age_max_pref);
  return (
    a.seeking.includes(b.gender) &&
    b.seeking.includes(a.gender) &&
    ageOk(a, b) &&
    ageOk(b, a) &&
    (!a.relationship || !b.relationship || relationshipTypesCompatible(a.relationship, b.relationship))
  );
}

// How well two trait scores sit together, 0-1, by the trait's compare rule.
export function traitFit(compare: "similar" | "tolerant" | "complement", x: number, y: number): number {
  const gap = Math.abs(x - y) / 100;
  if (compare === "similar") return 1 - gap;
  if (compare === "tolerant") return gap <= 0.25 ? 1 : Math.max(0, 1 - (gap - 0.25) * 1.6);
  // complement: a moderate difference is best, identical or opposite less so
  return 1 - Math.abs(gap - 0.3) * 1.2;
}

// 0-100. Traits count by weight and by how sure we are about both people.
export function pairScore(a: Candidate, b: Candidate): number {
  let total = 0;
  let weights = 0;
  for (const t of TRAITS) {
    const sa = a.states[t.key];
    const sb = b.states[t.key];
    if (!sa || !sb) continue;
    const certainty = Math.min(sa.confidence, sb.confidence);
    if (certainty < 0.2) continue;
    const w = t.weight * certainty;
    total += traitFit(t.compare, sa.score, sb.score) * w;
    weights += w;
  }
  const traitPart = weights ? total / weights : 0.5;
  const shared = sharedInterests(a, b).length;
  const interestPart = Math.min(1, shared / 3);
  return Math.round((traitPart * 0.8 + interestPart * 0.2) * 100);
}

export function sharedInterests(a: Candidate, b: Candidate): string[] {
  const mine = new Set(a.interests.map((i) => i.toLowerCase()));
  return [...new Set(b.interests.filter((i) => mine.has(i.toLowerCase())))];
}

export function sharedSlots(a: Candidate, b: Candidate): string[] {
  return a.availability.filter((s) => b.availability.includes(s));
}

// Greedy: best pairs first, each person in at most one pair.
export function pickPairs(
  people: Candidate[],
  blocked: (x: string, y: string) => boolean,
  pairedBefore: (x: string, y: string) => boolean
): { a: Candidate; b: Candidate; score: number; slots: string[]; shared: string[] }[] {
  const options: { a: Candidate; b: Candidate; score: number; slots: string[]; shared: string[] }[] = [];
  for (let i = 0; i < people.length; i++) {
    for (let j = i + 1; j < people.length; j++) {
      const a = people[i];
      const b = people[j];
      if (!mutuallyOpen(a, b) || blocked(a.id, b.id) || pairedBefore(a.id, b.id)) continue;
      const slots = sharedSlots(a, b);
      if (!slots.length) continue;
      const score = pairScore(a, b);
      if (score < MIN_SCORE) continue;
      options.push({ a, b, score, slots, shared: sharedInterests(a, b) });
    }
  }
  options.sort((x, y) => y.score - x.score);
  const used = new Set<string>();
  return options.filter((o) => {
    if (used.has(o.a.id) || used.has(o.b.id)) return false;
    used.add(o.a.id);
    used.add(o.b.id);
    return true;
  });
}

// --- When -----------------------------------------------------------------

// Local Atlanta times for each availability slot: [weekdays (0 = Sun), hour, minute].
export const SLOT_TIMES: Record<string, { days: number[]; hour: number; minute: number }> = {
  weekday_evenings: { days: [1, 2, 3, 4], hour: 19, minute: 0 },
  weekday_lunch: { days: [1, 2, 3, 4, 5], hour: 12, minute: 30 },
  weekend_days: { days: [6, 0], hour: 13, minute: 0 },
  weekend_nights: { days: [5, 6], hour: 19, minute: 30 },
};

// Atlanta's UTC offset in hours on a given UTC instant (EST -5, EDT -4).
export function atlantaOffset(utc: Date): number {
  const y = utc.getUTCFullYear();
  // DST: second Sunday in March 7:00 UTC to first Sunday in November 6:00 UTC.
  const march = new Date(Date.UTC(y, 2, 1));
  const dstStart = Date.UTC(y, 2, 1 + ((7 - march.getUTCDay()) % 7) + 7, 7);
  const nov = new Date(Date.UTC(y, 10, 1));
  const dstEnd = Date.UTC(y, 10, 1 + ((7 - nov.getUTCDay()) % 7), 6);
  const t = utc.getTime();
  return t >= dstStart && t < dstEnd ? -4 : -5;
}

// The earliest shared slot at least a day away and within a week.
export function nextStart(slots: string[], now: Date): { start: Date; slot: string } | null {
  let best: { start: Date; slot: string } | null = null;
  const earliest = now.getTime() + 24 * 3600 * 1000;
  for (let d = 1; d <= 7; d++) {
    for (const slot of slots) {
      const spec = SLOT_TIMES[slot];
      if (!spec) continue;
      const probe = new Date(now.getTime() + d * 24 * 3600 * 1000);
      const off = atlantaOffset(probe);
      // The Atlanta calendar day of `probe`.
      const local = new Date(probe.getTime() + off * 3600 * 1000);
      if (!spec.days.includes(local.getUTCDay())) continue;
      const start = new Date(
        Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate(), spec.hour - off, spec.minute)
      );
      if (start.getTime() < earliest) continue;
      if (!best || start < best.start) best = { start, slot };
    }
  }
  return best;
}

// --- What each person sees ----------------------------------------------------

export const REVEAL_MINUTES = 15;
export const OUTFIT_HOURS = 2;

export type DatePhase = "proposed" | "waiting" | "confirmed" | "outfits" | "reveal" | "after" | "closed";

export function phaseOf(status: string, startsAt: Date, now: Date, myResponse: string | null): DatePhase {
  if (status === "declined" || status === "expired" || status === "cancelled") return "closed";
  if (status === "completed") return "closed";
  if (status === "proposed") return myResponse === "accept" ? "waiting" : "proposed";
  const mins = (startsAt.getTime() - now.getTime()) / 60000;
  if (mins <= -180) return "after";
  if (mins <= REVEAL_MINUTES) return "reveal";
  if (mins <= OUTFIT_HOURS * 60) return "outfits";
  return "confirmed";
}

// Hand-written card when the AI isn't available: warm, specific, no name.
export function fallbackCard(shared: string[], other: { age: number; relationship: string | null }): string {
  const likes = shared.length ? `You both make time for ${listWords(shared.slice(0, 3))}` : "You line up on more than you'd guess";
  const intent =
    other.relationship === "serious"
      ? "They're looking for something real"
      : other.relationship === "casual"
        ? "They're here to have fun and see who clicks"
        : "They're open to seeing where things go";
  return `${likes}. ${intent}, and from everything they've told us, you wouldn't run out of things to talk about. ${other.age}, easy company, and worth an evening.`;
}

export function listWords(items: string[]): string {
  if (items.length <= 1) return items.join("");
  return `${items.slice(0, -1).join(", ")} and ${items[items.length - 1]}`;
}

// A tasteful line about someone's look for their date. Nothing negative,
// nothing about body beyond overall stature.
export function lookLine(p: { hair_color?: string | null; height_band?: string | null; style_and_vibe?: string | null }): string | null {
  const bits: string[] = [];
  if (p.hair_color && p.hair_color !== "other") bits.push(p.hair_color === "shaved" ? "a shaved head" : `${p.hair_color} hair`);
  if (p.height_band) {
    const tall = p.height_band === "over 6'2" || p.height_band === "5'11 to 6'2";
    const short = p.height_band === "under 5'3";
    if (tall) bits.push("on the taller side");
    else if (short) bits.push("on the shorter side");
  }
  if (p.style_and_vibe) bits.push(`a ${p.style_and_vibe.toLowerCase().split(",")[0].trim()} style`);
  return bits.length ? `Look for ${listWords(bits)}.` : null;
}
