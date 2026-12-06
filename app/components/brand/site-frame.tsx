/**
 * The site's chrome around a page: the top bar, the page, the footer and the
 * phone's tab bar. Drawn once by the site's layout route
 * (`routes/layouts/site-layout.tsx`), so the bars stay mounted while its pages
 * change; also by the error pages and the dashboards' signed-out states, so
 * every page outside a dashboard has the same way around. A page never draws
 * `SiteNav` or `SiteFooter` itself.
 */
import type * as React from "react";

import { SiteFooter } from "~/components/brand/site-footer";
import { SiteNav } from "~/components/brand/site-nav";
import { TabBar } from "~/components/brand/tab-bar";
import { OfferBanner } from "~/components/pass/offer-banner";

export function SiteFrame({
  children,
  footer = true,
}: {
  children: React.ReactNode;
  /** Off on pages about one person (the pass, their schools). */
  footer?: boolean;
}) {
  return (
    <>
      <SiteNav />
      {/* The su's live offer on the month pass (owner, 2026-12-06). */}
      <OfferBanner />
      {children}
      {footer && <SiteFooter />}
      <TabBar />
    </>
  );
}
