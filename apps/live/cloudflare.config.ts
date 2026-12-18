/**
 * live.driverush.ke (docs/live/): one Worker that serves the app's files
 * (React Router in data mode, built by Vite) and answers /api/*. Later it
 * holds the class rooms (Durable Objects) and the recordings (R2).
 * Cloudflare's typed config (`cf/config`), read by the Vite plugin, `cf
 * workers types` (`.cloudflare/types`) and `cf deploy`, which Cloudflare's
 * Workers Builds runs on every push to `main` (`docs/live/operations.md`).
 */
import { type AppEnv, MAIN_ORIGINS } from "@workspace/session";
import { bindings, defineConfig } from "cf/config";

import * as entrypoint from "./worker/index.ts" with { type: "cf-worker" };

/**
 * The Supabase project each mode talks to. Both values are public by design
 * (the main site's pages carry them too; row level security protects the
 * data): production's project, and the local stack's fixed development key.
 */
const LOCAL_SUPABASE = {
  url: "http://127.0.0.1:54721",
  publishableKey: "sb_publishable_ACJWlzQHlZjBrEguHvfOxg_3BJgxAaH",
};
const SUPABASE: Record<AppEnv, { url: string; publishableKey: string }> = {
  production: {
    url: "https://uknkeasnhufgbpmxpcss.supabase.co",
    publishableKey: "sb_publishable_WCEd8oVLkt_poIme8KlCgA_FGx8g6XR",
  },
  development: LOCAL_SUPABASE,
  test: LOCAL_SUPABASE,
};

export default defineConfig((ctx) => {
  const appEnv: AppEnv =
    ctx.mode === "production" ? "production" : "development";
  return {
    worker: {
      name: "driverush-live",
      compatibilityDate: "2026-12-01",
      compatibilityFlags: ["nodejs_compat"],
      // Its one address. driverush.ke's DNS is on Cloudflare, so a deploy
      // makes the record and the certificate itself; no workers.dev address
      // and no preview addresses beside it.
      domains: ["live.driverush.ke"],
      workersDev: false,
      previewUrls: false,
      entrypoint,
      assets: {
        // Every address that is not a file is the app's (client-side routes).
        notFoundHandling: "single-page-application",
        // Everything reaches the Worker first: it answers /api/*, writes the
        // browser's settings into the page and sets the headers
        // (worker/index.ts).
        runWorkerFirst: true,
      },
      observability: { enabled: true },
      env: {
        // The app's files, for anything else that reaches the Worker.
        ASSETS: bindings.assets(),
        APP_ENV: bindings.text(appEnv),
        // driverush.ke, where people sign in (@workspace/session).
        MAIN_ORIGIN: bindings.text(MAIN_ORIGINS[appEnv]),
        SUPABASE_URL: bindings.text(SUPABASE[appEnv].url),
        SUPABASE_PUBLISHABLE_KEY: bindings.text(
          SUPABASE[appEnv].publishableKey,
        ),
      },
    },
  };
});
