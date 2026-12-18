/**
 * The live app's Worker (docs/live/architecture.md). The app is a single
 * page: its files are Workers static assets, and every address that is not
 * a file falls back to index.html (cloudflare.config.ts). Cloudflare sends
 * only /api/* here first; anything else that reaches the Worker (React
 * Router asks for `/` to write index.html at build) goes to the files. A
 * hello world for now: one health check the page calls.
 */
export type Health = {
  ok: true;
  app: "driverush-live";
  env: string;
  colo: string | null;
  at: string;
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

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === "/api/health") {
      return Response.json(health(env, request), {
        headers: { "Cache-Control": "no-store" },
      });
    }
    if (url.pathname.startsWith("/api/")) {
      return Response.json({ error: "not_found" }, { status: 404 });
    }
    return env.ASSETS.fetch(request);
  },
} satisfies ExportedHandler<Env>;
