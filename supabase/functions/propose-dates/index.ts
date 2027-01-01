// propose-dates edge function: the daily matching run. Call it once a day
// (Supabase -> Integrations -> Cron, or any scheduler) with the service role
// key. It:
//   1. finds everyone eligible (finished onboarding, 5+ days of questions,
//      enough confidence, not paused or banned, no date in progress),
//   2. pairs them (supabase/functions/_shared/matching.ts),
//   3. picks a time both are free, at least a day out and within a week,
//   4. has the AI write each person a friend-style card about the other
//      (no names, nothing that identifies them), with a hand-written
//      fallback, and
//   5. stores the proposals. Both people see them on their Today screen.
//
//   POST { dry_run?: boolean } -> { eligible, proposed, pairs? }
//
// Deploy:  supabase functions deploy propose-dates --no-verify-jwt
// Only callers presenting the service role key are allowed (checked below).

import { corsHeaders, json } from "../_shared/http.ts";
import { SERVICE_ROLE_KEY, serviceClient } from "../_shared/auth.ts";
import { callJson } from "../_shared/anthropic.ts";
import { buildTraitStates, checkEligibility, relationshipTypeOf, type Evidence } from "../_shared/userModel.ts";
import { fallbackCard, lookLine, nextStart, pickPairs, type Candidate } from "../_shared/matching.ts";
import { PUSH, sendPushes } from "../_shared/push.ts";

const ANTHROPIC_API_KEY = Deno.env.get("ANTHROPIC_API_KEY") ?? "";

type Row = Record<string, unknown>;

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.headers.get("Authorization") !== `Bearer ${SERVICE_ROLE_KEY}`) return json({ error: "forbidden" }, 403);
  const body = (await req.json().catch(() => ({}))) as { dry_run?: boolean };
  const db = serviceClient();
  const now = new Date();

  // Proposals nobody finished answering expire 12 hours before the date.
  if (!body.dry_run) {
    await db
      .from("date_proposals")
      .update({ status: "expired", updated_at: now.toISOString() })
      .eq("status", "proposed")
      .lt("starts_at", new Date(now.getTime() + 12 * 3600 * 1000).toISOString());
  }

  const { data: profiles } = await db
    .from("profiles")
    .select("id, name, age, gender, seeking, age_min_pref, age_max_pref, questionnaire, physical_description, paused, banned, push_token")
    .eq("onboarding_complete", true)
    .eq("paused", false)
    .eq("banned", false);
  const people = (profiles ?? []) as Row[];
  if (!people.length) return json({ eligible: 0, proposed: 0 });
  const ids = people.map((p) => p.id as string);

  const [sets, evidence, interests, portraits, open, blocks, past] = await Promise.all([
    db.from("daily_sets").select("user_id").in("user_id", ids).not("completed_at", "is", null),
    db.from("trait_evidence").select("user_id, trait_key, value, strength, source, source_ref").in("user_id", ids),
    db.from("user_interests").select("user_id, label").in("user_id", ids),
    db.from("user_portrait").select("user_id, summary, recognizable").in("user_id", ids),
    db.from("date_proposals").select("user_a, user_b").in("status", ["proposed", "accepted"]),
    db.from("blocks").select("blocker, blocked"),
    db.from("date_proposals").select("user_a, user_b"),
  ]);

  const count = (list: Row[] | null, key: string) => {
    const m = new Map<string, number>();
    for (const r of list ?? []) m.set(r[key] as string, (m.get(r[key] as string) ?? 0) + 1);
    return m;
  };
  const daysBy = count(sets.data as Row[], "user_id");
  const busy = new Set<string>();
  for (const r of (open.data ?? []) as Row[]) {
    busy.add(r.user_a as string);
    busy.add(r.user_b as string);
  }
  const evBy = new Map<string, Evidence[]>();
  for (const e of (evidence.data ?? []) as Row[]) {
    const list = evBy.get(e.user_id as string) ?? [];
    list.push({ ...(e as unknown as Evidence), value: Number(e.value) });
    evBy.set(e.user_id as string, list);
  }
  const intBy = new Map<string, string[]>();
  for (const i of (interests.data ?? []) as Row[]) {
    const list = intBy.get(i.user_id as string) ?? [];
    list.push(i.label as string);
    intBy.set(i.user_id as string, list);
  }
  const portraitBy = new Map<string, { summary: string; recognizable: boolean }>();
  for (const p of (portraits.data ?? []) as Row[]) portraitBy.set(p.user_id as string, { summary: String(p.summary ?? ""), recognizable: Boolean(p.recognizable) });
  const pairKey = (x: string, y: string) => [x, y].sort().join(":");
  const blockSet = new Set(((blocks.data ?? []) as Row[]).map((b) => pairKey(b.blocker as string, b.blocked as string)));
  const pastSet = new Set(((past.data ?? []) as Row[]).map((p) => pairKey(p.user_a as string, p.user_b as string)));

  const candidates: Candidate[] = [];
  const byId = new Map<string, Row>();
  for (const p of people) {
    const id = p.id as string;
    if (busy.has(id)) continue;
    const states = buildTraitStates(evBy.get(id) ?? []);
    const portrait = portraitBy.get(id);
    const elig = checkEligibility({
      questionDays: daysBy.get(id) ?? 0,
      states,
      interestCount: (intBy.get(id) ?? []).length,
      portraitRecognizable: Boolean(portrait?.recognizable),
    });
    if (!elig.eligible) continue;
    const q = (p.questionnaire ?? {}) as { availability?: string[] };
    byId.set(id, p);
    candidates.push({
      id,
      age: Number(p.age),
      gender: String(p.gender),
      seeking: (p.seeking as string[]) ?? [],
      age_min_pref: (p.age_min_pref as number | null) ?? null,
      age_max_pref: (p.age_max_pref as number | null) ?? null,
      relationship: relationshipTypeOf(p.questionnaire as never),
      availability: Array.isArray(q.availability) && q.availability.length ? q.availability : ["weekday_evenings", "weekend_nights"],
      interests: intBy.get(id) ?? [],
      states,
    });
  }

  const pairs = pickPairs(candidates, (x, y) => blockSet.has(pairKey(x, y)), (x, y) => pastSet.has(pairKey(x, y)));
  if (body.dry_run) return json({ eligible: candidates.length, proposed: 0, pairs: pairs.map((p) => ({ score: p.score, slots: p.slots })) });

  let proposed = 0;
  for (const pair of pairs) {
    const when = nextStart(pair.slots, now);
    if (!when) continue;
    const a = byId.get(pair.a.id)!;
    const b = byId.get(pair.b.id)!;
    const cards = await writeCards(
      { portrait: portraitBy.get(pair.a.id)?.summary ?? "", age: pair.a.age, relationship: pair.a.relationship },
      { portrait: portraitBy.get(pair.b.id)?.summary ?? "", age: pair.b.age, relationship: pair.b.relationship },
      pair.shared
    );
    const { error } = await db.from("date_proposals").insert({
      user_a: pair.a.id,
      user_b: pair.b.id,
      score: pair.score,
      card_for_a: cards.forA,
      card_for_b: cards.forB,
      look_for_a: lookLine((b.physical_description ?? {}) as never),
      look_for_b: lookLine((a.physical_description ?? {}) as never),
      shared: pair.shared,
      starts_at: when.start.toISOString(),
      slot: when.slot,
    });
    if (!error) {
      proposed++;
      await sendPushes([
        { to: a.push_token as string | null, ...PUSH.newDate, data: { screen: "home" } },
        { to: b.push_token as string | null, ...PUSH.newDate, data: { screen: "home" } },
      ]);
    }
  }
  return json({ eligible: candidates.length, proposed });
});

