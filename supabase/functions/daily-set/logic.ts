// Pure helpers for the daily-set edge function (shared with tests).

import type { Question } from "../_shared/dailySet.ts";

// What the app may see of a question: no trait targets, no option values.
// People never see how an answer is scored.
export interface PublicQuestion {
  index: number;
  text: string;
  format: Question["format"];
  options?: string[];
  slider_labels?: [string, string];
  suggest_voice?: boolean;
}

export function publicQuestion(q: Question): PublicQuestion {
  return {
    index: q.index,
    text: q.text,
    format: q.format,
    options: q.format === "tap" ? q.options?.map((o) => o.label) : undefined,
    slider_labels: q.format === "slider" ? q.slider_labels : undefined,
    suggest_voice: q.suggest_voice || undefined,
  };
}

const ISO = /^\d{4}-\d{2}-\d{2}$/;

// Sets follow the person's own calendar day. The app sends its local date;
// anything malformed or more than a day away from UTC falls back to UTC.
export function resolveAskDate(clientDate: unknown, now: Date = new Date()): string {
  const utc = now.toISOString().slice(0, 10);
  if (typeof clientDate !== "string" || !ISO.test(clientDate)) return utc;
  const diff = Math.abs(Date.parse(clientDate) - Date.parse(utc)) / 86_400_000;
  return diff <= 1 ? clientDate : utc;
}

export interface AnswerInput {
  index: number;
  text: string | null;
  value: number | null;
  skipped: boolean;
}

// Validates an answer against its question. Returns an error message or null.
export function answerError(q: Question | undefined, a: AnswerInput): string | null {
  if (!q) return "question not found";
  if (a.skipped) return null;
  if (q.format === "open") {
    if (!a.text || !a.text.trim()) return "answer is empty";
    if (a.text.length > 4000) return "answer is too long";
    return null;
  }
  if (q.format === "slider") {
    return a.value !== null && Number.isInteger(a.value) && a.value >= 1 && a.value <= 5 ? null : "slider answer must be 1-5";
  }
  const n = q.options?.length ?? 0;
  return a.value !== null && Number.isInteger(a.value) && a.value >= 0 && a.value < n ? null : "pick one of the options";
}

// Trait key -> days since it was last targeted, from recent sets.
export function daysSinceAsked(sets: { ask_date: string; questions: Question[] }[], today: string): Record<string, number> {
  const out: Record<string, number> = {};
  const t = Date.parse(today);
  for (const s of sets) {
    const days = Math.round((t - Date.parse(s.ask_date)) / 86_400_000);
    for (const q of s.questions ?? []) {
      for (const k of q.targets ?? []) {
        if (out[k] === undefined || days < out[k]) out[k] = days;
      }
    }
  }
  return out;
}
