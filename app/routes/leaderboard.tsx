/**
 * `/leaderboard` (owner, 2026-12-03): who scored most, competitive and
 * communal. Three boards (Everyone, My school when the learner has one,
 * Theory), this week or all time, kept in the address (`?tab=`,
 * `?period=`). The top 50, a medal for the first three, and the learner's
 * own place pinned at the bottom ("You're #128 this week, 340 points
 * behind #127"). Guests may look; only accounts are listed, by the name
 * they show ("Mark K."), never an email or a full name. Points: every 1%
 * on a level or lesson is 10, a new best adds the difference
 * (docs/leaderboards.md).
 */
import { data, Link } from "react-router";

import { ACCOUNT_CARD, AccountColumn } from "~/components/account/account-page";
import { Icon } from "~/components/brand/icon";
import { SettingsIcon, TrophyIcon } from "~/components/brand/icons";
import { SiteNav } from "~/components/brand/site-nav";
import {
  LeaderboardList,
  RankBadge,
} from "~/components/leaderboard/leaderboard-list";
import { PageHero } from "~/components/page/page-hero";
import { Button } from "~/components/ui/button";
import { Tabs, TabsList, TabsTrigger } from "~/components/ui/tabs";
import { ToggleGroup, ToggleGroupItem } from "~/components/ui/toggle-group";
import { isStaffRole } from "~/database/auth/roles";
import {
  getLeaderboard,
  getMyLeaderboardRank,
  getMyLeaderboardSchool,
} from "~/database/leaderboards/queries";
import { getMyLeaderboardSettings } from "~/database/profiles/leaderboard-settings";
import { privatePage } from "~/lib/auth/private-page.server";
import { getRequestClient } from "~/lib/auth/require.server";
import { useSignInSheet } from "~/lib/auth/sign-in-sheet-store";
import { useRevalidateOnSession } from "~/lib/auth/use-revalidate-on-session";
import {
  formatPoints,
  LEADERBOARD_TABS,
  type LeaderboardTab,
  myRankLine,
  type Period,
  PERIODS,
  POINTS_RULE,
  pointsWord,
} from "~/lib/leaderboard/points";
import { useTabParam } from "~/lib/ui/use-tab-param";
import { cn } from "~/lib/utils";

import type { Route } from "./+types/leaderboard";

export function meta() {
  return [
    { title: "Leaderboards | DriveRush" },
    {
      name: "description",
      content:
        "Who scored most on the Model Town Board and the theory lessons this week: everyone in Kenya, and your driving school's class.",
    },
    { name: "robots", content: "noindex" },
  ];
}

/** Marks the learner's own row: never kept by a cache. */
export const middleware: Route.MiddlewareFunction[] = [privatePage];

const TAB_VALUES = LEADERBOARD_TABS.map((t) => t.value);

function pick<T extends string>(
  values: readonly T[],
  asked: string | null,
  fallback: T,
): T {
  return (values as readonly string[]).includes(asked ?? "")
    ? (asked as T)
    : fallback;
}

export async function loader({ request, url }: Route.LoaderArgs) {
  const { supabase, headers, caller } = await getRequestClient(request);
  const period = pick(PERIODS, url.searchParams.get("period"), "week");
  const asked = pick<LeaderboardTab>(
    TAB_VALUES,
    url.searchParams.get("tab"),
    "everyone",
  );
  const school = caller.signedIn
    ? await getMyLeaderboardSchool(supabase)
    : null;
  // "My school" without a school is the everyone board.
  const tab: LeaderboardTab =
    asked === "school" && !school ? "everyone" : asked;
  const board = LEADERBOARD_TABS.find((t) => t.value === tab)?.board ?? "all";
  const schoolId = tab === "school" ? (school?.id ?? null) : null;
  const [rows, me, settings] = await Promise.all([
    getLeaderboard(supabase, { board, period, schoolId }),
    caller.signedIn
      ? getMyLeaderboardRank(supabase, { board, period, schoolId })
      : null,
    caller.signedIn ? getMyLeaderboardSettings(supabase) : null,
  ]);
  return data(
    {
      tab,
      period,
      rows,
      me,
      school,
      signedIn: caller.signedIn,
      staff: caller.signedIn && isStaffRole(caller.role),
      hidden: settings ? !settings.visible : false,
      shownName: settings?.shownName ?? null,
    },
    { headers },
  );
}

const PERIOD_LABELS: Record<Period, string> = {
  week: "This week",
  all: "All time",
};

/** The learner's own place, pinned above the tab bar. */
function MyPlace({
  me,
  period,
  hidden,
  staff,
  name,
}: {
  me: NonNullable<Route.ComponentProps["loaderData"]["me"]>;
  period: Period;
  hidden: boolean;
  staff: boolean;
  name: string | null;
}) {
  const line = staff
    ? "DriveRush staff are not on the leaderboards."
    : myRankLine(me, period, hidden);
  return (
    <section
      aria-label="Your place"
      className={cn(
        ACCOUNT_CARD,
        "sticky bottom-[calc(4rem+env(safe-area-inset-bottom)+0.75rem)] z-10 flex items-center gap-3 p-3 md:bottom-4",
      )}
    >
      {me.rank !== null ? (
        <RankBadge rank={me.rank} />
      ) : (
        <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-paper-2 text-ink-3">
          <Icon icon={TrophyIcon} size={18} />
        </span>
      )}
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="text-[14px] leading-snug font-semibold text-ink">
          {line}
        </span>
        {name && !staff ? (
          <span className="text-[12.5px] leading-snug text-ink-3">
            {name} · {formatPoints(me.points)} {pointsWord(me.points)}
          </span>
        ) : null}
      </span>
      <Button
        asChild
        variant="ghost"
        size="icon"
        className="shrink-0 rounded-full"
        aria-label="Leaderboard settings"
      >
        <Link to="/account/settings" prefetch="intent">
          <Icon icon={SettingsIcon} size={18} />
        </Link>
      </Button>
    </section>
  );
}

