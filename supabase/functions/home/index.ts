// home edge function: everything the Today screen needs in one call.
//
//   POST {} -> {
//     name, journey: { days, needed, message, eligible },
//     today: { answered, total } | null,
//     date: DateView | null,
//     paused
//   }
//
// The other person's identity never leaves the server before the reveal
// window (see _shared/dateView.ts).
//
// Deploy:  supabase functions deploy home

import { corsHeaders, json } from "../_shared/http.ts";
import { callerId, serviceClient } from "../_shared/auth.ts";
import { buildTraitStates, getToKnowProgress, MIN_QUESTION_DAYS, type Evidence } from "../_shared/userModel.ts";
import { progressMessage } from "../_shared/understanding.ts";
import { viewFor, type ProposalRow } from "../_shared/dateView.ts";

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  const me = await callerId(req);
  if (!me) return json({ error: "not authenticated" }, 401);
  const db = serviceClient();

  const today = new Date().toISOString().slice(0, 10);
  const [profile, days, interests, evidence, todaySet, proposals] = await Promise.all([
    db.from("profiles").select("name, paused").eq("id", me).maybeSingle(),
    db.from("daily_sets").select("id", { count: "exact", head: true }).eq("user_id", me).not("completed_at", "is", null),
    db.from("user_interests").select("id", { count: "exact", head: true }).eq("user_id", me),
    db.from("trait_evidence").select("trait_key, value, strength, source, source_ref").eq("user_id", me),
    db.from("daily_sets").select("id, questions, ask_date").eq("user_id", me).gte("ask_date", today).order("ask_date", { ascending: false }).limit(1),
    db
      .from("date_proposals")
      .select("*, venue:venues(name, area, address)")
      .or(`user_a.eq.${me},user_b.eq.${me}`)
      .in("status", ["proposed", "accepted", "completed"])
      .order("created_at", { ascending: false })
      .limit(3),
  ]);

  await db.from("profiles").update({ last_active_at: new Date().toISOString() }).eq("id", me);

  const states = buildTraitStates(((evidence.data ?? []) as Evidence[]).map((e) => ({ ...e, value: Number(e.value) })));
  const questionDays = days.count ?? 0;
  const progress = getToKnowProgress({ questionDays, states, interestCount: interests.count ?? 0 });

  let todayInfo: { answered: number; total: number } | null = null;
  const set = todaySet.data?.[0] as { id: string; questions: unknown[] } | undefined;
  if (set) {
    const { count } = await db.from("answers").select("id", { count: "exact", head: true }).eq("set_id", set.id);
    todayInfo = { answered: count ?? 0, total: Array.isArray(set.questions) ? set.questions.length : 10 };
  }

  let date = null;
  // The current date, or a finished one whose 24-hour chat is still open.
  const nowIso = new Date().toISOString();
  const row = ((proposals.data ?? []) as ProposalRow[]).find(
    (p) => p.status === "proposed" || p.status === "accepted" || (p.chat_closes_at != null && p.chat_closes_at > nowIso)
  );
  if (row) {
    const otherId = row.user_a === me ? row.user_b : row.user_a;
    const { data: other } = await db.from("profiles").select("name").eq("id", otherId).maybeSingle();
    date = viewFor(row, me, (other as { name?: string } | null)?.name ?? null, new Date());
  }

  // A date that fell through in the last two days gets a kind word, so a
  // yes that went unanswered doesn't just vanish.
  let recent: { outcome: string } | null = null;
  if (!row) {
    const since = new Date(Date.now() - 48 * 3600 * 1000).toISOString();
    const { data: closed } = await db
      .from("date_proposals")
      .select("status, user_a, a_response, b_response, a_reason, b_reason")
      .or(`user_a.eq.${me},user_b.eq.${me}`)
      .in("status", ["declined", "cancelled", "expired"])
      .gte("updated_at", since)
      .order("updated_at", { ascending: false })
      .limit(1);
    const c = closed?.[0] as { status: string; user_a: string; a_response: string | null; b_response: string | null } | undefined;
    if (c) {
      const mine = c.user_a === me ? c.a_response : c.b_response;
      if (mine !== "decline") recent = { outcome: c.status };
    }
  }

  return json({
    recent,
    name: (profile.data as { name?: string } | null)?.name ?? "",
    paused: Boolean((profile.data as { paused?: boolean } | null)?.paused),
    journey: { days: questionDays, needed: MIN_QUESTION_DAYS, message: progressMessage(progress), progress },
    today: todayInfo,
    date,
  });
});
