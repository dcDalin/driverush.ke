/**
 * `/leaderboard` (owner, 2026-12-03): who scored most, competitive and
 * communal. Three boards (Everyone, My school when the learner has one,
 * Theory), this week or all time, kept in the address (`?tab=`,
 * `?period=`). The top 50, a medal for the first three, and the learner's
 * own place pinned at the bottom ("You're #128 this week, 340 points
 * behind #127"). Behind the wall (owner, 2026-12-04): learners are listed
 * by their @username, linked to their profile; a private one is a lock and
 * "m****". Never an email; full names only for DriveRush staff and a
 * school's own people on its board. Points: every 1%
 * on a level or lesson is 10, a new best adds the difference
 * (docs/leaderboards.md).
 *
 * The board and the learner's place stream in (owner, 2026-12-05: nothing
 * may shift as they load). Each board is kept on the phone
 * (`~/lib/auth/menu-kept`) and drawn at once while the fresh one comes;
 * a first look shows skeleton rows and a "Your place" card of their size.
 */
import { Icon } from "@workspace/ui/components/icons/icon";
import { SettingsIcon, TrophyIcon } from "@workspace/ui/components/icons/icons";
import { Button } from "@workspace/ui/components/ui/button";
import { Skeleton, SkeletonGroup } from "@workspace/ui/components/ui/skeleton";
import { Tabs, TabsList, TabsTrigger } from "@workspace/ui/components/ui/tabs";
import {
  ToggleGroup,
  ToggleGroupItem,
} from "@workspace/ui/components/ui/toggle-group";
import { cn } from "@workspace/ui/lib/utils";
import { data, Link } from "react-router";

import { ACCOUNT_CARD, AccountColumn } from "~/components/account/account-page";
import { Streamed } from "~/components/data/streamed";
import {
  LeaderboardList,
  LeaderboardSkeleton,
  RankBadge,
} from "~/components/leaderboard/leaderboard-list";
import { PageHero } from "~/components/page/page-hero";
import { PushOptIn } from "~/components/push/push-opt-in";
import { isStaffRole } from "~/database/auth/roles";
import {
  getLeaderboard,
  getMyLeaderboardRank,
  getMyLeaderboardSchool,
} from "~/database/leaderboards/queries";
import { signedInOf } from "~/lib/auth/gate.server";
import { KeepMenu, useKeptMenu } from "~/lib/auth/menu-kept";
import { useMe } from "~/lib/auth/use-me";
import {
  type Board,
  formatPoints,
  LEADERBOARD_TABS,
  type LeaderboardTab,
  myRankLine,
  type Period,
  PERIODS,
  POINTS_RULE,
  PRACTICE_RULE,
  scoreWord,
} from "~/lib/leaderboard/points";
import { stream } from "~/lib/stream";
import { useTabParam } from "~/lib/ui/use-tab-param";

import type { Route } from "./+types/leaderboard";

export function meta() {
  return [
    { title: "Leaderboards | DriveRush" },
    {
      name: "description",
      content:
        "Who scored most on the Model Town Board and the theory lessons this week, and who practised most: everyone in Kenya, and your driving school's class.",
    },
    { name: "robots", content: "noindex" },
  ];
}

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

export async function loader({ context, url }: Route.LoaderArgs) {
  const { supabase, headers, caller, profile } = signedInOf(context);
  const period = pick(PERIODS, url.searchParams.get("period"), "week");
  const asked = pick<LeaderboardTab>(
    TAB_VALUES,
    url.searchParams.get("tab"),
    "everyone",
  );
  const school = await getMyLeaderboardSchool(supabase);
  // "My school" without a school is the everyone board.
  const tab: LeaderboardTab =
    asked === "school" && !school ? "everyone" : asked;
  const board = LEADERBOARD_TABS.find((t) => t.value === tab)?.board ?? "all";
  const schoolId = tab === "school" ? (school?.id ?? null) : null;
  // The tabs need only the school; the board and the learner's place stream
  // in behind skeleton rows.
  const standings = stream(
    Promise.all([
      getLeaderboard(supabase, { board, period, schoolId }),
      getMyLeaderboardRank(supabase, { board, period, schoolId }),
    ]).then(([rows, me]) => ({ rows, me })),
  );
  return data(
    {
      tab,
      period,
      standings,
      school,
      staff: isStaffRole(caller.role),
      username: profile.username,
      isPrivate: profile.isPrivate,
    },
    { headers },
  );
}

const PERIOD_LABELS: Record<Period, string> = {
  week: "This week",
  all: "All time",
};

/** The "Your place" card's frame: pinned above the tab bar. */
const MY_PLACE = cn(
  ACCOUNT_CARD,
  "sticky bottom-[calc(4rem+env(safe-area-inset-bottom)+0.75rem)] z-10 flex items-center gap-3 p-3 md:bottom-4",
);

/** "Your place" before it lands: the badge, its lines and the button. */
function MyPlaceSkeleton() {
  return (
    <SkeletonGroup label="Loading your place" className={MY_PLACE}>
      <Skeleton className="size-9 shrink-0 rounded-full bg-line" />
      <span aria-hidden className="flex min-w-0 flex-1 flex-col">
        {/* The sentence: two lines on a phone (a rank's usual length), one
            from a tablet up (14px type, snug). */}
        <span className="grid h-[38.5px] content-center gap-2 sm:h-[19.25px]">
          <Skeleton className="h-3.5 w-full rounded-full bg-line sm:w-3/5" />
          <Skeleton className="h-3.5 w-1/2 rounded-full bg-line sm:hidden" />
        </span>
        <span className="flex h-[17.2px] items-center">
          <Skeleton className="h-2.5 w-2/5 rounded-full bg-line" />
        </span>
      </span>
      <Skeleton className="size-11 shrink-0 rounded-full bg-line" />
    </SkeletonGroup>
  );
}

