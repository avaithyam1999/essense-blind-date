// Push notifications through Expo's push service. Best effort: a failed push
// never fails the request that triggered it.

export interface Push {
  to: string | null | undefined;
  title: string;
  body: string;
  data?: Record<string, unknown>;
}

export function validToken(t: unknown): t is string {
  return typeof t === "string" && /^Expo(nent)?PushToken\[[^\]]+\]$/.test(t);
}

export async function sendPushes(pushes: Push[]): Promise<void> {
  const messages = pushes
    .filter((p) => validToken(p.to))
    .map((p) => ({ to: p.to, title: p.title, body: p.body, data: p.data ?? {}, sound: "default", channelId: "dates" }));
  if (!messages.length) return;
  try {
    const res = await fetch("https://exp.host/--/api/v2/push/send", {
      method: "POST",
      headers: { "content-type": "application/json", accept: "application/json" },
      body: JSON.stringify(messages),
    });
    if (!res.ok) console.error("push failed", res.status, await res.text());
  } catch (err) {
    console.error("push failed", err);
  }
}

// What we say, in one place, so the voice stays consistent.
export const PUSH = {
  newDate: { title: "We found someone", body: "Open Essense to see who we think you'd like." },
  confirmed: { title: "It's a date", body: "You both said yes. Your time and place are in the app." },
  mutual: { title: "It's mutual", body: "You both want round two. Your chat is open for 24 hours." },
};
