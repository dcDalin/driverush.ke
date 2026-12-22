/**
 * The live app's Worker (docs/live/architecture.md). The app is a single
 * page: its files are Workers static assets, and every address that is not
 * a file falls back to index.html (cloudflare.config.ts). Every request
 * comes here first (`runWorkerFirst`), so the Worker can:
 *
 * - answer `/api/*`: the health check and the browser's settings;
 * - write the browser's settings into the page (`window.ENV`) with a nonce
 *   the page's Content-Security-Policy allows;
 * - answer a missing file with 404 instead of the app's page (a phone on an
 *   old build asking for a script that is gone gets an error it understands);
 * - set the security headers (docs/live/operations.md) and the caching:
 *   the built files, whose names change with every build, for a year; the
 *   page itself, never without asking.
 */

export type Health = {
  ok: true;
  app: "driverush-live";
  env: string;
  colo: string | null;
  at: string;
};

/** The settings the browser may see (`app/lib/env.ts`). */
export type BrowserEnv = {
  APP_ENV: string;
  MAIN_ORIGIN: string;
  SUPABASE_URL: string;
  SUPABASE_PUBLISHABLE_KEY: string;
};

export function health(env: Env, request: Request): Health {
  const cf = (request as { cf?: { colo?: string } }).cf;
  return {
    ok: true,
    app: "driverush-live",
    env: env.APP_ENV,
    colo: cf?.colo ?? null,
    at: new Date().toISOString(),
  };
}

export function browserEnv(env: Env): BrowserEnv {
  return {
    APP_ENV: env.APP_ENV,
    MAIN_ORIGIN: env.MAIN_ORIGIN,
    SUPABASE_URL: env.SUPABASE_URL,
    SUPABASE_PUBLISHABLE_KEY: env.SUPABASE_PUBLISHABLE_KEY,
  };
}

/** The page's Content-Security-Policy, with this answer's nonce. */
export function contentSecurityPolicy(env: Env, nonce: string) {
  const supabase = new URL(env.SUPABASE_URL);
  const realtime = `${supabase.protocol === "https:" ? "wss" : "ws"}://${supabase.host}`;
  return [
    "default-src 'self'",
    // 'wasm-unsafe-eval': the board's cars are compressed and decoded by
    // WebAssembly (meshopt), and its physics (Rapier) is WebAssembly too;
    // it allows WebAssembly only, never eval.
    `script-src 'self' 'nonce-${nonce}' 'wasm-unsafe-eval'`,
    "style-src 'self' 'unsafe-inline'",
    `img-src 'self' data: blob: ${supabase.origin}`,
    "font-src 'self'",
    `connect-src 'self' ${supabase.origin} ${realtime}`,
    "media-src 'self' blob:",
    "worker-src 'self' blob:",
    "frame-ancestors 'none'",
    "base-uri 'self'",
    "form-action 'self'",
  ].join("; ");
}

const SECURITY_HEADERS: Record<string, string> = {
  "X-Content-Type-Options": "nosniff",
  "X-Frame-Options": "DENY",
  "Referrer-Policy": "strict-origin-when-cross-origin",
  "Strict-Transport-Security": "max-age=31536000; includeSubDomains",
  "Permissions-Policy":
    "camera=(self), microphone=(self), display-capture=(self), screen-wake-lock=(self), geolocation=(), payment=(), usb=()",
};

const API_HEADERS = {
  "Cache-Control": "no-store",
  ...SECURITY_HEADERS,
};

function json(body: unknown, init: ResponseInit = {}) {
  return Response.json(body, {
    ...init,
    headers: { ...API_HEADERS, ...init.headers },
  });
}

function api(request: Request, env: Env, url: URL): Response {
  const read = request.method === "GET" || request.method === "HEAD";
  const route =
    url.pathname === "/api/health"
      ? () => health(env, request)
      : url.pathname === "/api/env"
        ? () => browserEnv(env)
        : null;
  if (!route) return json({ error: "not_found" }, { status: 404 });
  if (!read) {
    return json(
      { error: "method_not_allowed" },
      { status: 405, headers: { Allow: "GET, HEAD" } },
    );
  }
  return json(route());
}

/** An address that names a file (`/assets/x.js`, `/robots.txt`). */
const FILE = /\/[^/]+\.[a-z0-9]+$/i;

function nonce() {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  return btoa(String.fromCharCode(...bytes));
}

/** `index.html` with the browser's settings first in `<head>`. */
export function withSettings(html: string, env: Env, scriptNonce: string) {
  const settings = JSON.stringify(browserEnv(env)).replace(/</g, "\\u003c");
  const script = `<script nonce="${scriptNonce}">window.ENV=${settings};</script>`;
  return html.replace("<head>", `<head>${script}`);
}

async function file(request: Request, env: Env, url: URL): Promise<Response> {
  const answer = await env.ASSETS.fetch(request);
  const isPage = (answer.headers.get("Content-Type") ?? "").includes(
    "text/html",
  );
  if (isPage && FILE.test(url.pathname) && !url.pathname.endsWith(".html")) {
    return new Response("Not found", {
      status: 404,
      headers: {
        "Content-Type": "text/plain; charset=utf-8",
        "Cache-Control": "no-store",
        ...SECURITY_HEADERS,
      },
    });
  }
  const headers = new Headers(answer.headers);
  for (const [name, value] of Object.entries(SECURITY_HEADERS)) {
    headers.set(name, value);
  }
  if (!isPage) {
    if (url.pathname.startsWith("/assets/") && answer.ok) {
      headers.set("Cache-Control", "public, max-age=31536000, immutable");
    }
    return new Response(answer.body, { status: answer.status, headers });
  }
  const scriptNonce = nonce();
  // Vite's dev server adds inline scripts of its own (React Refresh), so the
  // policy is the deployed site's only.
  if (env.APP_ENV !== "development") {
    headers.set(
      "Content-Security-Policy",
      contentSecurityPolicy(env, scriptNonce),
    );
  }
  headers.set("Cache-Control", "no-cache");
  headers.delete("Content-Length");
  headers.delete("ETag");
  const html = withSettings(await answer.text(), env, scriptNonce);
  return new Response(request.method === "HEAD" ? null : html, {
    status: answer.status,
    headers,
  });
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === "/api" || url.pathname.startsWith("/api/")) {
      return api(request, env, url);
    }
    return file(request, env, url);
  },
} satisfies ExportedHandler<Env>;
