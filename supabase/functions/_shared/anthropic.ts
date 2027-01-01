// Minimal Anthropic Messages API client for edge functions. Returns parsed
// JSON or null; callers always have a non-AI fallback.

// Writing questions and portraits benefits from the stronger model; both run
// once per person per day.
export const MODEL = "claude-sonnet-5-5";

export function parseJsonText(text: string): unknown {
  const cleaned = text.replace(/^\s*```(?:json)?/i, "").replace(/```\s*$/, "").trim();
  try {
    return JSON.parse(cleaned);
  } catch {
    // Some replies wrap the object in a sentence; take the outermost braces.
    const start = cleaned.indexOf("{");
    const end = cleaned.lastIndexOf("}");
    if (start < 0 || end <= start) return null;
    try {
      return JSON.parse(cleaned.slice(start, end + 1));
    } catch {
      return null;
    }
  }
}

export async function callJson(
  apiKey: string,
  system: string,
  user: string,
  maxTokens: number
): Promise<unknown | null> {
  if (!apiKey) return null;
  try {
    const res = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "x-api-key": apiKey,
        "anthropic-version": "2023-06-01",
        "content-type": "application/json",
      },
      // Thinking is on by default for this model and shares max_tokens with the
      // answer, so leave room for both.
      body: JSON.stringify({ model: MODEL, max_tokens: Math.max(maxTokens, 8000), system, messages: [{ role: "user", content: user }] }),
    });
    if (!res.ok) {
      console.error("anthropic error", res.status, await res.text());
      return null;
    }
    const data = await res.json();
    const text: string = data?.content?.find?.((c: { type: string }) => c.type === "text")?.text ?? "";
    return parseJsonText(text);
  } catch (err) {
    console.error("anthropic call failed", err);
    return null;
  }
}
