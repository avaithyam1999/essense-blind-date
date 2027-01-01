// delete-account edge function: permanently deletes the caller's account
// and everything tied to it (profiles and every table that references it
// cascade from auth.users). Required by the App Store and Google Play.
//
//   POST { confirm: "DELETE" } -> { ok: true }
//
// Reports the person filed or received keep their text but lose the link
// to the account (on delete set null), so safety history isn't lost.
//
// Deploy:  supabase functions deploy delete-account

import { corsHeaders, json } from "../_shared/http.ts";
import { callerId, serviceClient } from "../_shared/auth.ts";

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  const me = await callerId(req);
  if (!me) return json({ error: "not authenticated" }, 401);
  let body: { confirm?: string } = {};
  try {
    body = await req.json();
  } catch {
    // fall through
  }
  if (body.confirm !== "DELETE") return json({ error: "confirmation missing" }, 400);
  const db = serviceClient();
  // Cancel any open date first so the other person isn't left waiting.
  await db
    .from("date_proposals")
    .update({ status: "cancelled", updated_at: new Date().toISOString() })
    .or(`user_a.eq.${me},user_b.eq.${me}`)
    .in("status", ["proposed", "accepted"]);
  const { error } = await db.auth.admin.deleteUser(me);
  if (error) return json({ error: error.message }, 500);
  return json({ ok: true });
});
