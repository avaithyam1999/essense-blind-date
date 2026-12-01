import { describe, expect, it } from "vitest";
import { friendlyAuthError } from "../lib/authErrors";

describe("friendlyAuthError", () => {
  it("maps already-registered errors", () => {
    expect(friendlyAuthError("User already registered")).toMatch(/already registered/);
  });
  it("maps bad credentials", () => {
    expect(friendlyAuthError("Invalid login credentials")).toBe("That email and password don't match.");
  });
  it("maps unconfirmed email", () => {
    expect(friendlyAuthError("Email not confirmed")).toMatch(/Confirm your email/);
  });
  it("maps an invalid API key to a setup message", () => {
    expect(friendlyAuthError("Invalid API key")).toMatch(/setup issue/);
  });
  it("maps fetch failures to a connection message", () => {
    expect(friendlyAuthError("Failed to fetch")).toMatch(/reach the server/);
  });
  it("passes unknown messages through", () => {
    expect(friendlyAuthError("Something odd")).toBe("Something odd");
  });
});

import { connectionErrorText, isConnectionError } from "../lib/authErrors";

describe("connection error details", () => {
  it("shows the real error and the server host, never a key", () => {
    const t = connectionErrorText(new TypeError("Failed to fetch"), "https://abc.supabase.co");
    expect(t).toContain("Couldn't reach the server");
    expect(t).toContain("Failed to fetch · server: abc.supabase.co");
    expect(connectionErrorText("x", undefined)).toContain("server: not set");
  });

  it("spots connection failures", () => {
    expect(isConnectionError("TypeError: Failed to fetch")).toBe(true);
    expect(isConnectionError("Invalid login credentials")).toBe(false);
  });
});
