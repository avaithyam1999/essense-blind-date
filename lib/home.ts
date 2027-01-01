// Client side of the home, date and delete-account edge functions.
import { supabase } from "./supabase";

export type DatePhase = "proposed" | "waiting" | "confirmed" | "outfits" | "reveal" | "after" | "chat" | "closed";

export interface DateView {
  id: string;
  phase: DatePhase;
  card: string;
  look: string | null;
  shared: string[];
  starts_at: string;
  my_response: string | null;
  venue: { name: string; area: string; address: string } | null;
  my_outfit: string | null;
  their_outfit: string | null;
  their_name: string | null;
  checked_in: boolean;
  feedback_given: boolean;
  chat_closes_at: string | null;
}

export interface HomeData {
  name: string;
  paused: boolean;
  journey: { days: number; needed: number; message: string; progress: number };
  today: { answered: number; total: number } | null;
  date: DateView | null;
  recent?: { outcome: string } | null;
}

export type Result<T> = { ok: true; data: T } | { ok: false; reason: "unauthenticated" | "unavailable" | "error"; message: string };

async function call<T>(fn: string, body: Record<string, unknown>): Promise<Result<T>> {
  try {
    const { data, error } = await supabase.functions.invoke(fn, { body });
    if (!error) return { ok: true, data: data as T };
    const status = (error as { context?: { status?: number } }).context?.status;
    if (status === 401) return { ok: false, reason: "unauthenticated", message: "Your session expired. Please sign in again." };
    if (status === 404 || status === undefined) return { ok: false, reason: "unavailable", message: "We can't reach Essense right now." };
    let message = "Something went wrong. Try again in a moment.";
    try {
      const b = (await (error as { context?: { json?: () => Promise<{ error?: string }> } }).context?.json?.()) ?? null;
      if (b?.error) message = b.error;
    } catch {
      // keep the generic message
    }
    return { ok: false, reason: "error", message };
  } catch {
    return { ok: false, reason: "unavailable", message: "We can't reach Essense right now." };
  }
}

export const fetchHome = () => call<HomeData>("home", {});

export const respondToDate = (id: string, accept: boolean, reason?: string, suggest?: string) =>
  call<{ ok: true; status: string }>("date", { action: "respond", id, accept, reason, suggest });
export const shareOutfit = (id: string, text: string) => call<{ ok: true }>("date", { action: "outfit", id, text });
export const checkIn = (id: string) => call<{ ok: true }>("date", { action: "checkin", id });
export const cancelDate = (id: string, reason: string) => call<{ ok: true }>("date", { action: "cancel", id, reason });
export const sendFeedback = (id: string, went: string, again: boolean, note?: string) =>
  call<{ ok: true; both_again: boolean }>("date", { action: "feedback", id, went, again, note });
export const reportDate = (id: string, reason: string, details?: string) => call<{ ok: true }>("date", { action: "report", id, reason, details });
export interface ChatMessage {
  id: string;
  mine: boolean;
  body: string;
  at: string;
}
export interface ChatData {
  open: boolean;
  closes_at: string;
  messages: ChatMessage[];
}
export const chatList = (id: string) => call<ChatData>("date", { action: "chat_list", id });
export const chatSend = (id: string, text: string) => call<ChatData>("date", { action: "chat_send", id, text });
export const deleteAccount = () => call<{ ok: true }>("delete-account", { confirm: "DELETE" });

// "Saturday, Jan 9 · 7:30 PM", in the phone's own time zone.
export function formatWhen(iso: string): string {
  const d = new Date(iso);
  const day = d.toLocaleDateString(undefined, { weekday: "long", month: "short", day: "numeric" });
  const time = d.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
  return `${day} · ${time}`;
}

export function greeting(now: Date = new Date()): string {
  const h = now.getHours();
  if (h < 5) return "Still up";
  if (h < 12) return "Good morning";
  if (h < 17) return "Good afternoon";
  return "Good evening";
}
