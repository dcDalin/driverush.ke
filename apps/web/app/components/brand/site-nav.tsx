/**
 * Shared top bar. On a phone it is the brand (`NavBrand`: the DriveRush
 * logo, the learner's school's logo, or their pass switcher) and the
 * account button (sign in, or the learner's initial), with the streak
 * chip and the bell once signed in: the
 * tab bar at the bottom does the moving around (`tab-bar.tsx`). On a wide
 * screen it carries the same four places as links, and one button that starts
 * the board course or carries on with it (the course learners and schools
 * value most; owner, 2026-12-03). On a tablet (`md` to `lg`) the links are
 * the tab bar's icons alone and the account button its picture alone, so
 * the bar fits without crowding.
 */
import { Icon } from "@workspace/ui/components/icons/icon";
import { ArrowRightIcon } from "@workspace/ui/components/icons/icons";
import { Button } from "@workspace/ui/components/ui/button";
import { Link } from "react-router";

import { AccountButton } from "~/components/account/account-button";
import { CourseLabel } from "~/components/board/course-label";
import { useCourseStart } from "~/components/board/use-course-start";
import { AppBar, AppBarLink } from "~/components/brand/app-bar";
import { NavBrand } from "~/components/brand/nav-brand";
import { SITE_TAB_ICONS } from "~/components/brand/site-tab-icons";
import { useActiveTab } from "~/components/brand/use-active-tab";
import { useTheoryStart } from "~/components/lesson/use-theory-start";
import { NotificationBell } from "~/components/notifications/notification-bell";
import { StreakChip } from "~/components/streak/streak-chip";
import { siteTabs } from "~/lib/nav";
import { linkPrefetch } from "~/lib/ui/link-prefetch";

/**
 * The top bar's button says which course it goes on with, in one shape for
 * both ("Theory: next lesson", "Board: level 5"): it sits on the Board and
 * Signs pages too, where "Next lesson" alone says nothing about which.
 */
function theoryWords(label: string): string {
  if (label === "Start lesson 1") return "Theory: lesson 1";
  if (label === "Continue the lesson") return "Theory: continue";
  if (label === "Next lesson") return "Theory: next lesson";
  if (label === "Take the road test") return "Theory: road test";
  return "Theory course";
}

function boardWords(label: string): string {
  if (label === "Take the mock test") return "Board: mock test";
  const level = /level (\d+)/i.exec(label)?.[1];
  return level ? `Board: level ${level}` : "Board course";
}

export function SiteNav() {
  const current = useActiveTab();
  const board = useCourseStart();
  const theory = useTheoryStart();
  // The one button is the board (owner, 2026-12-03: the board first, then
  // the signs, then theory), unless theory is the only course a learner
  // has started: then it is their next lesson.
  const lead = theory.started && board.done === 0 ? theory : null;
  const href = lead ? lead.href : board.href;
  const label = lead ? theoryWords(lead.label) : boardWords(board.label);
  const ready = lead ? lead.ready : board.ready;
  const started = lead ? lead.started : board.done > 0;
  return (
    <AppBar
      brand={<NavBrand />}
      nav={
        <>
          {siteTabs()
            .filter((tab) => tab.id !== "home")
            .map((tab) => (
              <AppBarLink
                key={tab.id}
                asChild
                active={tab.id === current}
                className="px-2.5 lg:px-3.5"
              >
                <Link prefetch={linkPrefetch()} to={tab.href} title={tab.label}>
                  <Icon
                    icon={SITE_TAB_ICONS[tab.id]}
                    size={20}
                    className="lg:hidden"
                  />
                  <span className="sr-only lg:not-sr-only">{tab.label}</span>
                </Link>
              </AppBarLink>
            ))}
        </>
      }
      trailing={
        <>
          {/* Signed in only (the page is the same for everyone until then). */}
          <StreakChip />
          <NotificationBell />
          <AccountButton />
          <Button
            variant="rush"
            size="sm"
            asChild
            className="hidden h-10 rounded-full px-5 text-[14px] md:inline-flex"
          >
            <Link prefetch={linkPrefetch()} to={href}>
              <CourseLabel label={label} ready={ready} started={started} />
              <Icon icon={ArrowRightIcon} size={14} className="dr-arrow" />
            </Link>
          </Button>
        </>
      }
    />
  );
}
