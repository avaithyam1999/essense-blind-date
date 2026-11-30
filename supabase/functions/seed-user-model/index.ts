// seed-user-model edge function: builds the calling user's first trait
// scores and interests from their onboarding answers.
//
// Called once when onboarding finishes, and safe to call again: it replaces
// only the evidence that came from onboarding, then rebuilds every trait
// from all stored evidence (onboarding, daily answers, declines, dates).
//
// The trait scores, evidence and portrait are never readable by the user
// themselves (see supabase/user-model.sql), so all writes go through the
// service role here.
//
// Deploy:
//   supabase functions deploy seed-user-model

import { createClient } from "npm:@supabase/supabase-js@2";
import { corsHeaders } from "../daily-question/logic.ts";
import {
  buildTraitStates,
  evidenceFromQuestionnaire,
  interestsFromQuestionnaire,
  type Evidence,
} from "../_shared/userModel.ts";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY")!;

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

  const { data: allEvidence, error: readError } = await db
    .from("trait_evidence")
    .select("trait_key, value, strength, source, source_ref")
    .eq("user_id", user.id)
    .order("created_at");
  if (readError) return json({ error: readError.message }, 500);

  const states = buildTraitStates((allEvidence ?? []) as Evidence[]);
  const rows = Object.values(states).map((s) => ({ ...s, user_id: user.id, updated_at: new Date().toISOString() }));
  const { error: upsertError } = await db.from("user_traits").upsert(rows, { onConflict: "user_id,trait_key" });
  if (upsertError) return json({ error: upsertError.message }, 500);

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

  // Counts only: the user never sees their own scores.
  return json({ ok: true, evidence: fresh.length, interests: interests.length });
});
