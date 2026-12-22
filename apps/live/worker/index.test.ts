import { describe, expect, it } from "vitest";

import worker, { contentSecurityPolicy, withSettings } from "./index";

const PAGE =
  "<!doctype html><html><head><title>x</title></head><body></body></html>";

function envFor(
  appEnv: "development" | "production",
  files: Record<string, Response> = {},
): Env {
  return {
    APP_ENV: appEnv,
    MAIN_ORIGIN: "https://driverush.ke",
    SUPABASE_URL: "https://abc.supabase.co",
    SUPABASE_PUBLISHABLE_KEY: "sb_publishable_test",
    ASSETS: {
      fetch: async (request: Request) => {
        const path = new URL(request.url).pathname;
        return (
          files[path]?.clone() ??
          new Response(PAGE, {
            headers: { "Content-Type": "text/html; charset=utf-8" },
          })
        );
      },
    } as unknown as Fetcher,
  } as Env;
}

const call = (path: string, env: Env, init?: RequestInit) =>
  worker.fetch(
    new Request(`https://live.driverush.ke${path}`, init) as Parameters<
      typeof worker.fetch
    >[0],
    env,
  );

describe("the live Worker's API", () => {
  const env = envFor("production");

  it("answers its health check, never cached", async () => {
    const response = await call("/api/health", env);
    expect(response.status).toBe(200);
    expect(response.headers.get("Cache-Control")).toBe("no-store");
    expect(await response.json()).toMatchObject({
      ok: true,
      app: "driverush-live",
      env: "production",
    });
  });

  it("answers the browser's settings and nothing secret", async () => {
    const body = await (await call("/api/env", env)).json();
    expect(body).toEqual({
      APP_ENV: "production",
      MAIN_ORIGIN: "https://driverush.ke",
      SUPABASE_URL: "https://abc.supabase.co",
      SUPABASE_PUBLISHABLE_KEY: "sb_publishable_test",
    });
  });

  it("reads only: a post is 405", async () => {
    const response = await call("/api/health", env, { method: "POST" });
    expect(response.status).toBe(405);
    expect(response.headers.get("Allow")).toBe("GET, HEAD");
  });

  it("answers an unknown API address, and /api itself, with 404", async () => {
    expect((await call("/api/nope", env)).status).toBe(404);
    expect((await call("/api", env)).status).toBe(404);
  });
});

describe("the live Worker's pages and files", () => {
  const script = new Response("console.log(1)", {
    headers: { "Content-Type": "text/javascript" },
  });
  const env = envFor("production", { "/assets/app-abc.js": script });

  it("writes the settings into the page, with a nonce its policy allows", async () => {
    const response = await call("/c/abc", env);
    const html = await response.text();
    const nonce = /nonce="([^"]+)"/.exec(html)?.[1];
    expect(nonce).toBeTruthy();
    expect(html).toContain('window.ENV={"APP_ENV":"production"');
    expect(response.headers.get("Content-Security-Policy")).toContain(
      `'nonce-${nonce}'`,
    );
    expect(response.headers.get("Cache-Control")).toBe("no-cache");
    expect(response.headers.get("X-Frame-Options")).toBe("DENY");
  });

  it("leaves the policy off in development (Vite's own scripts)", async () => {
    const response = await call("/", envFor("development"));
    expect(response.headers.get("Content-Security-Policy")).toBeNull();
  });

  it("answers a missing file with 404, not the app's page", async () => {
    const response = await call("/assets/gone-123.js", env);
    expect(response.status).toBe(404);
    expect(await response.text()).toBe("Not found");
  });

  it("keeps the built files for a year", async () => {
    const response = await call("/assets/app-abc.js", env);
    expect(response.headers.get("Cache-Control")).toBe(
      "public, max-age=31536000, immutable",
    );
    expect(response.headers.get("X-Content-Type-Options")).toBe("nosniff");
  });
});

describe("withSettings and the policy", () => {
  it("escapes the settings so they cannot close the script", () => {
    const env = {
      ...envFor("production"),
      MAIN_ORIGIN: "https://x.test/</script>",
    } as Env;
    expect(withSettings("<head></head>", env, "n")).not.toContain(
      "</script></script>",
    );
  });

  it("lets the page reach its Supabase project and nothing else", () => {
    const policy = contentSecurityPolicy(envFor("production"), "n");
    expect(policy).toContain(
      "connect-src 'self' https://abc.supabase.co wss://abc.supabase.co",
    );
    expect(policy).toContain("frame-ancestors 'none'");
  });

  it("lets the board decode its cars and run its physics (WebAssembly), never eval", () => {
    const policy = contentSecurityPolicy(envFor("production"), "n");
    const script = policy.split("; ").find((d) => d.startsWith("script-src"));
    expect(script).toContain("'wasm-unsafe-eval'");
    expect(script).not.toContain("'unsafe-eval'");
  });
});
