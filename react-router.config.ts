import type { Config } from "@react-router/dev/config";
import { vercelPreset } from "@vercel/react-router/vite";

import { prerenderPaths } from "./app/lib/prerender-paths";

/**
 * React Router 8: middleware, split route modules, Vite's environment API and
 * pass-through requests are the defaults, so there are no `future` flags.
 * Loaders read `url` (the clean address), never `new URL(request.url)`: on a
 * data request the raw request keeps its `.data` suffix.
 */
export default {
  ssr: true,
  // Vercel's preset, on Vercel's build only (`VERCEL` is set there): it
  // writes `.vercel/react-router-build-result.json`, so Vercel knows each
  // route's function settings (a route's `export const config`, inherited by
  // its children) and the prerendered pages. It also puts the server in
  // `build/server/<bundle>/`, so local builds go without it and keep
  // `build/server/index.js` (`npm start`, `npm run cold-start`, the e2e).
  presets: process.env.VERCEL ? [vercelPreset()] : [],
  // Every public page that is the same for every visitor is built as a file
  // (`.html` for a visit, `.data` for a move from another page). The rest are
  // rendered on request. See `app/lib/prerender-paths.ts`.
  prerender: {
    paths: ({ getStaticPaths }) =>
      prerenderPaths(getStaticPaths(), process.cwd()),
    concurrency: 4,
  },
} satisfies Config;
