/**
 * PostHog browser client — one start, one accessor.
 *
 * Started from `entry.client.tsx` at the same moment as the page, but never
 * in its way (owner, 2026-11-28): posthog-js (about 75 KB compressed) is
 * fetched by a dynamic import while React hydrates, instead of every page
 * waiting for it before it can start. Autocapture, replay, the first
 * pageview and exception capture begin when it arrives, a moment after the
 * page. Anything the app sends before then waits in a queue
 * ({@link withPostHog}) and goes out once it is up, with the time it
 * happened. A missing PostHog config is never allowed to break the app.
 *
 * Its settings are the page's (`window.ENV`, `app/lib/env/client.ts`):
 * POSTHOG_PROJECT_TOKEN and POSTHOG_HOST, required everywhere. The test
 * environment (CI, the end-to-end servers) never sends.
 */
import type { PostHog } from "posthog-js";

import { clientEnv } from "~/lib/env/client";

import { isForeignException } from "./foreign-errors";
import { isLeaving } from "./fresh-build";
import { pageMetaForPath } from "./page-meta";

/**
 * Routes that exist for us, not for learners: the internal authoring tools.
 * Their traffic would otherwise inflate every top-of-funnel number we look at.
 */
const INTERNAL_PATH_RE = /^\/tools(\/|$)/;

const APP_VERSION: string = import.meta.env.VITE_APP_VERSION ?? "dev";

let client: PostHog | undefined;
let starting: Promise<PostHog | undefined> | undefined;
/** Calls made before the client arrived, run in order once it has. */
const waiting: ((posthog: PostHog) => void)[] = [];

/**
 * Starts loading and initialising the browser client, once. Resolves to the
 * client, or `undefined` when PostHog isn't configured, fails to load (an ad
 * blocker), or this is the server. Never awaited before hydration.
 */
export function startPostHog(): Promise<PostHog | undefined> {
  if (typeof window === "undefined") return Promise.resolve(undefined);
  starting ??= load().catch((error: unknown) => {
    // Blocked or offline: the app carries on without analytics. In
    // development a missing setting is said out loud.
    if (import.meta.env.DEV) console.error(error);
    waiting.length = 0;
    return undefined;
  });
  return starting;
}

/**
 * Runs `run` with the client: now if it is up, else once it has loaded.
 * Dropped when PostHog is off or never loads.
 */
export function withPostHog(run: (posthog: PostHog) => void) {
  if (client) {
    run(client);
    return;
  }
  if (typeof window === "undefined") return;
  waiting.push(run);
  void startPostHog();
}

