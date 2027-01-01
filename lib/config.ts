// Reads and cleans the server settings that are baked into the app at build
// time. Values pasted into Vercel or .env often carry stray spaces, quotes, a
// trailing slash or a "/rest/v1" suffix; any of those makes every request
// fail with a bare "Failed to fetch", which the app used to report as
// "Couldn't reach the server". We clean what we safely can and say plainly
// when the value is missing or unusable.

export interface ServerConfig {
  url: string | null;
  anonKey: string | null;
  problem: "missing_url" | "missing_key" | "bad_url" | null;
}

function clean(v: string | undefined | null): string {
  return (v ?? "").trim().replace(/^['"]+|['"]+$/g, "").trim();
}

export function normalizeSupabaseUrl(raw: string | undefined | null): string | null {
  let v = clean(raw);
  if (!v) return null;
  if (!/^https?:\/\//i.test(v)) v = `https://${v}`;
  v = v.replace(/\/+$/, "").replace(/\/(rest|auth)\/v1$/i, "").replace(/\/+$/, "");
  try {
    const u = new URL(v);
    if (!u.hostname.includes(".")) return null;
    return `${u.protocol}//${u.host}`;
  } catch {
    return null;
  }
}

export function readServerConfig(
  rawUrl: string | undefined = process.env.EXPO_PUBLIC_SUPABASE_URL,
  rawKey: string | undefined = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY
): ServerConfig {
  const key = clean(rawKey) || null;
  if (!clean(rawUrl)) return { url: null, anonKey: key, problem: "missing_url" };
  const url = normalizeSupabaseUrl(rawUrl);
  if (!url) return { url: null, anonKey: key, problem: "bad_url" };
  if (!key) return { url, anonKey: null, problem: "missing_key" };
  return { url, anonKey: key, problem: null };
}

export const SERVER = readServerConfig();

export function configProblemText(problem: ServerConfig["problem"]): string | null {
  switch (problem) {
    case "missing_url":
      return "This build of the app doesn't know which server to use (EXPO_PUBLIC_SUPABASE_URL is empty). It's a setup problem, not your account.";
    case "bad_url":
      return "This build's server address (EXPO_PUBLIC_SUPABASE_URL) isn't a valid web address. It's a setup problem, not your account.";
    case "missing_key":
      return "This build is missing its server key (EXPO_PUBLIC_SUPABASE_ANON_KEY). It's a setup problem, not your account.";
    default:
      return null;
  }
}

export type HealthResult = "ok" | "unreachable" | "bad_key" | "error";

// Asks the auth server whether it's alive. Tells apart "the server is down or
// paused" from "the key is wrong" from "it's fine, so it was a blip".
export async function checkServerHealth(config: ServerConfig = SERVER, timeoutMs = 8000): Promise<HealthResult> {
  if (!config.url || !config.anonKey) return "error";
  const controller = typeof AbortController !== "undefined" ? new AbortController() : null;
  const timer = controller ? setTimeout(() => controller.abort(), timeoutMs) : null;
  try {
    const res = await fetch(`${config.url}/auth/v1/health`, {
      headers: { apikey: config.anonKey },
      signal: controller?.signal,
    });
    if (res.ok) return "ok";
    if (res.status === 401 || res.status === 403) return "bad_key";
    return "error";
  } catch {
    return "unreachable";
  } finally {
    if (timer) clearTimeout(timer);
  }
}
