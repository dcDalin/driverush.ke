import { describe, expect, it } from "vitest";

import { cspFor, SECURITY_HEADERS } from "./security-headers.server";

const PRODUCTION = SECURITY_HEADERS["Content-Security-Policy-Report-Only"]!;
const connectOf = (csp: string) =>
  csp.split("; ").find((part) => part.startsWith("connect-src")) ?? "";

describe("the content security policy", () => {
  it("names no local address in production", () => {
    expect(PRODUCTION).not.toMatch(/127\.0\.0\.1|localhost/);
    expect(cspFor("production", "https://abc.supabase.co")).toBe(PRODUCTION);
    expect(cspFor("production", "http://127.0.0.1:54721")).toBe(PRODUCTION);
  });

  it("lets a local run talk to the local Supabase, over http and ws", () => {
    const local = connectOf(cspFor("development", "http://127.0.0.1:54721"));
    expect(local).toContain("http://127.0.0.1:54721");
    expect(local).toContain("ws://127.0.0.1:54721");
    expect(connectOf(cspFor("test", "http://127.0.0.1:54721"))).toBe(local);
  });

  it("adds nothing for a hosted Supabase, wherever it runs", () => {
    expect(cspFor("development", "https://abc.supabase.co")).toBe(PRODUCTION);
  });
});
