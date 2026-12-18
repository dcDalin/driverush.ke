/**
 * live.driverush.ke (docs/live/): one Worker that serves the app's files
 * (React Router in data mode, built by Vite) and answers /api/*. Later it
 * holds the class rooms (Durable Objects) and the recordings (R2).
 * Cloudflare's typed config (`cf/config`), read by the Vite plugin, `cf
 * workers types` (`.cloudflare/types`) and `cf deploy`, which Cloudflare's
 * Workers Builds runs on every push to `main` (`docs/live/operations.md`).
 */
import { bindings, defineConfig } from "cf/config";

import * as entrypoint from "./worker/index.ts" with { type: "cf-worker" };

export default defineConfig((ctx) => ({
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
      // The Worker answers its own addresses before the files are looked at.
      runWorkerFirst: ["/api/*"],
    },
    observability: { enabled: true },
    env: {
      // The app's files, for anything else that reaches the Worker.
      ASSETS: bindings.assets(),
      APP_ENV: bindings.text(
        ctx.mode === "production" ? "production" : "development",
      ),
    },
  },
}));
