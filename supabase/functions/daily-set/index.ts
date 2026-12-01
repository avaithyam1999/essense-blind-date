// daily-set edge function: today's 10 questions, and answers to them.
//
//   POST { action: "today", date?: "YYYY-MM-DD" }
//     -> { set: { id, ask_date, questions, answered: number[] }, progress }
//     Generates the set on the first call of the person's day. Idempotent
//     and race-safe via unique (user_id, ask_date).
//
//   POST { action: "answer", set_id, index, text?, value?, skipped? }
//     -> { reply, completed, progress }
//     Stores the answer, turns tap/slider answers into evidence right away,
//     and when the 10th answer lands, runs the end-of-day AI pass that reads
//     open answers and rewrites the portrait.
//
// People never see trait targets, option values, scores or the portrait;
// `progress` is a friendly sentence, never a number.
//
// Deploy:
//   supabase functions deploy daily-set
//   (uses the existing ANTHROPIC_API_KEY secret; without it every question
//   comes from the hand-written fallbacks and open answers wait unread)

import { createClient, type SupabaseClient } from "npm:@supabase/supabase-js@2";
import { corsHeaders, json } from "../_shared/http.ts";
import { callJson } from "../_shared/anthropic.ts";
import { assembleSet, buildSetPrompt, daySeedOf, planDay, type Question } from "../_shared/dailySet.ts";
import { buildTraitStates, getToKnowProgress, type Evidence, type TraitState } from "../_shared/userModel.ts";
import {
  buildUnderstandingPrompt,
  directEvidence,
  parseUnderstanding,
  progressMessage,
  replyFor,
  type StoredAnswer,
} from "../_shared/understanding.ts";
import { answerError, daysSinceAsked, publicQuestion, resolveAskDate } from "./logic.ts";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY")!;
const ANTHROPIC_API_KEY = Deno.env.get("ANTHROPIC_API_KEY") ?? "";

type Db = SupabaseClient;

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });

  const authHeader = req.headers.get("Authorization");
  if (!authHeader) return json({ error: "missing authorization" }, 401);
  const userClient = createClient(SUPABASE_URL, ANON_KEY, { global: { headers: { Authorization: authHeader } } });
  const {
    data: { user },
  } = await userClient.auth.getUser();
  if (!user) return json({ error: "not authenticated" }, 401);

  const db = createClient(SUPABASE_URL, SERVICE_ROLE_KEY);
  let body: Record<string, unknown> = {};
  try {
    body = await req.json();
  } catch {
    // empty body = "today"
  }

  try {
    if (body.action === "answer") return await handleAnswer(db, user.id, body);
    return await handleToday(db, user.id, resolveAskDate(body.date));
  } catch (err) {
    console.error("daily-set failed", err);
    return json({ error: err instanceof Error ? err.message : "unexpected error" }, 500);
  }
});

// --- Shared reads -----------------------------------------------------------------

async function loadStates(db: Db, userId: string): Promise<Record<string, TraitState>> {
  const { data } = await db.from("user_traits").select("*").eq("user_id", userId);
  const states: Record<string, TraitState> = {};
  for (const row of (data ?? []) as TraitState[]) {
    states[row.trait_key] = {
      ...row,
      score: Number(row.score),
      confidence: Number(row.confidence),
      weight_sum: Number(row.weight_sum),
      value_sum: Number(row.value_sum),
      value_sq_sum: Number(row.value_sq_sum),
    };
  }
  return states;
}

async function progressFor(db: Db, userId: string): Promise<string> {
  const [{ count: days }, { count: interests }, states] = await Promise.all([
    db.from("daily_sets").select("id", { count: "exact", head: true }).eq("user_id", userId).not("completed_at", "is", null),
    db.from("user_interests").select("id", { count: "exact", head: true }).eq("user_id", userId),
    loadStates(db, userId),
  ]);
  return progressMessage(getToKnowProgress({ questionDays: days ?? 0, states, interestCount: interests ?? 0 }));
}

