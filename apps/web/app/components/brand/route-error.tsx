/**
 * The site's error page body: a page that isn't there ("Road closed") or one
 * that broke. Drawn inside the site's chrome (`SiteFrame`) by the root's
 * boundary and the site layout's. A real page this build could not find
 * after a move, or a page from an older build, is loaded whole instead of
 * called missing (`shouldLoadWhole`). A move cut short by a lost connection
 * says so and offers "Try again". Only a real break (not a missing page, not
 * a dropped connection) is reported to PostHog.
 */
import { TrafficLoader } from "@workspace/ui/components/brand/traffic-loader";
import { Button } from "@workspace/ui/components/ui/button";
import * as React from "react";
import { isRouteErrorResponse, Link } from "react-router";

import { analytics, reportError } from "~/lib/analytics";
import {
  isConnectionError,
  loadWhole,
  shouldLoadWhole,
} from "~/lib/fresh-build";
import { SITE } from "~/lib/site";

/**
 * The error page's picture. Its own chunk: the scenes and their sign art are
 * only needed when something has gone wrong, not on every page.
 */
const RoadClosedArt = React.lazy(() =>
  import("~/components/brand/art/scenes").then(
    ({ RoadClosedScene, ScenePlate }) => ({
      default: () => (
        <ScenePlate>
          <RoadClosedScene title="A road barrier with a number plate reading KDR 404" />
        </ScenePlate>
      ),
    }),
  ),
);

export function RouteError({ error }: { error: unknown }) {
  const reloading = React.useMemo(() => shouldLoadWhole(error), [error]);
  const offline = isConnectionError(error);
  React.useEffect(() => {
    if (reloading) {
      loadWhole();
      return;
    }
    if (offline) {
      analytics.navigationOffline({ path: window.location.pathname });
      return;
    }
    // A page that isn't there, or a change refused, is an answer, not a break.
    if (isRouteErrorResponse(error) && error.status < 500) return;
    reportError(error);
  }, [error, reloading, offline]);

  if (reloading) {
    return (
      <main className="grid min-h-[60vh] place-items-center">
        <TrafficLoader size="md" aria-label="Loading the page" />
      </main>
    );
  }

  let message = "Oops!";
  let details = "An unexpected error occurred.";
  let stack: string | undefined;

  if (offline) {
    message = "No connection.";
    details =
      "That page didn't load: the connection dropped on the way. Check your data or Wi-Fi and try again.";
  } else if (isRouteErrorResponse(error)) {
    message = error.status === 404 ? "Road closed." : "Something broke.";
    details =
      error.status === 404
        ? "There is no page at this address. The board and the signs are still open."
        : error.statusText || details;
  } else if (import.meta.env.DEV && error && error instanceof Error) {
    details = error.message;
    stack = error.stack;
  }

  return (
    <main className="mx-auto grid w-full max-w-xl gap-6 px-5 pt-12 pb-16 text-ink">
      {/* Read by the tab and by Google Analytics' page title report. */}
      <title>{`${
        offline
          ? "No connection"
          : isRouteErrorResponse(error) && error.status === 404
            ? "Page not found"
            : "Something went wrong"
      } · ${SITE.name}`}</title>
      {/* The "KDR 404" barrier is for a missing or broken page, not a
          dropped connection. */}
      {!offline && (
        <React.Suspense fallback={null}>
          <RoadClosedArt />
        </React.Suspense>
      )}
      <div className="grid gap-3">
        <h1 className="m-0 font-display text-[clamp(30px,7vw,48px)] leading-[0.95] font-semibold tracking-tighter">
          {message}
        </h1>
        <p className="m-0 font-serif text-lg leading-snug text-ink-2">
          {details}
        </p>
        {offline ? (
          <Button
            type="button"
            variant="rush"
            size="lg"
            className="mt-2 w-fit"
            onClick={() => window.location.reload()}
          >
            Try again
          </Button>
        ) : (
          <Button variant="rush" size="lg" asChild className="mt-2 w-fit">
            <Link to="/model-town-board">Go to the Model Town Board</Link>
          </Button>
        )}
      </div>
      {stack && (
        <pre className="w-full overflow-x-auto rounded-lg border border-line bg-paper-3 p-4 text-xs">
          <code>{stack}</code>
        </pre>
      )}
    </main>
  );
}
