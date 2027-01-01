// date edge function: everything a person can do with their date.
//
//   POST { action: "respond", id, accept: boolean, reason?, suggest? }
//   POST { action: "outfit", id, text }            (from 2 hours before)
//   POST { action: "checkin", id }                 (from 30 minutes before)
//   POST { action: "cancel", id, reason }          (after both accepted)
//   POST { action: "feedback", id, went: "great"|"fine"|"not_for_me"|"no_show", again: boolean, note? }
//   POST { action: "report", id, reason, details? } (always blocks the other person)
//
// Declines need a reason, which feeds what we learn about the person.
//
// Deploy:  supabase functions deploy date

import { corsHeaders, json } from "../_shared/http.ts";
import { callerId, serviceClient } from "../_shared/auth.ts";

const str = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  const me = await callerId(req);
  if (!me) return json({ error: "not authenticated" }, 401);
  const db = serviceClient();

  let body: Record<string, unknown> = {};
  try {
    body = await req.json();
  } catch {
    return json({ error: "bad request" }, 400);
  }
  const id = str(body.id, 64);
  const { data: row } = await db.from("date_proposals").select("*").eq("id", id).maybeSingle();
  if (!row || (row.user_a !== me && row.user_b !== me)) return json({ error: "not found" }, 404);
  const seat = row.user_a === me ? "a" : "b";
  const other = seat === "a" ? row.user_b : row.user_a;
  const otherSeat = seat === "a" ? "b" : "a";
  const now = new Date();
  const startsAt = new Date(row.starts_at);
  const update = (patch: Record<string, unknown>) =>
    db.from("date_proposals").update({ ...patch, updated_at: now.toISOString() }).eq("id", id);

  switch (body.action) {
    case "respond": {
      if (row.status !== "proposed") return json({ error: "already decided" }, 409);
      const accept = body.accept === true;
      const reason = str(body.reason, 500);
      if (!accept && !reason) return json({ error: "a reason is needed to decline" }, 400);
      const patch: Record<string, unknown> = {
        [`${seat}_response`]: accept ? "accept" : "decline",
        [`${seat}_reason`]: accept ? null : `${reason}${body.suggest ? ` (suggested: ${str(body.suggest, 60)})` : ""}`,
      };
      if (!accept) patch.status = "declined";
      else if (row[`${otherSeat}_response`] === "accept") {
        patch.status = "accepted";
        patch.venue_id = row.venue_id ?? (await pickVenue(db, row.shared ?? [], row.slot));
      }
      await update(patch);
      // Declines teach us something: keep the reason as an answer for the
      // next end-of-day read.
      if (!accept) {
        await db
          .from("answers")
          .insert({ user_id: me, question: "Why did you pass on a proposed date?", answer_format: "open", answer_text: reason })
          .then(
            () => {},
            () => {}
          );
      }
      return json({ ok: true, status: patch.status ?? row.status });
    }
    case "outfit": {
      if (row.status !== "accepted") return json({ error: "not confirmed" }, 409);
      if (startsAt.getTime() - now.getTime() > 2 * 3600 * 1000) return json({ error: "too early" }, 409);
      const text = str(body.text, 160);
      if (!text) return json({ error: "empty" }, 400);
      await update({ [`${seat}_outfit`]: text });
      return json({ ok: true });
    }
    case "checkin": {
      if (row.status !== "accepted") return json({ error: "not confirmed" }, 409);
      if (startsAt.getTime() - now.getTime() > 30 * 60 * 1000) return json({ error: "too early" }, 409);
      await update({ [`${seat}_checked_in_at`]: now.toISOString() });
      return json({ ok: true });
    }
    case "cancel": {
      if (row.status !== "accepted" && row.status !== "proposed") return json({ error: "nothing to cancel" }, 409);
      const reason = str(body.reason, 500);
      if (!reason) return json({ error: "a reason is needed" }, 400);
      await update({ status: "cancelled", [`${seat}_reason`]: `cancelled: ${reason}` });
      return json({ ok: true });
    }
    case "feedback": {
      const went = str(body.went, 20);
      if (!["great", "fine", "not_for_me", "no_show"].includes(went)) return json({ error: "bad feedback" }, 400);
      const feedback = { went, again: body.again === true, note: str(body.note, 1000), at: now.toISOString() };
      const patch: Record<string, unknown> = { [`${seat}_feedback`]: feedback };
      const otherFeedback = row[`${otherSeat}_feedback`] as { again?: boolean } | null;
      if (otherFeedback) patch.status = "completed";
      if (row[`${seat}_feedback`]) return json({ error: "already sent" }, 409);
      if (row.status !== "accepted" && row.status !== "completed") return json({ error: "no date to review" }, 409);
      if (now < startsAt) return json({ error: "too early" }, 409);
      await update(patch);
      // No-shows: the first is forgiven, the second closes the account
      // (community guidelines). Only counted when the other person never
      // checked in either, so one person's word alone can't ban someone.
      if (went === "no_show" && !row[`${otherSeat}_checked_in_at`]) {
        const { data: p } = await db.from("profiles").select("no_shows").eq("id", other).maybeSingle();
        const strikes = Number((p as { no_shows?: number } | null)?.no_shows ?? 0) + 1;
        await db.from("profiles").update({ no_shows: strikes, banned: strikes >= 2 }).eq("id", other);
      }
      // Next: when both say "again", open the 24-hour contact-swap chat.
      return json({ ok: true, both_again: Boolean(feedback.again && otherFeedback?.again) });
    }
    case "report": {
      const reason = str(body.reason, 80);
      if (!reason) return json({ error: "a reason is needed" }, 400);
      await Promise.all([
        db.from("reports").insert({ reporter: me, reported: other, proposal_id: id, reason, details: str(body.details, 2000) || null }),
        db.from("blocks").upsert({ blocker: me, blocked: other }),
        row.status === "proposed" || row.status === "accepted"
          ? update({ status: "cancelled", [`${seat}_reason`]: `reported: ${reason}` })
          : Promise.resolve(),
      ]);
      return json({ ok: true });
    }
    default:
      return json({ error: "unknown action" }, 400);
  }
});

// A public place that suits what the two have in common and the time slot.
async function pickVenue(db: ReturnType<typeof serviceClient>, shared: string[], slot: string): Promise<string | null> {
  const { data } = await db.from("venues").select("id, tags, suits").eq("active", true);
  const venues = (data ?? []) as { id: string; tags: string[]; suits: string[] }[];
  if (!venues.length) return null;
  const score = (v: { tags: string[]; suits: string[] }) =>
    v.tags.filter((t) => shared.includes(t)).length * 2 + (v.suits.length === 0 || v.suits.includes(slot) ? 1 : -5) + Math.random();
  return venues.sort((x, y) => score(y) - score(x))[0].id;
}
