/**
 * `/model-town-board/play`: the board game and nothing else. `?level=<id>`
 * opens one level of the course, `?task=<id>` starts one task (walled with
 * its level, `playTarget`), `?learn=1`
 * opens the board to explore, `?free=1` is free drive (no task, every rule
 * said and counted; `&from=` names where it was opened), and with none of
 * them it is a round of mixed tasks. Whose cars are on the board is the
 * learner's entitlement's to say, never the address's
 * (`~/lib/board/sponsor-visit`); staff alone may hold one with
 * `?sponsor=<id>`. Closing the game goes back to the page it was opened from,
 * or to the Model Town Board page when it was opened cold.
 *
 * Search engines are pointed at that page, not this one: there is nothing here
 * to read.
 */
import * as React from "react";
import { Link, useNavigate, useSearchParams } from "react-router";

import { BoardGame } from "~/components/board/board-player";
import { PassWall } from "~/components/board/pass-wall";
import { LoadingPanel } from "~/components/brand/traffic-loader";
import { Button } from "~/components/ui/button";
import { analytics } from "~/lib/analytics";
import { useMe } from "~/lib/auth/use-me";
import { challengeById } from "~/lib/board/challenges";
import type { Level } from "~/lib/board/curriculum";
import { useLiveryPreview } from "~/lib/board/livery-preview";
import { playTarget } from "~/lib/board/paywall";
import { rootSchools } from "~/lib/board/poster";
import { holdForStaff, useVisitSponsor } from "~/lib/board/sponsor-visit";
import {
  countMockTry,
  mightBeLocked,
  mockTriesUsed,
  usePaywall,
} from "~/lib/board/use-paywall";
import { BOARD_PATH, levelHref } from "~/lib/board-guides";
import { useBoardStore } from "~/lib/board-store";
import { isDailyDrive, kenyaDay } from "~/lib/daily-drive";
import { ogCardAlt, ogCardPath } from "~/lib/og-cards";
import { BOARD_KEYWORDS, pageMeta, SITE } from "~/lib/site";
import { useThemeColor } from "~/lib/theme";

import type { Route } from "./+types/board-play";

export function meta({ matches }: Route.MetaArgs) {
  return [
    // No canonical: a page kept out of search should not also point
    // somewhere else. Shared links still preview as the Board page.
    ...pageMeta({
      title: "Drive the Model Town Board",
      description:
        "Drive the Model Town Board online, free. Pick your lane, take the roundabout, and get told which rule you broke. Free account.",
      // The page to index is the guide, which says what the board is.
      path: BOARD_PATH,
      extraKeywords: BOARD_KEYWORDS,
      ogImage: ogCardPath("board", rootSchools(matches)),
      ogImageAlt: ogCardAlt("board"),
    }).filter((tag) => !("rel" in tag && tag.rel === "canonical")),
    { name: "robots", content: "noindex, follow" },
  ];
}

/**
 * The school on the board, which the address never picks (owner,
 * 2026-12-05): a learner on a school's pass sees that school, one with none
 * sees the turns they may see, and changing the address changes nothing.
 * An old link's `?school=`, and a `?sponsor=` from anyone but staff, are
 * taken out of the address as the page opens. Staff keep theirs: it holds
 * that school (`holdForStaff`) for checking a car or recording a video.
 */
function useBoardSchool() {
  const [params, setParams] = useSearchParams();
  const me = useMe();
  const staff = me?.staff === true;
  const sponsor = useVisitSponsor();
  // Once, as the page opens: before the game's first task starts.
  const opened = React.useRef(false);
  React.useEffect(() => {
    if (opened.current) return;
    opened.current = true;
    if (staff) holdForStaff(params.get("sponsor"));
    const strip = ["school", ...(staff ? [] : ["sponsor"])].filter((name) =>
      params.has(name),
    );
    if (!strip.length) return;
    setParams(
      (before) => {
        const next = new URLSearchParams(before);
        for (const name of strip) next.delete(name);
        return next;
      },
      { replace: true, preventScrollReset: true },
    );
  }, [params, setParams, staff]);
  return sponsor;
}

