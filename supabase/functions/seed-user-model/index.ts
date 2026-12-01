// seed-user-model edge function: builds the calling user's first trait
// scores and interests from their onboarding answers.
//
// Called once when onboarding finishes, and safe to call again: it replaces
// only the evidence that came from onboarding, then rebuilds every trait
// from all stored evidence (onboarding, daily answers, declines, dates).
//
// Tap answers become evidence directly. The open answers are read by the AI
// once, after the response is sent: it adds trait evidence, interests and
// the person's first portrait. Without ANTHROPIC_API_KEY that step is
// skipped and the daily questions fill the gaps.
//
// The trait scores, evidence and portrait are never readable by the user
// themselves (see supabase/user-model.sql), so all writes go through the
// service role here.
//
// Deploy:
//   supabase functions deploy seed-user-model

import { createClient, type SupabaseClient } from "npm:@supabase/supabase-js@2";
import { corsHeaders } from "../_shared/http.ts";
import { callJson } from "../_shared/anthropic.ts";
import { buildUnderstandingPrompt, onboardingAnswers, parseUnderstanding } from "../_shared/understanding.ts";
import {
  buildTraitStates,
  evidenceFromQuestionnaire,
  interestsFromQuestionnaire,
  type Evidence,
} from "../_shared/userModel.ts";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY")!;
const ANTHROPIC_API_KEY = Deno.env.get("ANTHROPIC_API_KEY") ?? "";

async function rebuildTraits(db: SupabaseClient, userId: string): Promise<void> {
  const { data: allEvidence, error } = await db
    .from("trait_evidence")
    .select("trait_key, value, strength, source, source_ref")
    .eq("user_id", userId)
    .order("created_at");
  if (error) throw error;
  const states = buildTraitStates((allEvidence ?? []) as Evidence[]);
  const rows = Object.values(states).map((s) => ({ ...s, user_id: userId, updated_at: new Date().toISOString() }));
  const { error: upsertError } = await db.from("user_traits").upsert(rows, { onConflict: "user_id,trait_key" });
  if (upsertError) throw upsertError;
}

// One AI read of the open onboarding answers. Best effort: on any failure the
// person simply starts with less known, and daily questions catch up.
async function readOpenAnswers(db: SupabaseClient, userId: string, questionnaire: unknown): Promise<void> {
  const answers = onboardingAnswers(questionnaire);
  if (!answers.length || !ANTHROPIC_API_KEY) return;
  try {
    const { data: portraitRow } = await db
      .from("user_portrait")
      .select("summary, version")
      .eq("user_id", userId)
      .maybeSingle();
    const version = Number((portraitRow as { version?: number } | null)?.version ?? 0);
    const prompt = buildUnderstandingPrompt({
      portrait: (portraitRow as { summary?: string } | null)?.summary ?? "",
      states: {},
      answers,
      heading: "Their answers from sign-up",
    });
    const parsed = parseUnderstanding(await callJson(ANTHROPIC_API_KEY, prompt.system, prompt.user, 3000), answers, {
      source: "onboarding",
      maxStrength: 2,
    });
    if (!parsed) return;

    if (parsed.evidence.length) {
      const { error } = await db.from("trait_evidence").insert(parsed.evidence.map((e) => ({ ...e, user_id: userId })));
      if (error) throw error;
      await rebuildTraits(db, userId);
    }
    if (parsed.interests.length) {
      await db
        .from("user_interests")
        .upsert(parsed.interests.map((i) => ({ ...i, user_id: userId, source: "onboarding" })), {
          onConflict: "user_id,label",
          ignoreDuplicates: true,
        });
    }
    // Once daily answers have rewritten the portrait, a re-seed leaves it be.
    if (version <= 1) {
      await db.from("user_portrait").upsert({
        user_id: userId,
        summary: parsed.portrait,
        open_questions: parsed.openQuestions,
        recognizable: parsed.recognizable,
        version: 1,
        updated_at: new Date().toISOString(),
      });
    }
  } catch (err) {
    console.error("onboarding read failed", err);
  }
}

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });

  const authHeader = req.headers.get("Authorization");
  if (!authHeader) return json({ error: "missing authorization" }, 401);

  const userClient = createClient(SUPABASE_URL, ANON_KEY, {
    global: { headers: { Authorization: authHeader } },
  });
  const {
    data: { user },
  } = await userClient.auth.getUser();
  if (!user) return json({ error: "not authenticated" }, 401);

  const db = createClient(SUPABASE_URL, SERVICE_ROLE_KEY);

  const { data: profile } = await db.from("profiles").select("questionnaire").eq("id", user.id).maybeSingle();
  if (!profile) return json({ error: "no profile" }, 404);

  // Replace onboarding evidence, keep everything else.
  const fresh = evidenceFromQuestionnaire(profile.questionnaire);
  const { error: delError } = await db
    .from("trait_evidence")
    .delete()
    .eq("user_id", user.id)
    .eq("source", "onboarding");
  if (delError) return json({ error: delError.message }, 500);

  if (fresh.length) {
    const { error } = await db.from("trait_evidence").insert(fresh.map((e) => ({ ...e, user_id: user.id })));
    if (error) return json({ error: error.message }, 500);
  }

  try {
    await rebuildTraits(db, user.id);
  } catch (err) {
    return json({ error: (err as Error).message }, 500);
  }

  const interests = interestsFromQuestionnaire(profile.questionnaire);
  if (interests.length) {
    const { error } = await db
      .from("user_interests")
      .upsert(
        interests.map((i) => ({ ...i, user_id: user.id, source: "onboarding" })),
        { onConflict: "user_id,label", ignoreDuplicates: true }
      );
    if (error) return json({ error: error.message }, 500);
  }

  const read = readOpenAnswers(db, user.id, profile.questionnaire);
  const runtime = (globalThis as { EdgeRuntime?: { waitUntil?: (p: Promise<unknown>) => void } }).EdgeRuntime;
  if (runtime?.waitUntil) runtime.waitUntil(read);
  else await read;

  // Counts only: the user never sees their own scores.
  return json({ ok: true, evidence: fresh.length, interests: interests.length });
});
