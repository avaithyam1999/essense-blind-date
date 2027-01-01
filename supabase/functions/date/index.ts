// date edge function: everything a person can do with their date.
//
//   POST { action: "respond", id, accept: boolean, reason?, suggest? }
//   POST { action: "outfit", id, text }            (from 2 hours before)
//   POST { action: "checkin", id }                 (from 30 minutes before)
//   POST { action: "cancel", id, reason }          (after both accepted)
//   POST { action: "feedback", id, went: "great"|"fine"|"not_for_me"|"no_show", again: boolean, note? }
//   POST { action: "report", id, reason, details? } (always blocks the other person)
//   POST { action: "chat_list" | "chat_send", id, text? }  (24 hours after both
//        say they'd see each other again; for swapping numbers)
//
// Declines need a reason, which feeds what we learn about the person.
//
// Deploy:  supabase functions deploy date

import { corsHeaders, json } from "../_shared/http.ts";
import { callerId, serviceClient } from "../_shared/auth.ts";
import { PUSH, sendPushes } from "../_shared/push.ts";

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
      if (patch.status === "accepted") await notifyBoth(db, [me, other], PUSH.confirmed);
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
      const bothAgain = Boolean(feedback.again && otherFeedback?.again);
      if (bothAgain) patch.chat_closes_at = new Date(now.getTime() + 24 * 3600 * 1000).toISOString();
      if (row[`${seat}_feedback`]) return json({ error: "already sent" }, 409);
      if (row.status !== "accepted" && row.status !== "completed") return json({ error: "no date to review" }, 409);
      if (now < startsAt) return json({ error: "too early" }, 409);
      await update(patch);
      if (bothAgain) await notifyBoth(db, [me, other], PUSH.mutual);
      // No-shows: the first is forgiven, the second closes the account
      // (community guidelines). Only counted when the other person never
      // checked in either, so one person's word alone can't ban someone.
      if (went === "no_show" && !row[`${otherSeat}_checked_in_at`]) {
        const { data: p } = await db.from("profiles").select("no_shows").eq("id", other).maybeSingle();
        const strikes = Number((p as { no_shows?: number } | null)?.no_shows ?? 0) + 1;
        await db.from("profiles").update({ no_shows: strikes, banned: strikes >= 2 }).eq("id", other);
      }
      return json({ ok: true, both_again: bothAgain });
    }
    case "chat_list":
    case "chat_send": {
      const open = row.chat_closes_at && now < new Date(row.chat_closes_at);
      if (body.action === "chat_send") {
        if (!open) return json({ error: "this chat has closed" }, 409);
        const text = str(body.text, 1000);
        if (!text) return json({ error: "empty" }, 400);
        const { error } = await db.from("date_messages").insert({ proposal_id: id, sender: me, body: text });
        if (error) return json({ error: "couldn't send" }, 500);
      }
      if (!row.chat_closes_at) return json({ error: "no chat" }, 409);
      const { data: msgs } = await db
        .from("date_messages")
        .select("id, sender, body, created_at")
        .eq("proposal_id", id)
        .order("created_at")
        .limit(500);
      return json({
        open: Boolean(open),
        closes_at: row.chat_closes_at,
        messages: (msgs ?? []).map((m: { id: string; sender: string | null; body: string; created_at: string }) => ({
          id: m.id,
          mine: m.sender === me,
          body: m.body,
          at: m.created_at,
        })),
      });
    }
    case "report": {
      const reason = str(body.reason, 80);
      if (!reason) return json({ error: "a reason is needed" }, 400);
      await Promise.all([
        db.from("reports").insert({ reporter: me, reported: other, proposal_id: id, reason, details: str(body.details, 2000) || null }),
        db.from("blocks").upsert({ blocker: me, blocked: other }),
        row.status === "proposed" || row.status === "accepted"
          ? update({ status: "cancelled", chat_closes_at: null, [`${seat}_reason`]: `reported: ${reason}` })
          : update({ chat_closes_at: null }),
      ]);
      return json({ ok: true });
    }
    default:
      return json({ error: "unknown action" }, 400);
  }
});

async function notifyBoth(db: ReturnType<typeof serviceClient>, ids: string[], msg: { title: string; body: string }) {
  const { data } = await db.from("profiles").select("push_token").in("id", ids);
  await sendPushes(((data ?? []) as { push_token: string | null }[]).map((p) => ({ to: p.push_token, ...msg, data: { screen: "home" } })));
}

// A public place that suits what the two have in common and the time slot.
async function pickVenue(db: ReturnType<typeof serviceClient>, shared: string[], slot: string): Promise<string | null> {
  const { data } = await db.from("venues").select("id, tags, suits").eq("active", true);
  const venues = (data ?? []) as { id: string; tags: string[]; suits: string[] }[];
  if (!venues.length) return null;
  const score = (v: { tags: string[]; suits: string[] }) =>
    v.tags.filter((t) => shared.includes(t)).length * 2 + (v.suits.length === 0 || v.suits.includes(slot) ? 1 : -5) + Math.random();
  return venues.sort((x, y) => score(y) - score(x))[0].id;
}
