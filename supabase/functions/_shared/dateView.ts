// What one person may see of a date proposal. Pure, so it's tested.
import { phaseOf, type DatePhase } from "./matching.ts";

export interface ProposalRow {
  id: string;
  user_a: string;
  user_b: string;
  card_for_a: string;
  card_for_b: string;
  look_for_a: string | null;
  look_for_b: string | null;
  shared: string[];
  starts_at: string;
  status: string;
  a_response: string | null;
  b_response: string | null;
  a_outfit: string | null;
  b_outfit: string | null;
  a_checked_in_at: string | null;
  b_checked_in_at: string | null;
  a_feedback: unknown;
  b_feedback: unknown;
  venue?: { name: string; area: string; address: string } | null;
  chat_closes_at?: string | null;
}

export interface DateView {
  id: string;
  phase: DatePhase | "chat";
  chat_closes_at: string | null;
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
}

export function viewFor(row: ProposalRow, me: string, otherName: string | null, now: Date): DateView {
  const isA = row.user_a === me;
  const mine = (a: unknown, b: unknown) => (isA ? a : b);
  const theirs = (a: unknown, b: unknown) => (isA ? b : a);
  const my_response = mine(row.a_response, row.b_response) as string | null;
  const chatOpen = Boolean(row.chat_closes_at && now < new Date(row.chat_closes_at));
  const phase: DatePhase | "chat" = chatOpen ? "chat" : phaseOf(row.status, new Date(row.starts_at), now, my_response);
  const confirmed = phase === "confirmed" || phase === "outfits" || phase === "reveal" || phase === "after" || phase === "chat";
  return {
    id: row.id,
    phase,
    card: mine(row.card_for_a, row.card_for_b) as string,
    look: confirmed ? (mine(row.look_for_a, row.look_for_b) as string | null) : null,
    shared: row.shared ?? [],
    starts_at: row.starts_at,
    my_response,
    venue: confirmed ? row.venue ?? null : null,
    my_outfit: mine(row.a_outfit, row.b_outfit) as string | null,
    their_outfit: phase === "outfits" || phase === "reveal" || phase === "after" || phase === "chat" ? (theirs(row.a_outfit, row.b_outfit) as string | null) : null,
    their_name: phase === "reveal" || phase === "after" || phase === "chat" ? otherName : null,
    chat_closes_at: chatOpen ? (row.chat_closes_at as string) : null,
    checked_in: Boolean(mine(row.a_checked_in_at, row.b_checked_in_at)),
    feedback_given: Boolean(mine(row.a_feedback, row.b_feedback)),
  };
}