function Empty({ period, school }: { period: Period; school: boolean }) {
  return (
    <div className="flex flex-col items-center gap-2 px-6 py-10 text-center">
      <span className="flex size-12 items-center justify-center rounded-full bg-paper-2 text-ink-3">
        <Icon icon={TrophyIcon} size={22} />
      </span>
      <p className="m-0 font-display text-[18px] font-bold text-ink">
        {period === "week" ? "No points yet this week" : "No points yet"}
      </p>
      <p className="m-0 max-w-sm text-[14px] text-ink-3">
        {school
          ? "Be the first in your class: pass a level or finish a lesson."
          : "Be the first: pass a level or finish a lesson, and your name goes up here."}
      </p>
      <Button asChild variant="rush" className="mt-2 rounded-full px-6">
        <Link to="/model-town-board/play">Drive a level</Link>
      </Button>
    </div>
  );
}

export default function Leaderboard({ loaderData }: Route.ComponentProps) {
  useRevalidateOnSession();
  const { rows, me, school, signedIn, staff, hidden, shownName } = loaderData;
  const tabs = LEADERBOARD_TABS.filter((t) => t.value !== "school" || school);
  const [, setTab] = useTabParam(TAB_VALUES, "everyone", "tab");
  const [, setPeriod] = useTabParam(PERIODS, "week", "period");
  const tab = loaderData.tab;
  const period = loaderData.period;
  const showSignIn = useSignInSheet((s) => s.show);
  const boardLabel =
    tab === "school" && school
      ? `${school.name}, ${PERIOD_LABELS[period].toLowerCase()}`
      : `${tabs.find((t) => t.value === tab)?.label ?? "Everyone"}, ${PERIOD_LABELS[period].toLowerCase()}`;

  return (
    <>
      <SiteNav />
      <main className="min-h-screen w-full pb-10 text-ink">
        <PageHero
          size="md"
          className="pt-5 pb-6 sm:pt-12 sm:pb-10"
          title={
            <>
              Leader<em>boards</em>
            </>
          }
          lede="Who scored most this week. A new week starts every Monday."
        />
        <AccountColumn width="wide">
          <Tabs value={tab} onValueChange={setTab} className="w-full">
            <TabsList aria-label="Which leaderboard" className="w-full">
              {tabs.map((t) => (
                <TabsTrigger key={t.value} value={t.value} className="px-3">
                  {t.label}
                </TabsTrigger>
              ))}
            </TabsList>
          </Tabs>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <ToggleGroup
              type="single"
              value={period}
              onValueChange={(value) => {
                if (value) setPeriod(value);
              }}
              aria-label="Which time"
              className="justify-start"
            >
              {PERIODS.map((p) => (
                <ToggleGroupItem key={p} value={p} size="sm">
                  {PERIOD_LABELS[p]}
                </ToggleGroupItem>
              ))}
            </ToggleGroup>
            {tab === "school" && school ? (
              <span className="truncate text-[13px] font-semibold text-ink-2">
                {school.name}
              </span>
            ) : null}
          </div>

          <div className={cn(ACCOUNT_CARD, "p-2")}>
            {rows.length > 0 ? (
              <LeaderboardList
                rows={rows}
                showSchool={tab !== "school"}
                label={boardLabel}
              />
            ) : (
              <Empty period={period} school={tab === "school"} />
            )}
          </div>

          <p className="m-0 text-center text-[13px] leading-snug text-ink-3">
            {POINTS_RULE} Names show as first name and initial;{" "}
            {signedIn ? (
              <Link to="/account/settings" className="underline">
                change yours or hide it
              </Link>
            ) : (
              "you can change yours or hide it"
            )}
            . Schools are never ranked against each other.
          </p>

          {signedIn && me ? (
            <MyPlace
              me={me}
              period={period}
              hidden={hidden}
              staff={staff}
              name={shownName}
            />
          ) : (
            <section
              aria-label="Your place"
              className={cn(
                ACCOUNT_CARD,
                "sticky bottom-[calc(4rem+env(safe-area-inset-bottom)+0.75rem)] z-10 flex items-center gap-3 p-3 md:bottom-4",
              )}
            >
              <span className="min-w-0 flex-1 text-[14px] text-ink-2">
                Your practice counts here once you have an account.
              </span>
              <Button
                type="button"
                variant="rush"
                size="sm"
                className="shrink-0 rounded-full"
                onClick={() => showSignIn("account")}
              >
                Sign in
              </Button>
            </section>
          )}
        </AccountColumn>
      </main>
    </>
  );
}