// Rebuilds every trait from all stored evidence. Cheap at this scale and
// keeps scores exactly reproducible.
async function rebuildTraits(db: Db, userId: string) {
  const { data, error } = await db
    .from("trait_evidence")
    .select("trait_key, value, strength, source, source_ref")
    .eq("user_id", userId)
    .order("created_at");
  if (error) throw error;
  const states = buildTraitStates(((data ?? []) as Evidence[]).map((e) => ({ ...e, value: Number(e.value) })));
  const now = new Date().toISOString();
  const rows = Object.values(states).map((s) => ({ ...s, user_id: userId, updated_at: now }));
  const { error: upErr } = await db.from("user_traits").upsert(rows, { onConflict: "user_id,trait_key" });
  if (upErr) throw upErr;
}

async function insertEvidence(db: Db, userId: string, evidence: Evidence[]) {
  if (!evidence.length) return;
  const { error } = await db.from("trait_evidence").insert(evidence.map((e) => ({ ...e, user_id: userId })));
  if (error) throw error;
}

// --- today ------------------------------------------------------------------------

async function handleToday(db: Db, userId: string, askDate: string): Promise<Response> {
  let set = await readSet(db, userId, askDate);
  if (!set) {
    await createSet(db, userId, askDate);
    set = await readSet(db, userId, askDate);
    if (!set) return json({ error: "could not create today's set" }, 500);
  }
  const { data: answered } = await db.from("answers").select("question_index").eq("set_id", set.id);
  return json({
    set: {
      id: set.id,
      ask_date: set.ask_date,
      questions: (set.questions as Question[]).map(publicQuestion),
      answered: ((answered ?? []) as { question_index: number }[]).map((a) => a.question_index).sort((a, b) => a - b),
    },
    progress: await progressFor(db, userId),
  });
}

async function readSet(db: Db, userId: string, askDate: string) {
  const { data } = await db.from("daily_sets").select("*").eq("user_id", userId).eq("ask_date", askDate).maybeSingle();
  return data as { id: string; ask_date: string; questions: Question[]; completed_at: string | null } | null;
}

async function createSet(db: Db, userId: string, askDate: string) {
  const since = new Date(Date.parse(askDate) - 14 * 86_400_000).toISOString().slice(0, 10);
  const [states, { data: recentSets }, { data: portraitRow }, { data: interestRows }, { data: recentAnswers }] = await Promise.all([
    loadStates(db, userId),
    db.from("daily_sets").select("ask_date, questions").eq("user_id", userId).gte("ask_date", since).lt("ask_date", askDate),
    db.from("user_portrait").select("summary, open_questions").eq("user_id", userId).maybeSingle(),
    db.from("user_interests").select("label").eq("user_id", userId).limit(30),
    db
      .from("answers")
      .select("question, answer_text")
      .eq("user_id", userId)
      .eq("answer_format", "open")
      .eq("skipped", false)
      .order("created_at", { ascending: false })
      .limit(8),
  ]);

  const sets = (recentSets ?? []) as { ask_date: string; questions: Question[] }[];
  const recentQuestions = sets.flatMap((s) => (s.questions ?? []).map((q) => q.text));
  const plan = planDay(states, daysSinceAsked(sets, askDate), (recentAnswers ?? []).length > 0);

  const prompt = buildSetPrompt({
    plan,
    portrait: (portraitRow as { summary?: string } | null)?.summary ?? "",
    openQuestions: (portraitRow as { open_questions?: string[] } | null)?.open_questions ?? [],
    interests: ((interestRows ?? []) as { label: string }[]).map((i) => i.label),
    recentQuestions,
    recentAnswers: ((recentAnswers ?? []) as { question: string; answer_text: string | null }[])
      .filter((a) => a.answer_text)
      .map((a) => ({ question: a.question, answer: a.answer_text!.slice(0, 400) })),
  });

  const generated = await callJson(ANTHROPIC_API_KEY, prompt.system, prompt.user, 3000);
  const { questions, aiCount } = assembleSet(generated, plan, recentQuestions, daySeedOf(askDate));

  const { error } = await db.from("daily_sets").insert({ user_id: userId, ask_date: askDate, questions, ai_count: aiCount });
  // 23505 = another request created today's set first; theirs wins.
  if (error && error.code !== "23505") throw error;
}

// --- answer -----------------------------------------------------------------------

