/**
 * Pen test: what wraps every request. Where a sign-in sends you next, which
 * site the links in emails and Paystack's return address point at, the
 * headers that stop framing and sniffing, posts from another site (CSRF),
 * missing secrets in production, and the developer tools' file writes.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { parse } from "smol-toml";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

import { newGoogleTrip } from "~/lib/auth/google.server";
import { safeNext } from "~/lib/auth/safe-next";
import { forgetServerEnv } from "~/lib/env/env.server";
import { NETLIFY_CDN_CACHE } from "~/lib/http-cache";
import { isDevWriteEnabled as signs3dWrites } from "~/lib/road-signs-3d-data.server";
import { isDevWriteEnabled as pelicanWrites } from "~/lib/road-signs-data.server";
import { appOrigin } from "~/lib/server/app-origin.server";
import { formBodies, readableBody } from "~/lib/server/form-bodies.server";
import { privateAnswers } from "~/lib/server/private-answers.server";
import { sameOriginPosts } from "~/lib/server/same-origin.server";
import {
  SECURITY_HEADERS,
  securityHeaders,
} from "~/lib/server/security-headers.server";
import { action as passAction } from "~/routes/pass";

import { seededBranchId } from "../db/helpers";
import { remixFields, routeArgs, run, signInCookies } from "../routes/harness";
import { queuedEmails } from "../support/queued-emails";
import { makeAccount, postSchool, rawPost, stubNetwork } from "./support";

let initialized: Record<string, unknown>[] = [];

beforeAll(() => {
  ({ initialized } = stubNetwork());
});

afterAll(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe("where sign-in sends you next", () => {
  const evil = [
    "//evil.test",
    "/\\evil.test",
    "/%5Cevil.test",
    "/%5C%5Cevil.test",
    "\\/\\/evil.test",
    "/\t/evil.test",
    "/\n/evil.test",
    "https://evil.test/",
    "javascript:alert(1)",
    "/\u0000/evil.test",
    "",
    null,
  ];
  it.each(evil)("never leaves the site for %j", (next) => {
    expect(safeNext(next)).toBe("/");
    expect(newGoogleTrip(next ?? "").next).toBe("/");
  });

  it("keeps a path on the site", () => {
    expect(safeNext("/school/abc?tab=team#x")).toBe("/school/abc?tab=team#x");
    expect(safeNext("/pass?code=HELTZ")).toBe("/pass?code=HELTZ");
  });
});

describe("the site links point at", () => {
  it("is the configured site, whatever the Host says", () => {
    // `appOrigin` takes no request at all: a spoofed Host cannot reach it.
    expect(appOrigin()).toBe(new URL(process.env.APP_ORIGIN!).origin);
  });

  // The invite is queued by the database with no address in it at all: the
  // email function puts its own SITE_URL in the links (owner, 2026-12-09).
  it("an invite sent through a spoofed host carries no address of it", async () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("APP_ORIGIN", "https://driverush.ke");
    vi.stubEnv("SESSION_SECRET", "s".repeat(32));
    vi.stubEnv("HONEYPOT_SECRET", "h".repeat(32));
    forgetServerEnv();
    try {
      const owner = await signInCookies("owner@heltz.test");
      const { data } = await (
        await import("../db/helpers")
      )
        .serviceClient()
        .from("schools")
        .select("id")
        .eq("slug", "heltz")
        .single();
      const schoolId = data!.id;
      const cbd = await seededBranchId("heltz", "Nairobi CBD");
      const email = `sec-host-${crypto.randomUUID().slice(0, 6)}@security.test`;
      await postSchool(
        schoolId,
        rawPost(
          `/school/${schoolId}`,
          Object.entries(
            remixFields({ intent: "add-student", email, branchId: cbd }),
          ),
          owner,
          { host: "evil.test" },
        ),
      );
      const [sent] = await queuedEmails(email);
      expect(sent, "the student was emailed").toBeDefined();
      expect(JSON.stringify(sent!.params)).not.toMatch(/evil\.test|https?:/);
      expect(sent!.html).not.toContain("evil.test");
    } finally {
      vi.unstubAllEnvs();
      forgetServerEnv();
    }
  });

  it("Paystack sends the learner back to the real site", async () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("APP_ORIGIN", "https://driverush.ke");
    vi.stubEnv("SESSION_SECRET", "s".repeat(32));
    vi.stubEnv("HONEYPOT_SECRET", "h".repeat(32));
    forgetServerEnv();
    try {
      const learner = await makeAccount("sec-host-pass");
      const cookie = await signInCookies(learner.email);
      const request = rawPost(
        "/pass",
        Object.entries(
          remixFields({ intent: "buy", plan: "learner_pass", level: "" }),
        ),
        cookie,
        { host: "evil.test" },
      );
      await run(() => passAction(routeArgs({ request, params: {} }) as never));
      const last = initialized.at(-1);
      expect(last, "a checkout started").toBeDefined();
      expect(String(last!.callback_url)).toMatch(
        /^https:\/\/driverush\.ke\/pass\/done/,
      );
    } finally {
      vi.unstubAllEnvs();
      forgetServerEnv();
    }
  });
});

describe("headers on every page", () => {
  const page = async () => {
    const response = await securityHeaders(
      { request: new Request("https://driverush.ke/") } as never,
      async () => new Response("ok"),
    );
    return (response as Response).headers;
  };

  it("refuse framing, sniffing and leaking the address", async () => {
    const headers = await page();
    expect(headers.get("X-Frame-Options")).toBe("DENY");
    expect(headers.get("X-Content-Type-Options")).toBe("nosniff");
    expect(headers.get("Referrer-Policy")).toBe(
      "strict-origin-when-cross-origin",
    );
    expect(headers.get("Strict-Transport-Security")).toMatch(/max-age=\d+/);
    expect(headers.get("Permissions-Policy")).toContain("camera=()");
    const csp =
      headers.get("Content-Security-Policy") ??
      headers.get("Content-Security-Policy-Report-Only");
    expect(csp).toContain("frame-ancestors 'none'");
    expect(csp).toContain("object-src 'none'");
  });

  it("the prerendered files carry the same headers (netlify.toml)", () => {
    const netlify = parse(
      readFileSync(join(import.meta.dirname, "../../netlify.toml"), "utf8"),
    ) as { headers?: { for: string; values: Record<string, string> }[] };
    const rule = netlify.headers?.find((h) => h.for === "/*");
    expect(rule, "a catch-all header rule").toBeDefined();
    for (const [key, value] of Object.entries(SECURITY_HEADERS)) {
      expect(rule!.values[key], key).toBe(value);
    }
  });
});

describe("no answer about a person in a shared cache", () => {
  const answer = (path: string, { cookie = "", setCookie = false } = {}) =>
    privateAnswers(
      {
        request: new Request(`https://driverush.ke${path}`, {
          headers: cookie ? { Cookie: cookie } : {},
        }),
      } as never,
      async () =>
        new Response("ok", {
          headers: {
            "Cache-Control": "public, max-age=0, s-maxage=3600",
            ...(setCookie ? { "Set-Cookie": "toast=1; Path=/" } : {}),
          },
        }),
    ) as Promise<Response>;

  it("a signed-in person's answer is private, whatever the route said", async () => {
    const res = await answer("/api/me/places.data", {
      cookie: "ph=1; sb-127-auth-token=base64-abc",
    });
    expect(res.headers.get("Cache-Control")).toBe("private, no-store");
    const chunked = await answer("/guides", {
      cookie: "sb-xyz-auth-token.0=a; sb-xyz-auth-token.1=b",
    });
    expect(chunked.headers.get("Cache-Control")).toBe("private, no-store");
  });

  it("an answer that sets a cookie, or a personal path, is private", async () => {
    expect(
      (await answer("/guides", { setCookie: true })).headers.get(
        "Cache-Control",
      ),
    ).toBe("private, no-store");
    for (const path of [
      "/api/me/places.data",
      "/pass",
      "/school/x",
      "/account/schools",
    ]) {
      expect((await answer(path)).headers.get("Cache-Control"), path).toBe(
        "private, no-store",
      );
    }
  });

  it("a guest's public page keeps its CDN caching", async () => {
    expect((await answer("/guides")).headers.get("Cache-Control")).toMatch(
      /^public/,
    );
  });

  it("a guest's public page goes in Netlify's shared cache", async () => {
    expect((await answer("/guides")).headers.get(NETLIFY_CDN_CACHE)).toBe(
      "public, max-age=0, s-maxage=3600, durable",
    );
  });

  it("a private answer never carries Netlify's CDN header", async () => {
    const signedIn = await answer("/guides", {
      cookie: "sb-127-auth-token=base64-abc",
    });
    expect(signedIn.headers.get(NETLIFY_CDN_CACHE)).toBeNull();
    expect((await answer("/pass")).headers.get(NETLIFY_CDN_CACHE)).toBeNull();
  });
});

describe("posts from another site (CSRF)", () => {
  const post = (path: string, headers: Record<string, string>) =>
    sameOriginPosts(
      {
        request: new Request(`https://driverush.ke${path}`, {
          method: "POST",
          headers,
        }),
      } as never,
      async () => new Response("done"),
    ) as Promise<Response>;

  it("turns away a post whose Origin is another site", async () => {
    for (const path of [
      "/school/x",
      "/console",
      "/pass",
      "/api/me/school-invites",
    ]) {
      const res = await post(path, { Origin: "https://evil.test" });
      expect(res.status, path).toBe(403);
    }
  });

  it("turns away a cross-site post with no Origin but Sec-Fetch-Site", async () => {
    const res = await post("/school/x", { "Sec-Fetch-Site": "cross-site" });
    expect(res.status).toBe(403);
  });

  it("lets the site's own posts through, and makes no exception", async () => {
    expect(
      (await post("/school/x", { Origin: "https://driverush.ke" })).status,
    ).toBe(200);
    expect(
      (await post("/school/x", { "Sec-Fetch-Site": "same-origin" })).status,
    ).toBe(200);
    expect(
      (await post("/api/webhooks/paystack", { Origin: "https://paystack.com" }))
        .status,
    ).toBe(403);
  });
});

describe("the developer tools' file writes", () => {
  it("are off in a production build, whatever NODE_ENV says", () => {
    vi.stubEnv("DEV", false);
    vi.stubEnv("NODE_ENV", "development");
    try {
      expect(pelicanWrites()).toBe(false);
      expect(signs3dWrites()).toBe(false);
    } finally {
      vi.unstubAllEnvs();
      forgetServerEnv();
    }
  });
});

describe("changes with no readable body", () => {
  const post = (headers: Record<string, string>, method = "POST") =>
    formBodies(
      {
        request: new Request("https://driverush.ke/sign-in", {
          method,
          headers,
        }),
      } as never,
      async () => new Response("done"),
    ) as Promise<Response>;

  it("answers 400, not a 500 from the action, for a post with no form", async () => {
    expect((await post({})).status).toBe(400);
    expect((await post({ "Content-Type": "text/plain" })).status).toBe(400);
    expect((await post({ "Content-Type": "multipart/form-data" })).status).toBe(
      400,
    );
    expect((await post({}, "DELETE")).status).toBe(400);
  });

  it("lets through what the site's forms, fetchers and fetch calls send", async () => {
    for (const type of [
      "application/x-www-form-urlencoded",
      "application/x-www-form-urlencoded;charset=UTF-8",
      "multipart/form-data; boundary=----WebKitFormBoundaryabc",
      "application/json",
    ])
      expect((await post({ "Content-Type": type })).status, type).toBe(200);
    expect(readableBody(null)).toBe(false);
  });
});