async function load(): Promise<PostHog | undefined> {
  const env = clientEnv();
  // Tests (CI, the end-to-end servers) never send.
  if (env.APP_ENV === "test") {
    waiting.length = 0;
    return undefined;
  }
  const TOKEN = env.POSTHOG_PROJECT_TOKEN;
  const HOST = env.POSTHOG_HOST;

  const { default: posthog } = await import("posthog-js");
  posthog.init(TOKEN, {
    // Straight to PostHog everywhere (owner, 2026-12-10: "record to
    // posthog, skip vercel"). The old `/ingest` proxy made every event,
    // flag and replay chunk a Vercel request, a big share of the free plan's
    // million; ad blockers that block posthog.com now drop some visits.
    // `ui_host` keeps the toolbar and replay links pointing at PostHog.
    api_host: HOST,
    ui_host: HOST.replace(".i.posthog.com", ".posthog.com"),
    // Pins the SDK's default behaviours (SPA pageviews via history_change,
    // strict replay minimum duration, head script injection so SSR hydration
    // stays clean). Bumping this date changes defaults — do it deliberately.
    defaults: "2026-01-30",
    // Most traffic here is SEO drive-by that never touches a lesson, and
    // person-profile events cost several times what anonymous ones do. So:
    // stay anonymous by default, and let `use-learner-analytics.ts` create a
    // profile (via `setPersonProperties`) the moment someone shows real
    // learner intent. Retention and cohorts still work for everyone who
    // matters, without paying for bounces.
    person_profiles: "identified_only",
    // Error tracking for uncaught errors + unhandled rejections, from
    // production only (owner, 2026-12-09): a dev server's half-saved files
    // and hot reloads filled the issue list and the Discord alerts. The error
    // boundaries report render errors through `reportError`, the same way.
    capture_exceptions: env.APP_ENV === "production",
    capture_dead_clicks: true,
    enable_heatmaps: true,
    capture_performance: { web_vitals: true },
    // Replay and surveys wait for a signed-in learner
    // (`analytics-identity.ts` starts them after `identify`): most visits
    // are signed-out readers of public pages, and the recorder and surveys
    // were 130 KB of script and main-thread work on every one of them
    // (Lighthouse, 2026-12-13). The project's replay sampling still applies.
    disable_session_recording: true,
    disable_surveys: true,
    session_recording: {
      // Learners type free text into practice inputs; mask by default and
      // opt individual nodes out with `data-ph-mask` if anything slips.
      maskAllInputs: true,
      maskTextSelector: "[data-ph-mask]",
      // No 3D in replays (owner, 2026-12-09): reading a WebGL canvas twice a
      // second made the board keep its drawing buffer and stalled the GPU on
      // every snapshot, worst on big screens. A replay shows the page around
      // an empty box; `frames_measured` and `board_*` events say how it ran.
      captureCanvas: { recordCanvas: false },
    },
    debug: import.meta.env.DEV,
    before_send: (event) => {
      if (!event) return event;
      const path =
        typeof window !== "undefined" ? window.location.pathname : "/";
      // Drop internal-tool traffic entirely rather than filtering it in every
      // insight later.
      if (INTERNAL_PATH_RE.test(path)) return null;
      // The page is reloading onto a newer build (`fresh-build.ts`): what
      // breaks on the way out is the old build's, and already fixed.
      if (event.event === "$exception" && isLeaving()) return null;
      // Thrown by a script an app's in-app browser or an extension put in
      // the page (`foreign-errors.ts`): not ours, and nothing broke.
      if (event.event === "$exception" && isForeignException(event.properties))
        return null;
      // The page's type ("Sign page", "Board game") on every event, as GA
      // has it, so content can be compared with content. Worked out from the
      // path, because PostHog sends a page view before React draws the page.
      const meta = pageMetaForPath(path);
      event.properties = { ...event.properties, ...meta };
      return event;
    },
    loaded: (ph) => {
      ph.register({
        // Stamped on every event, so one `app_env = production` filter
        // leaves out local and staging traffic.
        app_env: clientEnv().APP_ENV,
        // The commit this build came from (see `vite.config.ts`), so a spike
        // in errors or a drop in a funnel can be tied to the deploy.
        app_version: APP_VERSION,
        display_mode: displayMode(),
        ...connection(),
      });
    },
  });

  client = posthog;
  for (const run of waiting.splice(0)) run(posthog);
  return client;
}

/**
 * Reports an error an error boundary caught, to PostHog's error tracking.
 * Production only, like `capture_exceptions`: in development the error is
 * already on screen and in the console.
 */
export function reportError(error: unknown) {
  if (typeof window === "undefined") return;
  if (clientEnv().APP_ENV !== "production") return;
  withPostHog((posthog) => posthog.captureException(error));
}

/** The client if it has loaded, else `undefined`. Prefer {@link withPostHog}. */
export function getPostHog(): PostHog | undefined {
  return client;
}

/**
 * Opened from the home screen (`standalone`) or in a browser tab (`browser`),
 * stamped on every event so installed learners can be compared with the rest.
 */
function displayMode(): "standalone" | "browser" {
  const standalone =
    window.matchMedia("(display-mode: standalone)").matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true;
  return standalone ? "standalone" : "browser";
}

/**
 * How good this learner's connection is, as the browser judges it (`4g`,
 * `3g`, `2g`, `slow-2g`), and whether they asked for data saving. Most of
 * Kenya is on mobile data, so this splits the numbers by what really slows
 * the board down. Safari doesn't say: `unknown`.
 */
function connection(): { connection: string; save_data: boolean } {
  const info = (
    navigator as Navigator & {
      connection?: { effectiveType?: string; saveData?: boolean };
    }
  ).connection;
  return {
    connection: info?.effectiveType ?? "unknown",
    save_data: info?.saveData === true,
  };
}