interface Side {
  portrait: string;
  age: number;
  relationship: string | null;
}

// Each person gets a card about the OTHER person, written like a friend
// setting them up. Never names, workplaces, exact places or anything that
// could identify someone before the reveal.
async function writeCards(a: Side, b: Side, shared: string[]): Promise<{ forA: string; forB: string }> {
  const fallback = { forA: fallbackCard(shared, b), forB: fallbackCard(shared, a) };
  if (!ANTHROPIC_API_KEY || !a.portrait || !b.portrait) return fallback;
  const system = `You write blind-date cards for Essense, a blind-date app in Atlanta for every kind of relationship. Each card describes one person to the other, the way a warm, perceptive friend would when setting them up over text.

How it should read:
- 2 to 4 sentences, at most 420 characters. Plain, warm, a little playful. Sounds like a friend, not a brochure.
- Open with one concrete, specific detail about them (a habit, a strong opinion, a small ritual), not an adjective.
- Say "they", never "he" or "she". Talk to the reader as "you".
- Name one or two things the two of them would actually click on, and why, in everyday words.
- No clichés: not "loves to laugh", "adventurous", "foodie", "partner in crime", "good vibes", "down to earth", "the whole package", "work hard play hard".
- No dashes, no emoji, no exclamation marks, no quotes around the card.
- Never mention the app, questions, answers, data, scores or AI. Never promise chemistry or say they're perfect for each other.
- You may mention their age once. Never include names, workplaces, schools, exact neighborhoods, race, ethnicity, religion, politics, health, income or body details.

Good: "They have a standing Sunday date with the farmers market and a real opinion about the best tomatoes in the city. Quietly funny, asks a lot of follow-up questions, and would happily spend an evening arguing about live albums with you."
Bad: "An adventurous foodie who loves to laugh and is looking for their partner in crime! You two are a perfect match."

Respond with ONLY JSON: {"for_a": "...", "for_b": "..."} where for_a describes person B to person A, and for_b describes person A to person B.`;
  const user = `Person A (${a.age}, looking for ${a.relationship ?? "whatever feels right"}):\n${a.portrait}\n\nPerson B (${b.age}, looking for ${b.relationship ?? "whatever feels right"}):\n${b.portrait}\n\nShared interests: ${shared.join(", ") || "(none listed)"}`;
  const out = (await callJson(ANTHROPIC_API_KEY, system, user, 1200)) as { for_a?: unknown; for_b?: unknown } | null;
  const ok = (v: unknown) => typeof v === "string" && v.trim().length > 40 && v.length <= 600;
  if (!out || !ok(out.for_a) || !ok(out.for_b)) return fallback;
  return { forA: String(out.for_a).trim(), forB: String(out.for_b).trim() };
}
