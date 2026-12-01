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
  if (m.includes("failed to fetch") || m.includes("network") || m.includes("load failed")) {
    return "Couldn't reach the server. Check your connection and try again.";
  }
  if (m.includes("valid email") || m.includes("invalid format")) return "That email address doesn't look right.";
  return message;
}

const NETWORK = "Couldn't reach the server. Check your connection and try again.";

// For connection failures, adds a short technical line under the friendly
// copy (the real error and which server the app is pointed at -- the host
// only, never a key) so a failure can be told apart at a glance.
export function connectionErrorText(err: unknown, serverUrl: string | undefined = process.env.EXPO_PUBLIC_SUPABASE_URL): string {
  const raw = err instanceof Error ? err.message : typeof err === "string" ? err : String(err);
  let host = "not set";
  try {
    if (serverUrl) host = new URL(serverUrl).host;
  } catch {
    host = "invalid";
  }
  return `${NETWORK}\n\nDetails: ${raw.slice(0, 160)} · server: ${host}`;
}

// Supabase reports a failed fetch as an error result rather than throwing.
export function isConnectionError(message: string): boolean {
  const m = message.toLowerCase();
  return m.includes("failed to fetch") || m.includes("network") || m.includes("load failed");
}
