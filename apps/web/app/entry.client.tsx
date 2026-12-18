/**
 * Client entry. React Router ships a default version of this file; we own it
 * to start PostHog at the same moment as the page: posthog-js is fetched by a
 * dynamic import while React hydrates, so the page never waits for it
 * (owner, 2026-11-28). Autocapture, replay, the first pageview and exception
 * capture begin when it arrives; app events sent before then wait in a queue
 * (`withPostHog`, `lib/posthog.ts`). A missing token or a blocked request
 * means no analytics, never a blank page. It also reloads the page onto the
 * new build when a part split off into its own file is gone after a deploy
 * (`reloadOnMissingCode`, `lib/fresh-build.ts`), and gives old phones'
 * browsers the few newer built-ins the app uses (`lib/polyfills.ts`). React
 * hydrates once the page's MDX body is loaded (`loadBodiesFor`,
 * `lib/mdx-bodies.tsx`; the route modules ran before this file), so the body
 * never vanishes for a frame, waiting at most 3 s for it.
 */
// First of all: built-ins old phones' browsers lack (`lib/polyfills.ts`),
// before any other module of the page runs.
import "~/lib/polyfills";

import { startTransition, StrictMode } from "react";
import { hydrateRoot } from "react-dom/client";
import { HydratedRouter } from "react-router/dom";

import { reloadOnMissingCode } from "~/lib/fresh-build";
import { loadBodiesFor } from "~/lib/mdx-bodies";
import { startPostHog } from "~/lib/posthog";

reloadOnMissingCode();
void startPostHog();

void Promise.race([
  loadBodiesFor(window.location.pathname),
  new Promise((resolve) => setTimeout(resolve, 3000)),
]).then(() => {
  startTransition(() => {
    hydrateRoot(
      document,
      <StrictMode>
        <HydratedRouter />
      </StrictMode>,
    );
  });
});
