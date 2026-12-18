import { describe, expect, it } from "vitest";

import {
  liveSignInUrl,
  liveUrl,
  MOVED_MARKER,
  moveSessionCookies,
  safeLivePath,
  SESSION_COOKIE_MAX_AGE,
  sessionCookieOptions,
} from "./index";

describe("sessionCookieOptions", () => {
  it("shares the session across driverush.ke in production only", () => {
    expect(sessionCookieOptions("production")).toEqual({
      path: "/",
      sameSite: "lax",
      secure: true,
      domain: ".driverush.ke",
    });
    expect(sessionCookieOptions("development").domain).toBeUndefined();
    expect(sessionCookieOptions("test").secure).toBe(false);
  });
});

describe("safeLivePath", () => {
  it("keeps a path on the live app", () => {
    expect(safeLivePath("/c/abc?x=1#y")).toBe("/c/abc?x=1#y");
  });

  it("sends anything else to the classes", () => {
    for (const raw of [
      null,
      "",
      "https://evil.test/",
      "//evil.test",
      "/\\evil.test",
      "/%5Cevil.test",
      "/%2F%2Fevil.test",
      "/\tx",
      "c/abc",
    ]) {
      expect(safeLivePath(raw)).toBe("/");
    }
  });
});

describe("the two sites' addresses", () => {
  it("sends someone signed in back to the live app", () => {
    expect(liveUrl("production", "/c/abc")).toBe(
      "https://live.driverush.ke/c/abc",
    );
    expect(liveUrl("development", "//evil.test")).toBe(
      "http://localhost:5770/",
    );
  });

  it("asks the main site to sign someone in for the live app", () => {
    expect(liveSignInUrl("https://driverush.ke", "/c/abc?x=1")).toBe(
      "https://driverush.ke/auth/live?to=%2Fc%2Fabc%3Fx%3D1",
    );
  });
});

describe("moveSessionCookies", () => {
  const token = { name: "sb-ref-auth-token", value: "base64-abc" };
  const other = { name: "dr_me", value: "me" };

  it("moves nothing outside production", () => {
    expect(moveSessionCookies([token, other], "development")).toEqual({
      cookies: [token, other],
      set: [],
    });
  });

  it("moves nothing for a browser without a session", () => {
    expect(moveSessionCookies([other], "production").set).toEqual([]);
  });

  it("moves an old session to .driverush.ke and marks the browser", () => {
    const { cookies, set } = moveSessionCookies([token, other], "production");
    expect(cookies).toEqual([token, other]);
    expect(set).toEqual([
      { name: token.name, value: "", options: { path: "/", maxAge: 0 } },
      {
        name: token.name,
        value: token.value,
        options: {
          path: "/",
          sameSite: "lax",
          secure: true,
          domain: ".driverush.ke",
          maxAge: SESSION_COOKIE_MAX_AGE,
        },
      },
      {
        name: MOVED_MARKER,
        value: "1",
        options: {
          path: "/",
          sameSite: "lax",
          secure: true,
          domain: ".driverush.ke",
          maxAge: SESSION_COOKIE_MAX_AGE,
        },
      },
    ]);
  });

  it("leaves a moved browser alone", () => {
    const marker = { name: MOVED_MARKER, value: "1" };
    expect(moveSessionCookies([token, marker], "production").set).toEqual([]);
  });

  it("keeps the newer of two cookies with one name, and moves it", () => {
    const marker = { name: MOVED_MARKER, value: "1" };
    const newer = { name: token.name, value: "base64-newer" };
    const { cookies, set } = moveSessionCookies(
      [token, marker, newer],
      "production",
    );
    expect(cookies).toContainEqual(newer);
    expect(cookies).not.toContainEqual(token);
    expect(set.find((c) => c.name === token.name && c.value)?.value).toBe(
      "base64-newer",
    );
  });
});