export default function BoardPlay() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  // Before the effect that starts the game, so a school staff hold is on
  // the board for the first task.
  const school = useBoardSchool();
  // Staff: `?livery=<id>` puts a draft livery on the board for this tab.
  useLiveryPreview();
  // The board runs to the top edge: the status bar takes its dark.
  useThemeColor(SITE.themeColors.game);
  const learn = params.get("learn") === "1";
  const free = params.get("free") === "1";
  const from = params.get("from");
  const task = params.get("task");
  const level = params.get("level");
  // Today's drive (`daily-drive.ts`): only today's task, opened as such. An
  // old daily link opened another day is an ordinary drive of that task.
  const daily = isDailyDrive(task, params.get("daily"), kenyaDay(Date.now()));
  /** The game is being shut by this page itself: to change level, or to go. */
  const swapping = React.useRef(false);

  // The paywall (`~/lib/board/use-paywall`): a locked level shows the pass
  // card instead of starting. The mixed round with no task is the mock test.
  // A `?task=` is its drive level's (owner, 2026-12-03: no way round the
  // wall), except today's drive, one task a day for everyone.
  const gate = usePaywall();
  const target: Level | undefined = playTarget({
    level,
    task,
    learn,
    free,
    daily,
  });
  // Counted once as the page opens, so starting the free try does not lock
  // the try already running.
  const triesAtOpen = React.useRef<number | null>(null);
  if (triesAtOpen.current === null && typeof window !== "undefined")
    triesAtOpen.current = mockTriesUsed();
  const waiting = Boolean(target && !gate.ready && mightBeLocked(target));
  const walled = Boolean(
    target && gate.walled(target, triesAtOpen.current ?? 0),
  );
  // Starting the mock test without a pass uses up the free try.
  const freeMockTry = Boolean(
    target?.kind === "mock" && gate.walled(target, Number.POSITIVE_INFINITY),
  );

  React.useEffect(() => {
    // A lesson level (or an old link to a level a lesson took over) plays
    // in the lesson player, not on the table.
    if (target?.kind === "lesson") {
      void navigate(levelHref(target.id), { replace: true });
      return;
    }
    if (waiting || walled) return;
    const store = useBoardStore.getState();
    if (!store.overlayOpen) {
      if (freeMockTry && !level && !learn && !free && !task) countMockTry();
      if (level) store.startLevel(level);
      else if (learn) store.learn();
      else if (free) store.freeDrive(from ?? "link");
      // A task that doesn't exist (an old or mistyped link) is a round.
      else store.start(task && challengeById(task) ? [task] : undefined);
      if (daily && task) analytics.dailyDriveStarted({ challenge_id: task });
    }
    return () => {
      swapping.current = true;
      useBoardStore.getState().exit();
      swapping.current = false;
    };
    // `freeMockTry` is left out on purpose: it changes when the entitlement
    // arrives, and the round must not restart for it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [learn, free, from, task, level, daily, waiting, walled]);

  // Close takes the learner back to the page they opened the game from. The
  // store is listened to directly, not read from a render: moving from one
  // level to another shuts the game and opens it again before the page draws,
  // which a render never sees.
  React.useEffect(
    () =>
      useBoardStore.subscribe((state, before) => {
        if (!before.overlayOpen || state.overlayOpen || swapping.current)
          return;
        // The router numbers the pages visited on the site. Above 0 there is
        // one to go back to. At 0 the game was opened cold (a typed address,
        // a shared link), and back would leave the site. Moving from level to
        // level replaces this entry, so one step back always leaves the game.
        const visited = (window.history.state as { idx?: number } | null)?.idx;
        if (visited && visited > 0) navigate(-1);
        else navigate(BOARD_PATH, { replace: true });
      }),
    [navigate],
  );

  return (
    <main
      data-board-play
      data-school={school?.id}
      className="fixed inset-0 flex flex-col items-center justify-center gap-6 bg-[#101114] text-white"
    >
      <LoadingPanel label="Loading the board" size="lg" onDark />
      <Button
        variant="game-link"
        asChild
        className="font-mono text-[11px] font-bold tracking-widest text-white/70 uppercase"
      >
        <Link to={BOARD_PATH}>Back to the Model Town Board</Link>
      </Button>
      <BoardGame />
      {walled && target && <PassWall level={target} />}
    </main>
  );
}
