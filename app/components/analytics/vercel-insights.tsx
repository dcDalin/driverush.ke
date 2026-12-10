import { Analytics } from "@vercel/analytics/react";
import { computeRoute, SpeedInsights } from "@vercel/speed-insights/react";
import { useLocation, useMatches } from "react-router";

import { clientEnv } from "~/lib/env/client";
import {
  cleanEvent,
  insightsAllowedHere,
  SPEED_SAMPLE,
} from "~/lib/vercel-insights";

/**
 * Vercel's Web Analytics and Speed Insights, at the end of the root's
 * `<body>`. Rules in `lib/vercel-insights.ts`. The route is the page's
 * pattern (`/[username]`), so a person's profile is never its own page in
 * Vercel's reports.
 */
export function VercelInsights() {
  const { pathname } = useLocation();
  const params = useMatches().at(-1)?.params ?? {};
  if (!insightsAllowedHere(pathname, clientEnv().APP_ENV)) return null;
  const route = computeRoute(pathname, params as Record<string, string>);
  return (
    <>
      <Analytics
        mode="production"
        route={route}
        path={pathname}
        beforeSend={cleanEvent}
      />
      <SpeedInsights
        route={route}
        sampleRate={SPEED_SAMPLE}
        beforeSend={cleanEvent}
      />
    </>
  );
}
