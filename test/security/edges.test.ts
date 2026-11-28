/**
 * Pen test: what wraps every request. Where a sign-in sends you next, which
 * site the links in emails and Paystack's return address point at, the
 * headers that stop framing and sniffing, posts from another site (CSRF),
 * missing secrets in production, and the developer tools' file writes.
 */
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

import { safeNext } from "~/lib/auth/safe-next";
import { callbackUrl as googleCallback } from "~/lib/auth/sign-in";
import { isDevWriteEnabled as signs3dWrites } from "~/lib/road-signs-3d-data.server";
import { isDevWriteEnabled as pelicanWrites } from "~/lib/road-signs-data.server";
import { appOrigin } from "~/lib/server/app-origin.server";
import { privateAnswers } from "~/lib/server/private-answers.server";
import { sameOriginPosts } from "~/lib/server/same-origin.server";
import { serverSecretProblems } from "~/lib/server/secrets.server";
import {
  SECURITY_HEADERS,
  securityHeaders,
} from "~/lib/server/security-headers.server";
import { action as passAction } from "~/routes/pass";

import vercel from "../../vercel.json";
import { seededBranchId } from "../db/helpers";
import { remixFields, routeArgs, run, signInCookies } from "../routes/harness";
import {
  makeAccount,
  postSchool,
  rawPost,
  type SentEmail,
  stubNetwork,
} from "./support";

let emails: SentEmail[] = [];
let initialized: Record<string, unknown>[] = [];

beforeAll(() => {
  ({ emails, initialized } = stubNetwork());
  process.env.VITE_PASSES = "on";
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
    expect(googleCallback("https://driverush.ke", next ?? "")).toBe(
      "https://driverush.ke/auth/callback?next=%2F",
    );
  });

  it("keeps a path on the site", () => {
    expect(safeNext("/school/abc?tab=team#x")).toBe("/school/abc?tab=team#x");
    expect(safeNext("/pass?code=HELTZ")).toBe("/pass?code=HELTZ");
  });
});

describe("the site links point at", () => {
  it("is the configured site in production, whatever the Host says", () => {
    const spoofed = new Request("http://evil.test/school/x", {
      headers: { "X-Forwarded-Host": "evil.test" },
    });
    expect(
      appOrigin(spoofed, {
        NODE_ENV: "production",
        APP_ORIGIN: "https://driverush.ke",
      }),
    ).toBe("https://driverush.ke");
    expect(
      appOrigin(spoofed, {
        NODE_ENV: "production",
        VERCEL_ENV: "preview",
        VERCEL_URL: "driverush-git-x.vercel.app",
      }),
    ).toBe("https://driverush-git-x.vercel.app");
    expect(appOrigin(spoofed, { NODE_ENV: "production" })).toBe(
      "https://driverush.ke",
    );
  });

  it("follows the request while developing", () => {
    expect(
      appOrigin(new Request("http://localhost:5730/x"), {
        NODE_ENV: "development",
      }),
    ).toBe("http://localhost:5730");
  });

  it("an invite sent through a spoofed host links to the real site", async () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("APP_ORIGIN", "https://driverush.ke");
    vi.stubEnv("SESSION_SECRET", "s".repeat(32));
    vi.stubEnv("HONEYPOT_SECRET", "h".repeat(32));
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
      const sent = emails.find((e) => e.to === email);
      expect(sent, "the student was emailed").toBeDefined();
      expect(sent!.html).not.toContain("evil.test");
      expect(sent!.html).toContain("https://driverush.ke/");
    } finally {
      vi.unstubAllEnvs();
      process.env.VITE_PASSES = "on";
    }
  });

  it("Paystack sends the learner back to the real site", async () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("APP_ORIGIN", "https://driverush.ke");
    vi.stubEnv("SESSION_SECRET", "s".repeat(32));
    vi.stubEnv("HONEYPOT_SECRET", "h".repeat(32));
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
      process.env.VITE_PASSES = "on";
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

  it("the prerendered files carry the same headers (vercel.json)", () => {
    const all =
      (
        vercel as {
          headers?: {
            source: string;
            headers: { key: string; value: string }[];
          }[];
        }
      ).headers ?? [];
    const rule = all.find((h) => h.source === "/(.*)");
    expect(rule, "a catch-all header rule").toBeDefined();
    const set = Object.fromEntries(rule!.headers.map((h) => [h.key, h.value]));
    for (const [key, value] of Object.entries(SECURITY_HEADERS)) {
      expect(set[key], key).toBe(value);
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

  it("lets the site's own posts and Paystack's webhook through", async () => {
    expect(
      (await post("/school/x", { Origin: "https://driverush.ke" })).status,
    ).toBe(200);
    expect(
      (await post("/school/x", { "Sec-Fetch-Site": "same-origin" })).status,
    ).toBe(200);
    expect(
      (await post("/api/webhooks/paystack", { Origin: "https://paystack.com" }))
        .status,
    ).toBe(200);
  });
});

describe("secrets in production", () => {
  it("names a missing session or honeypot secret once accounts are on", () => {
    expect(
      serverSecretProblems({
        NODE_ENV: "production",
        SUPABASE_URL: "https://x.supabase.co",
      }),
    ).toEqual(["SESSION_SECRET", "HONEYPOT_SECRET"]);
    expect(
      serverSecretProblems({
        NODE_ENV: "production",
        SUPABASE_URL: "https://x.supabase.co",
        SESSION_SECRET: "a".repeat(32),
        HONEYPOT_SECRET: "b".repeat(32),
      }),
    ).toEqual([]);
    expect(serverSecretProblems({ NODE_ENV: "development" })).toEqual([]);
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
      process.env.VITE_PASSES = "on";
    }
  });
});