async function handleAnswer(db: Db, userId: string, body: Record<string, unknown>): Promise<Response> {
  const setId = typeof body.set_id === "string" ? body.set_id : "";
  const index = Number(body.index);
  const input = {
    index,
    text: typeof body.text === "string" ? body.text : null,
    value: typeof body.value === "number" ? body.value : null,
    skipped: body.skipped === true,
  };

  const { data: set } = await db.from("daily_sets").select("*").eq("id", setId).eq("user_id", userId).maybeSingle();
  if (!set) return json({ error: "set not found" }, 404);
  const questions = set.questions as Question[];
  const q = questions[index];
  const problem = answerError(q, input);
  if (problem) return json({ error: problem }, 400);

  const { data: inserted, error } = await db
    .from("answers")
    .insert({
      user_id: userId,
      set_id: setId,
      question_index: index,
      asked_on: set.ask_date,
      question: q.text,
      answer_format: q.format,
      answer_text: input.skipped ? null : input.text?.trim() ?? null,
      answer_value: input.skipped || input.value === null ? null : input.value,
      target_traits: q.targets,
      skipped: input.skipped,
    })
    .select("id")
    .single();
  if (error) {
    if (error.code === "23505") return json({ error: "already answered" }, 409);
    throw error;
  }

  const stored: StoredAnswer = {
    id: inserted.id,
    question: q,
    answer_text: input.text,
    answer_value: input.value,
    skipped: input.skipped,
  };
  const evidence = directEvidence(stored);
  if (evidence.length) {
    await insertEvidence(db, userId, evidence);
    await rebuildTraits(db, userId);
  }

  const { count } = await db.from("answers").select("id", { count: "exact", head: true }).eq("set_id", setId);
  const completed = (count ?? 0) >= questions.length;
  if (completed && !set.completed_at) {
    await db.from("daily_sets").update({ completed_at: new Date().toISOString() }).eq("id", setId);
    const work = understandSet(db, userId, setId, questions);
    // Let the response go out while the AI pass finishes, where supported.
    const runtime = (globalThis as { EdgeRuntime?: { waitUntil?: (p: Promise<unknown>) => void } }).EdgeRuntime;
    if (runtime?.waitUntil) runtime.waitUntil(work);
    else await work;
  }

  return json({
    reply: replyFor(q, input.value, input.skipped),
    completed,
    progress: completed ? await progressFor(db, userId) : undefined,
  });
}

// End-of-day pass: read open answers, update the portrait and interests.
async function understandSet(db: Db, userId: string, setId: string, questions: Question[]) {
  try {
    const [{ data: rows }, { data: portraitRow }, states] = await Promise.all([
      db.from("answers").select("id, question_index, answer_text, answer_value, skipped").eq("set_id", setId),
      db.from("user_portrait").select("summary, version").eq("user_id", userId).maybeSingle(),
      loadStates(db, userId),
    ]);
    const answers: StoredAnswer[] = ((rows ?? []) as {
      id: string;
      question_index: number;
      answer_text: string | null;
      answer_value: number | null;
      skipped: boolean;
    }[]).map((r) => ({
      id: r.id,
      question: questions[r.question_index],
      answer_text: r.answer_text,
      answer_value: r.answer_value === null ? null : Number(r.answer_value),
      skipped: r.skipped,
    }));

    const prompt = buildUnderstandingPrompt({
      portrait: (portraitRow as { summary?: string } | null)?.summary ?? "",
      states,
      answers,
    });
    const parsed = parseUnderstanding(await callJson(ANTHROPIC_API_KEY, prompt.system, prompt.user, 3000), answers);
    if (!parsed) return; // understood_at stays null, so this set can be re-read later

    await insertEvidence(db, userId, parsed.evidence);
    await rebuildTraits(db, userId);
    if (parsed.interests.length) {
      await db
        .from("user_interests")
        .upsert(parsed.interests.map((i) => ({ ...i, user_id: userId, source: "daily" })), {
          onConflict: "user_id,label",
          ignoreDuplicates: true,
        });
    }
    const version = Number((portraitRow as { version?: number } | null)?.version ?? 0) + 1;
    await db.from("user_portrait").upsert({
      user_id: userId,
      summary: parsed.portrait,
      open_questions: parsed.openQuestions,
      recognizable: parsed.recognizable,
      version,
      updated_at: new Date().toISOString(),
    });
    await db.from("daily_sets").update({ understood_at: new Date().toISOString() }).eq("id", setId);
  } catch (err) {
    console.error("understanding pass failed", err);
  }
}
