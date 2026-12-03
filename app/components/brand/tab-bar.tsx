/**
 * The phone's way around the site: four tabs fixed to the bottom of every
 * page, the current one marked. It replaces the menu button, so a learner can
 * always see where they are and get anywhere in one tap. Wide screens use the
 * links in the top bar instead. The games cover it while they are open.
 */
import { Link, useLocation } from "react-router";

import { Icon } from "~/components/brand/icon";
import {
  BookIcon,
  HomeIcon,
  type IconDef,
  RoadIcon,
  WarningIcon,
} from "~/components/brand/icons";
import { useActiveTab } from "~/components/brand/use-active-tab";
import { analytics } from "~/lib/analytics";
import { type SiteTabId, siteTabs, tabBarHidden } from "~/lib/nav";
import { linkPrefetch } from "~/lib/ui/link-prefetch";
import { cn } from "~/lib/utils";

const ICONS: Record<SiteTabId, IconDef> = {
  home: HomeIcon,
  theory: BookIcon,
  board: RoadIcon,
  signs: WarningIcon,
  guides: BookIcon,
};

export function TabBar() {
  const { pathname } = useLocation();
  const current = useActiveTab();
  if (tabBarHidden(pathname)) return null;
  return (
    <>
      {/* Holds the page clear of the bar. */}
      <div
        aria-hidden
        className="h-[calc(3.75rem+env(safe-area-inset-bottom))] md:hidden"
      />
      <nav
        aria-label="Main"
        className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-surface/95 pb-[env(safe-area-inset-bottom)] md:hidden"
      >
        <ul className="m-0 grid list-none grid-cols-4 p-0">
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
                    "relative flex h-[3.75rem] flex-col items-center justify-center gap-1 text-[11px] font-medium transition-colors outline-none focus-visible:bg-paper-2",
                    // The page you are on: its icon in a soft pill.
                    on
                      ? "text-ink [&_svg]:rounded-full [&>span]:bg-paper-2"
                      : "text-ink-3 hover:text-ink",
                  )}
                >
                  <span className="grid h-8 w-14 place-items-center rounded-full transition-colors">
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
