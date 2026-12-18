import { describe, expect, it } from "vitest";

import { authCookieName, signedInHomeScript } from "./signed-in-script";

const URL = "http://127.0.0.1:54721";

function mark(script: string, path: string, cookie: string) {
  const replaced: string[] = [];
  const attributes = new Map<string, string>();
  const location = {
    pathname: path,
    search: "?utm=x",
    replace: (to: string) => replaced.push(to),
  };
  const documentElement = {
    setAttribute: (name: string, value: string) => attributes.set(name, value),
  };
  new Function("location", "document", script)(location, {
    cookie,
    documentElement,
  });
  return { replaced, marked: attributes.has("data-session") };
}

const run = (script: string, path: string, cookie: string) =>
  mark(script, path, cookie).replaced;

describe("signedInHomeScript", () => {
  it("names the cookie by the project", () => {
    expect(authCookieName(URL)).toBe("sb-127-auth-token");
    expect(authCookieName("https://abcd.supabase.co")).toBe(
      "sb-abcd-auth-token",
    );
  });

  it("sends someone with a session from / to /home", () => {
    const script = signedInHomeScript(URL);
    expect(run(script, "/", "sb-127-auth-token=base64-abc")).toEqual([
      "/home?utm=x",
    ]);
    expect(run(script, "/", "dr=1; sb-127-auth-token.0=base64-abc")).toEqual([
      "/home?utm=x",
    ]);
  });

  it("leaves a guest, another page and a half-done Google trip alone", () => {
    const script = signedInHomeScript(URL);
    expect(run(script, "/", "dr=1")).toEqual([]);
    expect(run(script, "/guides", "sb-127-auth-token=x")).toEqual([]);
    expect(run(script, "/", "sb-127-auth-token-code-verifier=x")).toEqual([]);
  });

  it("marks the page when the session cookie is there, for the top bar", () => {
    const script = signedInHomeScript(URL);
    expect(mark(script, "/guides", "sb-127-auth-token=x").marked).toBe(true);
    expect(mark(script, "/guides", "dr=1").marked).toBe(false);
    expect(
      mark(script, "/guides", "sb-127-auth-token-code-verifier=x").marked,
    ).toBe(false);
  });

  it("is nothing without Supabase settings", () => {
    expect(signedInHomeScript(undefined)).toBe("");
  });
});