/** The learner's own place, pinned above the tab bar. */
function MyPlace({
  me,
  period,
  board,
  staff,
  username,
  isPrivate,
}: {
  me: Awaited<ReturnType<typeof getMyLeaderboardRank>>;
  period: Period;
  board: Board;
  staff: boolean;
  username: string | null;
  isPrivate: boolean;
}) {
  const line = staff
    ? "DriveRush staff are not on the leaderboards."
    : myRankLine(me, period, board);
  return (
    <section aria-label="Your place" className={MY_PLACE}>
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
        {username && !staff ? (
          <span className="text-[12.5px] leading-snug text-ink-3">
            @{username}
            {isPrivate ? " (private)" : ""} · {formatPoints(me.points)}{" "}
            {scoreWord(board, me.points)}
          </span>
        ) : null}
      </span>
      <Button
        asChild
        variant="ghost"
        size="icon"
        className="shrink-0 rounded-full"
        aria-label="Profile settings"
      >
        <Link to="/account/settings" prefetch="intent">
          <Icon icon={SettingsIcon} size={18} />
        </Link>
      </Button>
    </section>
  );
}

function Empty({
  period,
  school,
  practice,
}: {
  period: Period;
  school: boolean;
  practice: boolean;
}) {
  if (practice)
    return (
      <div className="flex flex-col items-center gap-2 px-6 py-10 text-center">
        <span className="flex size-12 items-center justify-center rounded-full bg-paper-2 text-ink-3">
          <Icon icon={TrophyIcon} size={22} />
        </span>
        <p className="m-0 font-display text-[18px] font-bold text-ink">
          {period === "week" ? "No practice yet this week" : "No practice yet"}
        </p>
        <p className="m-0 max-w-sm text-[14px] text-ink-3">
          Name some road signs or run the theory drill, and your minutes go up
          here.
        </p>
        <Button asChild variant="rush" className="mt-2 rounded-full px-6">
          <Link to="/theory/drill">Start the drill</Link>
        </Button>
      </div>
    );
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
          : "Be the first: pass a level or finish a lesson, and your username goes up here."}
      </p>
      <Button asChild variant="rush" className="mt-2 rounded-full px-6">
        <Link to="/model-town-board/play">Drive a level</Link>
      </Button>
    </div>
  );
}

type Standings = {
  rows: Awaited<ReturnType<typeof getLeaderboard>>;
  me: Awaited<ReturnType<typeof getMyLeaderboardRank>>;
};

export default function Leaderboard({ loaderData }: Route.ComponentProps) {
  const { standings, school, staff, username, isPrivate } = loaderData;
  const userId = useMe()?.id;
  const tabs = LEADERBOARD_TABS.filter((t) => t.value !== "school" || school);
  const [, setTab] = useTabParam(TAB_VALUES, "everyone", "tab");
  const [, setPeriod] = useTabParam(PERIODS, "week", "period");
  const tab = loaderData.tab;
  const period = loaderData.period;
  const boardOf: Board =
    LEADERBOARD_TABS.find((t) => t.value === tab)?.board ?? "all";
  const practice = boardOf === "practice";
  const boardLabel =
    tab === "school" && school
      ? `${school.name}, ${PERIOD_LABELS[period].toLowerCase()}`
      : `${tabs.find((t) => t.value === tab)?.label ?? "Everyone"}, ${PERIOD_LABELS[period].toLowerCase()}`;
  // This board as this phone last saw it, drawn while the fresh one comes.
  const scope = `${tab}:${period}${tab === "school" && school ? `:${school.id}` : ""}`;
  const kept = useKeptMenu<Standings>(userId, "leaderboard", scope);
  const board = ({ rows }: Pick<Standings, "rows">) =>
    rows.length > 0 ? (
      <LeaderboardList
        rows={rows}
        showSchool={tab !== "school"}
        label={boardLabel}
        unit={practice ? "minutes" : "points"}
      />
    ) : (
      <Empty period={period} school={tab === "school"} practice={practice} />
    );
  const myPlace = (me: Standings["me"]) => (
    <MyPlace
      me={me}
      period={period}
      board={boardOf}
      staff={staff}
      username={username}
      isPrivate={isPrivate}
    />
  );

  // Private (the learner's own row) and without the footer: the account
  // layout's (`routes.ts`).
  return (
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
        <PushOptIn surface="leaderboard" />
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
          <Streamed
            resolve={standings}
            fallback={
              kept ? (
                <div aria-busy="true">{board(kept)}</div>
              ) : (
                <LeaderboardSkeleton
                  rows={8}
                  secondLine={tab !== "school" || staff}
                />
              )
            }
          >
            {(fresh) => (
              <>
                <KeepMenu
                  userId={userId}
                  part="leaderboard"
                  scope={scope}
                  value={fresh}
                />
                {board(fresh)}
              </>
            )}
          </Streamed>
        </div>

        <p className="m-0 text-center text-[13px] leading-snug text-ink-3">
          {practice ? PRACTICE_RULE : POINTS_RULE} Learners show by their
          username, and a private profile as a lock;{" "}
          <Link to="/account/settings" className="underline">
            change yours
          </Link>
          . Schools are never ranked against each other.
        </p>

        <Streamed
          resolve={standings}
          fallback={kept ? myPlace(kept.me) : <MyPlaceSkeleton />}
          error={null}
        >
          {({ me }) => myPlace(me)}
        </Streamed>
      </AccountColumn>
    </main>
  );
}
