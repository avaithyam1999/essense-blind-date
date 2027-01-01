import { describe, expect, it } from "vitest";
import { normalizeSupabaseUrl, readServerConfig } from "../lib/config";

describe("normalizeSupabaseUrl", () => {
  it("keeps a clean project URL", () => {
    expect(normalizeSupabaseUrl("https://abc.supabase.co")).toBe("https://abc.supabase.co");
  });
  it("fixes the usual paste mistakes", () => {
    expect(normalizeSupabaseUrl("  https://abc.supabase.co/  ")).toBe("https://abc.supabase.co");
    expect(normalizeSupabaseUrl('"https://abc.supabase.co"')).toBe("https://abc.supabase.co");
    expect(normalizeSupabaseUrl("https://abc.supabase.co/rest/v1/")).toBe("https://abc.supabase.co");
    expect(normalizeSupabaseUrl("abc.supabase.co")).toBe("https://abc.supabase.co");
    expect(normalizeSupabaseUrl("https://abc.supabase.co\n")).toBe("https://abc.supabase.co");
  });
  it("rejects values that aren't addresses", () => {
    expect(normalizeSupabaseUrl("")).toBeNull();
    expect(normalizeSupabaseUrl("your-project-ref")).toBeNull();
  });
});

describe("readServerConfig", () => {
  it("names the missing piece", () => {
    expect(readServerConfig(undefined, "k").problem).toBe("missing_url");
    expect(readServerConfig("https://abc.supabase.co", " ").problem).toBe("missing_key");
    expect(readServerConfig("not a url", "k").problem).toBe("bad_url");
    expect(readServerConfig("https://abc.supabase.co", " key ").anonKey).toBe("key");
    expect(readServerConfig("https://abc.supabase.co", "key").problem).toBeNull();
  });
});
