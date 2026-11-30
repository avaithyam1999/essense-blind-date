// Client side of the daily questions: 10 fresh questions a day from the
// daily-set edge function (supabase/functions/daily-set/).
//
// Every call returns a tagged result instead of throwing, so screens can tell
// "something broke" apart from "your session expired". Until the backend is
// deployed, fetches come back as { status: "unavailable" }.

import type { SupabaseClient } from "@supabase/supabase-js";
import { supabase } from "./supabase";

export interface DailyQuestion {
  index: number;
  text: string;
  format: "open" | "tap" | "slider";
  options?: string[]; // tap
  slider_labels?: [string, string]; // slider: left pole, right pole (1..5)
  suggest_voice?: boolean;
}

export interface DailySet {
  id: string;
  ask_date: string;
  questions: DailyQuestion[];
  answered: number[]; // indexes already answered or skipped
}

export type FetchSetResult =
  | { status: "ok"; set: DailySet; progress: string }
  | { status: "unauthenticated" }
  | { status: "unavailable" }
  | { status: "error"; message: string };

export type AnswerPayload =
  | { index: number; text: string }
  | { index: number; value: number }
  | { index: number; skipped: true };

export type AnswerResult =
  | { ok: true; reply: string; completed: boolean; progress?: string }
  | { ok: false; reason: "already_answered" | "invalid" | "unauthenticated" | "unknown"; message: string };

// The person's own calendar day; the server accepts it when it's within a
// day of UTC.
export function localDate(now: Date = new Date()): string {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function remaining(set: DailySet): DailyQuestion[] {
  return set.questions.filter((q) => !set.answered.includes(q.index));
}

function httpStatusOf(error: unknown): number | null {
  const ctx = (error as { context?: { status?: unknown } } | null)?.context;
  return typeof ctx?.status === "number" ? ctx.status : null;
}

async function errorBodyMessage(error: unknown): Promise<string | null> {
  const ctx = (error as { context?: { json?: () => Promise<unknown> } } | null)?.context;
  if (!ctx || typeof ctx.json !== "function") return null;
  try {
    const body = (await ctx.json()) as { error?: unknown } | null;
    return typeof body?.error === "string" ? body.error : null;
  } catch {
    return null;
  }
}

async function tryRefresh(client: SupabaseClient): Promise<boolean> {
  try {
    const { data, error } = await client.auth.refreshSession();
    return !error && Boolean(data?.session);
  } catch {
    return false;
  }
}

type Invoked = { data: unknown; error: unknown; status: number | null };

// Calls the function, refreshing the session once on a 401.
async function invoke(client: SupabaseClient, body: Record<string, unknown>): Promise<Invoked | "unauthenticated"> {
  for (let attempt = 0; attempt < 2; attempt++) {
    let data: unknown = null;
    let error: unknown = null;
    try {
      ({ data, error } = await client.functions.invoke("daily-set", { body }));
    } catch (err) {
      error = err;
    }
    const status = error ? httpStatusOf(error) : 200;
    if (status === 401) {
      if (attempt === 0 && (await tryRefresh(client))) continue;
      return "unauthenticated";
    }
    return { data, error, status };
  }
  return "unauthenticated";
}

export async function fetchTodaysSet(client: SupabaseClient = supabase, now: Date = new Date()): Promise<FetchSetResult> {
  const res = await invoke(client, { action: "today", date: localDate(now) });
  if (res === "unauthenticated") return { status: "unauthenticated" };
  if (!res.error) {
    const body = res.data as { set?: DailySet; progress?: string } | null;
    if (body?.set?.questions?.length) return { status: "ok", set: body.set, progress: body.progress ?? "" };
    return { status: "error", message: "Today's questions came back empty." };
  }
  // No status = network/CORS failure; 404 = function not deployed yet.
  if (res.status === null || res.status === 404) return { status: "unavailable" };
  return { status: "error", message: (await errorBodyMessage(res.error)) ?? `Request failed (${res.status}).` };
}

const FRIENDLY = {
  already_answered: "You already answered that one.",
  invalid: "That answer didn't fit the question. Try again.",
  unauthenticated: "Your session expired. Please sign in again.",
  unknown: "Couldn't save your answer. Check your connection and try again.",
};

export async function answerQuestion(
  setId: string,
  payload: AnswerPayload,
  client: SupabaseClient = supabase
): Promise<AnswerResult> {
  const res = await invoke(client, { action: "answer", set_id: setId, ...payload });
  if (res === "unauthenticated") return { ok: false, reason: "unauthenticated", message: FRIENDLY.unauthenticated };
  if (!res.error) {
    const body = res.data as { reply?: string; completed?: boolean; progress?: string } | null;
    return { ok: true, reply: body?.reply ?? "Got it.", completed: Boolean(body?.completed), progress: body?.progress };
  }
  if (res.status === 409) return { ok: false, reason: "already_answered", message: FRIENDLY.already_answered };
  if (res.status === 400) return { ok: false, reason: "invalid", message: FRIENDLY.invalid };
  return { ok: false, reason: "unknown", message: FRIENDLY.unknown };
}

// Set after answering so the main screen refreshes with sharper scores next
// time it gains focus.
let queueStale = false;
export function markQueueStale() {
  queueStale = true;
}
export function consumeQueueStale(): boolean {
  const was = queueStale;
  queueStale = false;
  return was;
}
