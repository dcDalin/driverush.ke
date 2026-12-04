/**
 * The phone's way around the site: five tabs fixed to the bottom of every
 * page, the current one marked. It replaces the menu button, so a learner can
 * always see where they are and get anywhere in one tap. Wide screens use the
 * links in the top bar instead. Drawn by the site's chrome (`SiteFrame`), so
 * the game, theory's lessons, the dashboards and the tools, outside it, have
 * none. The trainers cover it while they are open.
 */
import { Link, useLocation } from "react-router";

import { Icon } from "~/components/brand/icon";
import {
  BookIcon,
  GridIcon,
  HomeIcon,
  type IconDef,
  RoadIcon,
  WarningIcon,
} from "~/components/brand/icons";
import { useActiveTab } from "~/components/brand/use-active-tab";
import { analytics } from "~/lib/analytics";
import { type SiteTabId, siteTabs } from "~/lib/nav";
import { linkPrefetch } from "~/lib/ui/link-prefetch";
import { cn } from "~/lib/utils";

const ICONS: Record<SiteTabId, IconDef> = {
  home: HomeIcon,
  theory: BookIcon,
  board: RoadIcon,
  signs: WarningIcon,
  guides: BookIcon,
  learn: GridIcon,
};

export function TabBar() {
  const { pathname } = useLocation();
  const current = useActiveTab();
  return (
    <>
      {/* Holds the page clear of the bar (4rem, as the bar). */}
      <div
        aria-hidden
        className="h-[calc(4rem+env(safe-area-inset-bottom))] md:hidden"
      />
      {/* Solid, so the page never shows through the labels; the current
          tab in a soft rush pill, its label bolder (owner, 2026-12-03:
          the bar looked off). */}
      <nav
        aria-label="Main"
        className="dr-vt-tab-bar fixed inset-x-0 bottom-0 z-30 border-t border-line bg-surface pb-[env(safe-area-inset-bottom)] shadow-[0_-6px_16px_-12px_rgb(0_0_0/0.25)] md:hidden"
      >
        <ul className="m-0 grid list-none grid-cols-5 p-0">
          {siteTabs().map((tab) => {
            const on = tab.id === current;
            return (
              <li key={tab.id}>
                <Link
                  prefetch={linkPrefetch()}
                  to={tab.href}
                  aria-current={on ? "page" : undefined}
                  onClick={() =>
                    analytics.navTabClicked({ tab: tab.id, from: pathname })
                  }
                  className={cn(
                    "group flex h-16 flex-col items-center justify-center gap-1 text-[11.5px] leading-none transition-colors outline-none",
                    on
                      ? "font-semibold text-ink"
                      : "font-medium text-ink-3 hover:text-ink",
                  )}
                >
                  <span
                    className={cn(
                      "grid h-8 w-14 place-items-center rounded-full transition-colors",
                      "group-focus-visible:outline-2 group-focus-visible:outline-rush",
                      on ? "bg-rush-soft text-rush" : "group-hover:bg-paper-2",
                    )}
                  >
                    <Icon icon={ICONS[tab.id]} size={22} />
                  </span>
                  {tab.label}
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
    </>
  );
}
