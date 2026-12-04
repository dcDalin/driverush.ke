/**
 * The site's frame, around every page that is not a dashboard, the game or a
 * tool: the top bar, the footer and the phone's tab bar (`SiteFrame`), drawn
 * once and kept while its pages change. Only the page in the outlet fades
 * (`PageTransition`). A page sits outside this layout in `routes.ts` to go
 * without the site's chrome; a group under it turns the footer off with
 * `handle: { footer: false }` (`SiteHandle`).
 */
import { Outlet, useMatches } from "react-router";

import { PageTransition } from "~/components/brand/page-transition";
import { RouteError } from "~/components/brand/route-error";
import { SiteFrame } from "~/components/brand/site-frame";
import type { SiteHandle } from "~/lib/nav";

import type { Route } from "./+types/site-layout";

function useFooter() {
  return !useMatches().some(
    (match) => (match.handle as SiteHandle | undefined)?.footer === false,
  );
}

export default function SiteLayout() {
  return (
    <SiteFrame footer={useFooter()}>
      <PageTransition>
        <Outlet />
      </PageTransition>
    </SiteFrame>
  );
}

/** A page that broke, still inside the site's chrome. */
export function ErrorBoundary({ error }: Route.ErrorBoundaryProps) {
  return (
    <SiteFrame footer={useFooter()}>
      <RouteError error={error} />
    </SiteFrame>
  );
}
