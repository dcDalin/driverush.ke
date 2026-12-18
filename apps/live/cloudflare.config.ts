/**
 * live.driverush.ke (docs/live/): one Worker that serves the app's files
 * (React Router in SPA mode, built to build/client) and answers /api/*.
 * Later it holds the class rooms (Durable Objects) and the recordings (R2).
 * Cloudflare's typed config (`cf/config`), read by the Vite plugin, `cf
 * workers types` (worker-configuration.d.ts) and `cf deploy`.
 */
import { bindings, defineConfig } from "cf/config";

import * as entrypoint from "./worker/index.ts" with { type: "cf-worker" };

export default defineConfig((ctx) => ({
  worker: {
    name: "driverush-live",
    compatibilityDate: "2026-12-01",
    compatibilityFlags: ["nodejs_compat"],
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
