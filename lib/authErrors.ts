import { SERVER, checkServerHealth, configProblemText, type HealthResult } from "./config";

// Turns Supabase auth error messages into plain-language copy for the
// sign-up / sign-in screens. Unknown messages pass through unchanged.
export function friendlyAuthError(message: string): string {
  const m = message.toLowerCase();
  if (m.includes("already registered") || m.includes("already been registered") || m.includes("user already exists")) {
    return "That email is already registered. Sign in instead, or reset your password.";
  }
  if (m.includes("invalid login credentials")) return "That email and password don't match.";
  if (m.includes("email not confirmed")) return "Confirm your email first. Check your inbox for the link, then sign in.";
  if (m.includes("rate limit") || m.includes("too many")) return "Too many attempts. Wait a minute and try again.";
  if (m.includes("invalid api key") || m.includes("no api key")) {
    return "The app can't connect to its server (API key problem). This is a setup issue, not your account.";
  }
  if (isConnectionError(m)) return NETWORK;
  if (m.includes("valid email") || m.includes("invalid format")) return "That email address doesn't look right.";
  if (m.includes("password should be") || m.includes("weak password")) return "Pick a stronger password: at least 8 characters.";
  return message;
}

const NETWORK = "Couldn't reach the server. Check your connection and try again.";

function hostOf(serverUrl: string | null | undefined): string {
  if (!serverUrl) return "not set";
  try {
    return new URL(serverUrl).host;
  } catch {
    return "invalid";
  }
}

// For connection failures, adds a short technical line under the friendly
// copy (the real error and which server the app is pointed at -- the host
// only, never a key) so a failure can be told apart at a glance.
export function connectionErrorText(err: unknown, serverUrl: string | null | undefined = SERVER.url): string {
  const raw = err instanceof Error ? err.message : typeof err === "string" ? err : String(err);
  return `${NETWORK}\n\nFor support: ${raw.slice(0, 160)} · server: ${hostOf(serverUrl)}`;
}

// Supabase reports a failed fetch as an error result rather than throwing.
export function isConnectionError(message: string): boolean {
  const m = message.toLowerCase();
  return m.includes("failed to fetch") || m.includes("network") || m.includes("load failed") || m.includes("fetch failed");
}

export function healthText(health: HealthResult): string | null {
  switch (health) {
    case "unreachable":
      return "Our server isn't answering right now. If this keeps happening, the server may be paused or down, not your connection.";
    case "bad_key":
      return "The app's server key was refused. It's a setup problem, not your account.";
    default:
      return null;
  }
}

// One place that turns any sign-in / sign-up failure into what the person
// sees. For connection failures it checks the server first, so the message
// says whether the problem is the build, the server or the network.
export async function explainAuthFailure(errOrMessage: unknown): Promise<string> {
  const setup = configProblemText(SERVER.problem);
  if (setup) return setup;
  const message =
    errOrMessage instanceof Error ? errOrMessage.message : typeof errOrMessage === "string" ? errOrMessage : String(errOrMessage);
  if (!isConnectionError(message) && !(errOrMessage instanceof TypeError)) return friendlyAuthError(message);
  const health = await checkServerHealth();
  const explained = healthText(health);
  if (explained) return `${explained}\n\nFor support: ${message.slice(0, 120)} · server: ${hostOf(SERVER.url)}`;
  return connectionErrorText(message);
}
