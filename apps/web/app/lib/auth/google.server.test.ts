import { createHash } from "node:crypto";

import { afterEach, describe, expect, it, vi } from "vitest";

import {
  exchangeGoogleCode,
  forgetGoogleTrip,
  GOOGLE_TOKEN,
  googleAuthorizeUrl,
  keepGoogleTrip,
  newGoogleTrip,
  readGoogleTrip,
} from "./google.server";

const ORIGIN = "https://driverush.ke";

afterEach(() => vi.unstubAllGlobals());

async function cookieOf(headers: Headers) {
  return (headers.get("Set-Cookie") ?? "").split(";")[0] ?? "";
}

describe("Google's round trip", () => {
  it("comes back to our own address, never Supabase's", () => {
    const trip = newGoogleTrip("/learn");
    const url = new URL(googleAuthorizeUrl(trip, ORIGIN));
    expect(url.origin + url.pathname).toBe(
      "https://accounts.google.com/o/oauth2/v2/auth",
    );
    expect(url.searchParams.get("redirect_uri")).toBe(
      "https://driverush.ke/auth/callback",
    );
    expect(url.toString()).not.toContain("supabase");
  });

  it("sends the hashes, and keeps the nonce and verifier to itself", () => {
    const trip = newGoogleTrip("/learn");
    const url = new URL(googleAuthorizeUrl(trip, ORIGIN));
    const hash = (value: string) => createHash("sha256").update(value);
    expect(url.searchParams.get("state")).toBe(trip.state);
    expect(url.searchParams.get("nonce")).toBe(hash(trip.nonce).digest("hex"));
    expect(url.searchParams.get("code_challenge")).toBe(
      hash(trip.verifier).digest("base64url"),
    );
    expect(url.toString()).not.toContain(trip.nonce);
    expect(url.toString()).not.toContain(trip.verifier);
  });

  it("is new every time", () => {
    const a = newGoogleTrip("/");
    const b = newGoogleTrip("/");
    expect(a.state).not.toBe(b.state);
    expect(a.nonce).not.toBe(b.nonce);
    expect(a.verifier).not.toBe(b.verifier);
  });

  it("never lands on another site", () => {
    expect(newGoogleTrip("https://evil.test").next).toBe("/");
    expect(newGoogleTrip("//evil.test").next).toBe("/");
    expect(newGoogleTrip("/pass?code=HELTZ").next).toBe("/pass?code=HELTZ");
  });
});

describe("the trip's cookie", () => {
  it("brings the trip back", async () => {
    const trip = newGoogleTrip("/learn");
    const headers = new Headers();
    await keepGoogleTrip(headers, trip);
    expect(headers.get("Set-Cookie")).toMatch(/HttpOnly/);
    expect(headers.get("Set-Cookie")).toMatch(/SameSite=Lax/);
    const request = new Request(`${ORIGIN}/auth/callback`, {
      headers: { Cookie: await cookieOf(headers) },
    });
    expect(await readGoogleTrip(request)).toEqual(trip);
  });

  it("refuses one that was changed, and none at all", async () => {
    const headers = new Headers();
    await keepGoogleTrip(headers, newGoogleTrip("/learn"));
    const cookie = await cookieOf(headers);
    const changed = new Request(`${ORIGIN}/auth/callback`, {
      headers: { Cookie: `${cookie.slice(0, -3)}abc` },
    });
    expect(await readGoogleTrip(changed)).toBeNull();
    expect(
      await readGoogleTrip(new Request(`${ORIGIN}/auth/callback`)),
    ).toBeNull();
  });

  it("is gone after one try", async () => {
    const headers = new Headers();
    await forgetGoogleTrip(headers);
    expect(headers.get("Set-Cookie")).toMatch(/Max-Age=0/);
  });
});

describe("swapping Google's code", () => {
  const trip = newGoogleTrip("/learn");

  it("posts the code, the secret and the verifier to Google", async () => {
    const fetched = vi.fn(async (_url: string, _init: RequestInit) =>
      Response.json({ id_token: "id.token", access_token: "access" }),
    );
    vi.stubGlobal("fetch", fetched);
    expect(await exchangeGoogleCode("the-code", trip, ORIGIN)).toEqual({
      idToken: "id.token",
      accessToken: "access",
    });
    const [url, init] = fetched.mock.calls[0]!;
    expect(url).toBe(GOOGLE_TOKEN);
    const body = init.body as URLSearchParams;
    expect(body.get("code")).toBe("the-code");
    expect(body.get("code_verifier")).toBe(trip.verifier);
    expect(body.get("redirect_uri")).toBe("https://driverush.ke/auth/callback");
    expect(body.get("client_secret")).toBeTruthy();
  });

  it("is null when Google refuses, answers oddly or cannot be reached", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        Response.json({ error: "invalid_grant" }, { status: 400 }),
      ),
    );
    expect(await exchangeGoogleCode("x", trip, ORIGIN)).toBeNull();
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => Response.json({ access_token: "only" })),
    );
    expect(await exchangeGoogleCode("x", trip, ORIGIN)).toBeNull();
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        throw new TypeError("fetch failed");
      }),
    );
    expect(await exchangeGoogleCode("x", trip, ORIGIN)).toBeNull();
  });
});
