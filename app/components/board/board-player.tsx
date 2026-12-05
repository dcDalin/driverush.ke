/**
 * The Model Town Board game: the table, the examiner's task and the joystick,
 * filling the screen. It lives on the play page (`routes/board-play.tsx`).
 * The way in is the Board page (`board-levels.tsx`).
 * The store (`board-store.ts`) owns the run; this is the shell.
 */
import * as React from "react";
import { createPortal } from "react-dom";
import { Link, useNavigate, useSearchParams } from "react-router";
import { useShallow } from "zustand/react/shallow";

import { BoardCameraPad, zoomActions } from "~/components/board/board-camera";
import { BoardCarPicks } from "~/components/board/board-car-picks";
import { LevelCheer } from "~/components/board/board-cheer";
import { BoardControls } from "~/components/board/board-controls";
import { BoardFaultTip } from "~/components/board/board-fault-tip";
import { boardFeel, onBoardClick } from "~/components/board/board-feel";
import { BoardFinishCue } from "~/components/board/board-finish-cue";
import { BoardFps } from "~/components/board/board-fps";
import { BoardFreeSummary } from "~/components/board/board-free-summary";
import { BoardLearn } from "~/components/board/board-learn";
import { BoardLevel } from "~/components/board/board-level";
import { BoardPlayback, routeLines } from "~/components/board/board-playback";
import { DriveCover, DriveResult } from "~/components/board/board-result";
import { BoardSettingsSheet } from "~/components/board/board-settings-sheet";
import { BoardSheet } from "~/components/board/board-sheet";
import { BoardSignCue } from "~/components/board/board-sign-cue";
import { BoardViewer } from "~/components/board/board-viewer";
import { DailyDriveLink } from "~/components/board/daily-drive-row";
import {
  FreeDoneOffer,
  useNextNeedsPass,
} from "~/components/board/free-done-offer";
import { freeDriveHref } from "~/components/board/free-drive-row";
import { LevelTestNote } from "~/components/board/level-test-note";
import { OpenLevelsContext } from "~/components/board/levels-sheet-context";
import {
  SponsorCredit,
  SponsorReadyCard,
} from "~/components/board/sponsor-credit";
import { useCourseStart } from "~/components/board/use-course-start";
import { useParkingLayout } from "~/components/board/use-parking-layout";
import { Icon } from "~/components/brand/icon";
import {
  CheckIcon,
  ChevronLeftIcon,
  CloseIcon,
  FocusIcon,
  GoIcon,
  GridIcon,
  InfoIcon,
  MenuIcon,
  PlayIcon,
  RefreshIcon,
  SettingsIcon,
  StarIcon,
} from "~/components/brand/icons";
import { ShareButton } from "~/components/brand/share-button";
import { IdleNudge } from "~/components/lesson/idle-nudge";
import { LottieMoment, warmMoment } from "~/components/lesson/lottie-moment";
import { boardNudgeTargets } from "~/components/lesson/nudge-targets";
import { Button } from "~/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "~/components/ui/dropdown-menu";
import { analytics } from "~/lib/analytics";
import { faultRule, faultTip } from "~/lib/board/board-rules";
import {
  BOARD_CARS,
  type BoardCarId,
  isBig,
  resolveCar,
  SMALL_CARS,
} from "~/lib/board/cars";
import {
  blockCars,
  BOARD_CHALLENGES,
  type BoardChallenge,
  hasReverse,
  isFreeDrive,
  isRouteTask,
} from "~/lib/board/challenges";
import { COURSE_LEVELS, levelAfter, levelById } from "~/lib/board/curriculum";
import {
  BOUNDS,
  CAR_COLORS,
  fullBoardSvg,
  placeOnPage,
} from "~/lib/board/full-board";
import type { Seat } from "~/lib/board/joystick";
import { pickable, queueCars } from "~/lib/board/lane-queue";
import { distanceNear, poseAt, stepPoints } from "~/lib/board/network";
import {
  isReplaying,
  lastDrive,
  stopReplay,
  subscribeReplay,
  watchDrive,
} from "~/lib/board/replay";
import {
  challengeRoute,
  ROUTE_COLOR,
  taskGoalBox,
  taskParks,
  taskUsesAngleBay,
} from "~/lib/board/route-demos";
import {
  car,
  currentWay,
  drive,
  elapsedSeconds,
  hasMoved,
  isShowing,
  setPaused,
  setVehicle,
  subscribeShowing,
} from "~/lib/board/runtime";
import { liveStars, scorePercent } from "~/lib/board/score";
import { startRound, useVisitSponsor } from "~/lib/board/sponsor-visit";
import {
  cam,
  peekAt,
  setDiorama,
  subscribeDiorama,
  useStage,
} from "~/lib/board/stage";
import { levelHref } from "~/lib/board-guides";
import {
  BOARD_CHALLENGE_IDS,
  type BoardNotice,
  isFreeRun,
  rulesBroken,
  useBoardStore,
} from "~/lib/board-store";
import { isDailyDrive, kenyaDay, recordDailyPass } from "~/lib/daily-drive";
import { signCounts } from "~/lib/pelican-progress";
import { liveStreak, readPracticeStreak } from "~/lib/practice-streak";
import { useActiveTime } from "~/lib/progress/events/active-time";
import { cn } from "~/lib/utils";

// Only needed at the end of a round, and it brings framer-motion with it, so
// people who land here to read the guide never download it.
// The level picker, with its pictures, is only fetched when it is opened.
const BoardLevelsSheet = React.lazy(
  () => import("~/components/board/board-levels-sheet"),
);
const TrainerResultCard = React.lazy(() =>
  import("~/components/brand/trainer-result-card").then((m) => ({
    default: m.TrainerResultCard,
  })),
);

const POOL = BOARD_CHALLENGES.length;

/**
 * Where the learner stands until they choose: at the bottom on a tall screen,
 * where the board is tall too, and on the right on a wide one, where it lies
 * on its side and fills the screen.
 */
function useDefaultSeat(): Seat {
  const [seat, setSeat] = React.useState<Seat>("south");
  React.useEffect(() => {
    const wide = window.matchMedia("(min-aspect-ratio: 1/1)");
    const update = () => setSeat(wide.matches ? "east" : "south");
    update();
    wide.addEventListener("change", update);
    return () => wide.removeEventListener("change", update);
  }, []);
  return seat;
}

function Stars({ count, className }: { count: number; className?: string }) {
  return (
    <span
      role="img"
      aria-label={`${count} of 3 stars`}
      className={cn("inline-flex gap-0.5", className)}
    >
      {[1, 2, 3].map((n) => (
        <Icon
          key={n}
          icon={StarIcon}
          size={16}
          className={n <= count ? "text-kenya-gold" : "text-white/25"}
        />
      ))}
    </span>
  );
}

/**
 * Time on this attempt. Nobody fails on the clock, but time over the task's
 * par comes off the score.
 */
function Clock({ running }: { running: boolean }) {
  const [seconds, setSeconds] = React.useState(0);
  React.useEffect(() => {
    setSeconds(Math.floor(elapsedSeconds()));
    if (!running) return;
    const id = window.setInterval(
      () => setSeconds(Math.floor(elapsedSeconds())),
      500,
    );
    return () => window.clearInterval(id);
  }, [running]);
  const mm = String(Math.floor(seconds / 60)).padStart(2, "0");
  const ss = String(seconds % 60).padStart(2, "0");
  return (
    <span className="tabular-nums">
      {mm}:{ss}
    </span>
  );
}

const BOARD_ASPECT = (BOUNDS.x1 - BOUNDS.x0) / (BOUNDS.z1 - BOUNDS.z0);

/** The whole board, small, seen from the learner's side, with the car as a dot. */
function Minimap({
  svg,
  live,
  seat,
  finish,
  onPeek,
}: {
  svg: string;
  live: boolean;
  seat: Seat;
  /** The middle of the box the task ends in. Free drive has none. */
  finish?: { x: number; z: number };
  /** Show the car and the finish together, or the whole board. */
  onPeek: () => void;
}) {
  const dot = React.useRef<HTMLSpanElement>(null);
  React.useEffect(() => {
    let frame = 0;
    const place = () => {
      if (dot.current) {
        const at = placeOnPage(car.x, car.z, seat);
        dot.current.style.left = `${(at.left * 100).toFixed(1)}%`;
        dot.current.style.top = `${(at.top * 100).toFixed(1)}%`;
      }
      if (live) frame = requestAnimationFrame(place);
    };
    place();
    return () => cancelAnimationFrame(frame);
  }, [live, svg, seat]);
  const sideways = seat === "east" || seat === "west";
  const end = finish ? placeOnPage(finish.x, finish.z, seat) : null;
  return (
    <Button
      variant="game"
      aria-label={end ? "Show where this task ends" : "Show the whole board"}
      data-board-minimap
      disabled={!live}
      onClick={onPeek}
      className={cn(
        // A picture of the board, not a chip: no fill, a light frame that
        // reads on any part of the table, and full colour while it waits.
        "pointer-events-auto relative block h-auto overflow-hidden border-white/80 bg-transparent p-0 hover:bg-transparent hover:brightness-110 disabled:opacity-100",
        sideways ? "w-28 sm:w-40" : "w-[4.5rem] sm:w-24",
      )}
      style={{ aspectRatio: sideways ? 1 / BOARD_ASPECT : BOARD_ASPECT }}
    >
      <span
        className="block size-full [&>svg]:block [&>svg]:size-full"
        dangerouslySetInnerHTML={{ __html: svg }}
      />
      {/* The finish, ringed so it shows at this size. */}
      {end && (
        <span
          className="absolute size-4 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white bg-game-goal/40"
          style={{
            left: `${(end.left * 100).toFixed(1)}%`,
            top: `${(end.top * 100).toFixed(1)}%`,
          }}
        />
      )}
      <span
        ref={dot}
        className="absolute size-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-ink bg-kenya-gold"
      />
    </Button>
  );
}

/** Where on a task's route the car is now, as a step of it. */
function stepUnderCar(challenge: BoardChallenge) {
  // the correct way the car is on, which need not be the answer
  const route = currentWay() ?? challengeRoute(challenge);
  if (!route) return null;
  const index = poseAt(route, distanceNear(route, car)).step;
  return { route, index };
}

/**
 * Help while driving a task. "Next step" lights the stretch of road ahead and
 * gives its rule, and the drive carries on. "Show me" pauses the task and
 * drives the whole of it for the learner to watch.
 */
function TaskHint({
  challenge,
  attempt,
  onNextStep,
  onShowMe,
  bare,
  children,
}: {
  challenge: BoardChallenge;
  attempt: number;
  onNextStep: () => void;
  onShowMe: () => void;
  /** No Hint button: the first drive has nothing to be shown. */
  bare?: boolean;
  /** What stands between the buttons and the tip: a lost star, a sign ahead. */
  children?: React.ReactNode;
}) {
  const [open, setOpen] = React.useState(false);
  const [tip, setTip] = React.useState<{
    title: string;
    why: string;
    then?: string;
  } | null>(null);
  // A fresh attempt starts with no hint showing.
  React.useEffect(() => {
    setOpen(false);
    setTip(null);
  }, [attempt, challenge.id]);

  const nextStep = () => {
    const at = stepUnderCar(challenge);
    setOpen(false);
    if (!at) return;
    const { route, index } = at;
    const now = route.steps[index]!;
    const then = route.steps[index + 1];
    useStage.getState().show([
      {
        id: "now",
        points: stepPoints(route, index),
        color: ROUTE_COLOR,
        width: 2,
      },
      ...(then
        ? [
            {
              id: "then",
              points: stepPoints(route, index + 1),
              color: ROUTE_COLOR,
              width: 1.5,
              opacity: 0.5,
            },
          ]
        : []),
    ]);
    setTip({ title: now.title, why: now.why, then: then?.title });
    onNextStep();
  };

  // A Button's height, in the game's small capitals
  const small =
    "px-4 font-mono text-[12px] font-bold uppercase tracking-widest";

  return (
    <>
      <div
        className={cn(
          "pointer-events-auto flex flex-wrap gap-1.5",
          bare && "hidden",
        )}
      >
        <Button
          variant="game"
          aria-expanded={open}
          onClick={() => setOpen((v) => !v)}
          className={cn(small, "gap-1.5")}
        >
          <Icon icon={InfoIcon} size={16} />
          Hint
        </Button>
        {open && (
          <>
            <Button
              variant="game-gold"
              onClick={nextStep}
              data-feel="show"
              className={small}
            >
              Next step
            </Button>
            <Button
              variant="game"
              data-feel="show"
              onClick={() => {
                setOpen(false);
                setTip(null);
                onShowMe();
              }}
              className={cn(small, "border-white/40")}
            >
              Show me
            </Button>
          </>
        )}
      </div>
      {children}
      {tip && (
        <div
          role="status"
          data-msg="tip"
          className="dr-rise pointer-events-auto relative w-full rounded-md border-2 border-game-gold bg-game/90 py-2.5 pr-11 pl-3.5 shadow-[0_4px_0_rgba(0,0,0,0.4)]"
        >
          <p className="m-0 text-[14px] leading-snug font-bold">{tip.title}</p>
          <p
            data-fold="2"
            className="m-0 mt-1 text-[13px] leading-snug text-white/80"
          >
            {tip.why}
          </p>
          {tip.then && (
            <p
              data-fold="6"
              className="m-0 mt-1.5 text-[12.5px] leading-snug font-semibold text-kenya-gold"
            >
              Then: {tip.then}
            </p>
          )}
          <Button
            variant="game"
            size="icon"
            aria-label="Close hint"
            onClick={() => {
              setTip(null);
              useStage.getState().clear();
            }}
            className="absolute top-0 right-0 border-transparent bg-transparent"
          >
            <Icon icon={CloseIcon} size={16} />
          </Button>
        </div>
      )}
    </>
  );
}

/**
 * The examiner's task. On a phone it folds to its title once the car is under
 * way, or after a few seconds, so the road is not read through it. A tap opens
 * it again for a while. On a wider screen there is room, and it stays open.
 */
function TaskCard({
  place,
  title,
  prompt,
}: {
  /** "Task 2 of 5". */
  place: string;
  title: string;
  prompt: string;
}) {
  const [open, setOpen] = React.useState(true);
  // Opened again by hand, it stays up while it is read, even on the move.
  const byHand = React.useRef(false);
  React.useEffect(() => {
    if (!open) return;
    if (window.matchMedia("(min-width: 640px)").matches) return;
    const fold = () => setOpen(false);
    const timer = window.setTimeout(fold, 6000);
    const poll = window.setInterval(() => {
      if (!byHand.current && Math.abs(car.speed) > 0.3) fold();
    }, 200);
    return () => {
      window.clearTimeout(timer);
      window.clearInterval(poll);
    };
  }, [open]);
  return (
    <div role="status" className="dr-rise w-full">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => {
          byHand.current = !open;
          setOpen((v) => !v);
        }}
        className="pointer-events-auto block min-h-11 w-full rounded-md border-2 border-white/15 bg-game/85 px-3.5 py-2.5 text-left shadow-[0_4px_0_rgba(0,0,0,0.4)] outline-none focus-visible:border-white"
      >
        <span className="block font-mono text-[10px] font-bold tracking-widest text-kenya-gold uppercase">
          {place} · {title}
        </span>
        {open && (
          <span
            data-fold="1"
            className="mt-1.5 block text-[14.5px] leading-snug font-semibold"
          >
            {prompt}
          </span>
        )}
      </button>
    </div>
  );
}

/**
 * Keep the column of messages out of the way of the Finish button and the
 * joystick. When it grows too long for the screen it gives up detail, a step
 * at a time: the task folds to its title, the sign and the hint lose their
 * explanations, the sign waits while a hint or a lost star is showing, the
 * hint waits for the lost star, and last the sign goes and the hint drops its
 * "Then" line. Everything comes back as room does.
 *
 * It sets `display` by hand, outside React, because what fits depends on the
 * size the browser gives the text.
 */
function useFitColumn(column: React.RefObject<HTMLDivElement | null>) {
  React.useEffect(() => {
    const col = column.current;
    if (!col) return;
    const stick = document.querySelector("[data-board-stick]");
    const fit = () => {
      const stickTop =
        stick?.getBoundingClientRect().top ?? window.innerHeight - 232;
      // The Finish button stands under the column, and needs its own room
      // above the joystick.
      const limit = Math.min(window.innerHeight * 0.45, stickTop - 70) - 8;
      const folds = [...col.querySelectorAll<HTMLElement>("[data-fold]")];
      const message = (name: string) =>
        col.querySelector<HTMLElement>(`[data-msg="${name}"]`);
      const tip = message("tip");
      const sign = message("sign");
      const notice = message("notice");
      const apply = (level: number) => {
        for (const el of folds) {
          el.style.display = Number(el.dataset.fold) <= level ? "none" : "";
        }
        // A hint was asked for, so it outranks the sign. A lost star is
        // gone in a few seconds, so it outranks both while it shows.
        if (sign) {
          sign.style.display =
            level >= 5 || (level >= 3 && (tip || notice)) ? "none" : "";
        }
        if (tip) tip.style.display = level >= 4 && notice ? "none" : "";
      };
      let level = 0;
      apply(level);
      while (level < 6 && col.getBoundingClientRect().bottom > limit) {
        level += 1;
        apply(level);
      }
    };
    fit();
    // Messages come and go, and the joystick's note changes its height.
    const watcher = new MutationObserver(fit);
    watcher.observe(col, { childList: true, subtree: true });
    if (stick) watcher.observe(stick, { childList: true, subtree: true });
    window.addEventListener("resize", fit);
    return () => {
      watcher.disconnect();
      window.removeEventListener("resize", fit);
    };
  }, [column]);
}

/** The column of messages down the left of a drive. */
function HudColumn({ children }: { children: React.ReactNode }) {
  const column = React.useRef<HTMLDivElement>(null);
  useFitColumn(column);
  return (
    <div
      ref={column}
      data-board-hud-left
      className="flex max-w-[19rem] min-w-0 flex-1 flex-col items-start gap-2"
    >
      {children}
    </div>
  );
}

/**
 * A small mistake: the rule, a star gone, and the drive carries on. It takes
 * itself away once it has been read, so it leaves no gap in the column. The
 * same toast says the car has left its route: no star gone, but no pass.
 */
function StarLost({
  notice,
  lesson,
}: {
  notice: BoardNotice;
  /** A lesson has no stars to lose: only the rule is said. */
  lesson?: boolean;
}) {
  const [gone, setGone] = React.useState(false);
  React.useEffect(() => {
    setGone(false);
    const timer = window.setTimeout(() => setGone(true), 3600);
    return () => window.clearTimeout(timer);
  }, [notice.n]);
  if (gone) return null;
  const tip = faultTip(notice.fault);
  return (
    <div
      key={notice.n}
      role="status"
      data-msg="notice"
      className="dr-flash w-full rounded-md border-2 border-game-gold-foreground bg-game-gold px-3.5 py-2.5 text-game-gold-foreground shadow-[0_4px_0_rgba(0,0,0,0.45)]"
      // Long enough to read a one-line rule.
      style={{ animationDuration: "3.6s" }}
    >
      <p className="m-0 font-mono text-[10px] font-bold tracking-widest uppercase">
        {notice.route
          ? `Off route · ${tip.title}`
          : notice.turned
            ? `Picked up · ${tip.title}`
            : notice.back
              ? `Back a bit · ${tip.title}`
              : notice.broken
                ? `Rule broken · ${tip.title}`
                : tip.title}
        {!lesson && !notice.route && " · 15% off"}
      </p>
      <p className="m-0 mt-1 text-[13.5px] leading-snug font-semibold">
        {notice.route
          ? "No rule broken, so drive on if you like. This try will not pass. Restart to try again."
          : tip.rule}
      </p>
    </div>
  );
}

/** The task paused, with the right way through it playing on the table. */
function WatchCard({
  wrongStep,
  onDone,
}: {
  /** The step the drive went wrong on, when it was stopped by the examiner. */
  wrongStep: number | null;
  onDone: () => void;
}) {
  const route = useStage((s) => s.route);
  const step = useStage((s) => s.step);
  const show = useStage((s) => s.show);
  React.useEffect(() => {
    if (route) show(routeLines(route, step));
  }, [route, step, show]);
  if (!route) return null;
  return (
    <BoardSheet
      tone="watch"
      strip="The right way, step by step"
      role="region"
      aria-label="The right way through this task"
    >
      <BoardPlayback
        note={
          wrongStep !== null && step === wrongStep
            ? "This is about where it went wrong."
            : null
        }
      />
      <Button
        variant="rush"
        size="lg"
        className="w-full"
        onClick={onDone}
        data-feel="next"
      >
        <Icon icon={PlayIcon} size={16} />
        Try it yourself
      </Button>
    </BoardSheet>
  );
}

/**
 * The car has stood still for a while, away from the green box: the way to
 * start again is offered here, so nobody has to find it in the menu.
 */
function StuckChip({ onRestart }: { onRestart: () => void }) {
  const [stuck, setStuck] = React.useState(false);
  React.useEffect(() => {
    let still = 0;
    const timer = window.setInterval(() => {
      still = hasMoved() && Math.abs(car.speed) < 0.2 ? still + 0.5 : 0;
      setStuck(still >= 5);
    }, 500);
    return () => window.clearInterval(timer);
  }, []);
  if (!stuck) return null;
  return (
    <div className="dr-rise pointer-events-none absolute inset-x-0 bottom-[calc(13.5rem+env(safe-area-inset-bottom))] z-30 flex justify-center px-3">
      <Button
        variant="game-gold"
        onClick={onRestart}
        className="pointer-events-auto px-4 text-[14px] font-bold"
      >
        <Icon icon={RefreshIcon} size={16} />
        Stuck? Start again
      </Button>
    </div>
  );
}

/**
 * Out of the way while the turn round the car plays (showcase.ts): the car's
 * paint, the school's, is the thing to see. Faded and inert, then back.
 */
const awayForTurn = (showing: boolean) =>
  cn(
    "transition-[opacity,visibility] duration-300",
    showing && "invisible opacity-0",
  );

/** An item of the More menu, on the game's dark ground. */
const moreItem = "text-white focus:bg-white/10";

/** Said once, on a learner's first drive. */
const COACH_STEPS = [
  "Push the joystick toward where you want to go. Let go to stop.",
  "The green box is where the task ends. Stop inside it. The small map shows where it is.",
  "Stuck? Hint shows the next step, or drives the task for you to watch.",
] as const;

/**
 * The game itself: the table, the examiner's task and the joystick, filling
 * the screen. It draws nothing until the store has a round or a lesson open,
 * which the play page starts.
 */
export function BoardGame() {
  const s = useBoardStore(
    useShallow((st) => ({
      settings: st.settings,
      progress: st.progress,
      overlayOpen: st.overlayOpen,
      mode: st.mode,
      level: st.level,
      phase: st.phase,
      queue: st.queue,
      pos: st.pos,
      faults: st.faults,
      taskFaults: st.taskFaults,
      tries: st.tries,
      hinted: st.hinted,
      bestStars: st.bestStars,
      fault: st.fault,
      notice: st.notice,
      lastStars: st.lastStars,
      offRoute: st.offRoute,
      missed: st.missed,
      lastScore: st.lastScore,
      lastSeconds: st.lastSeconds,
      lastPar: st.lastPar,
      lastBest: st.lastBest,
      lastBestBefore: st.lastBestBefore,
      lastWay: st.lastWay,
      cover: st.cover,
      go: st.go,
      watchAgain: st.watchAgain,
      attempt: st.attempt,
      lanes: st.lanes,
      freeLog: st.freeLog,
      freeDrive: st.freeDrive,
      pickCar: st.pickCar,
      putBack: st.putBack,
      runClean: st.runClean,
      runFaulted: st.runFaulted,
      runFaultRules: st.runFaultRules,
      runBestStreak: st.runBestStreak,
      start: st.start,
      retry: st.retry,
      restart: st.restart,
      next: st.next,
      exit: st.exit,
      learn: st.learn,
      startLevel: st.startLevel,
      hint: st.hint,
      watch: st.watch,
      resume: st.resume,
      resetProgress: st.resetProgress,
    })),
  );
  // Time practised counts while the board is open; a watched level lets a
  // longer quiet gap count (the learner is watching, not tapping).
  useActiveTime("board", {
    enabled: s.overlayOpen,
    capMs: levelById(s.level)?.kind === "watch" ? 180_000 : 60_000,
  });
  const [mounted, setMounted] = React.useState(false);
  const [unsupported, setUnsupported] = React.useState(false);
  const [settingsOpen, setSettingsOpen] = React.useState(false);
  // Every level, over the game. Asked for once, it stays loaded.
  const [levelsOpen, setLevelsOpen] = React.useState(false);
  const [levelsAsked, setLevelsAsked] = React.useState(false);
  const openLevels = React.useCallback(() => {
    setLevelsAsked(true);
    setLevelsOpen(true);
  }, []);
  const [wrongStep, setWrongStep] = React.useState<number | null>(null);
  // Asked before a drive that is under way is thrown away.
  const [leaving, setLeaving] = React.useState(false);
  // Free drive's count of the rules broken, over the table.
  const [summaryOpen, setSummaryOpen] = React.useState(false);
  // Restart, Settings and the zoom buttons, behind one button.
  const [moreOpen, setMoreOpen] = React.useState(false);
  const [coachStep, setCoachStep] = React.useState(0);
  const coaching = !s.settings.coached;
  // The opening turn round the car (showcase.ts): the tips wait for it, and
  // the school whose paint the car wears is named while it plays.
  const showing = React.useSyncExternalStore(
    subscribeShowing,
    isShowing,
    () => false,
  );
  const setSetting = useBoardStore((st) => st.setSetting);
  const endCoach = () => setSetting({ coached: true });
  const navigate = useNavigate();
  // The board is drawn. Until then only the loader shows: no task, no joystick.
  const [painted, setPainted] = React.useState(false);
  React.useEffect(() => setMounted(true), []);
  React.useEffect(() => {
    if (!s.overlayOpen) setPainted(false);
  }, [s.overlayOpen]);

  // With the settings, the levels or the "leave?" question over the table,
  // the drive holds still: the car, the referee and the clock.
  const held = settingsOpen || levelsOpen || leaving || summaryOpen;
  React.useEffect(() => {
    setPaused(held);
    return () => setPaused(false);
  }, [held]);
  // Any new attempt, or the drive ending, withdraws the question.
  React.useEffect(() => {
    setLeaving(false);
    setMoreOpen(false);
    setSummaryOpen(false);
  }, [s.phase, s.attempt]);
  const heldRef = React.useRef({
    settingsOpen,
    levelsOpen,
    leaving,
    summaryOpen,
  });
  heldRef.current = { settingsOpen, levelsOpen, leaving, summaryOpen };

  /**
   * Leave the board. Mid-drive, ask first: it is one tap from a restart. A
   * free drive that has gone anywhere shows what it broke instead.
   */
  const askToLeave = () => {
    const store = useBoardStore.getState();
    if (
      isFreeRun(store) &&
      store.phase === "driving" &&
      hasMoved() &&
      !heldRef.current.summaryOpen
    ) {
      setSummaryOpen(true);
      return;
    }
    if (
      !isFreeRun(store) &&
      store.phase === "driving" &&
      hasMoved() &&
      !heldRef.current.leaving
    ) {
      setLeaving(true);
      return;
    }
    setLeaving(false);
    store.exit();
  };
  const askRef = React.useRef(askToLeave);
  askRef.current = askToLeave;

  /** From a done level's cover: the right way played on the table. */
  const watchAgain = () => {
    const task = useBoardStore.getState().queue[0];
    const route = task ? challengeRoute(task) : null;
    if (!route) return;
    setWrongStep(null);
    s.watchAgain();
    useStage.getState().watch(route);
  };

  /** Pause the task and play the right way through it. */
  const showTheWay = (kind: "show_me" | "after_fault") => {
    const current = useBoardStore.getState();
    const task = current.queue[current.pos];
    const at = task ? stepUnderCar(task) : null;
    if (!at) return;
    const wrong = kind === "after_fault" ? at.index : null;
    setWrongStep(wrong);
    s.hint(kind);
    s.watch();
    useStage.getState().watch(at.route, { pauseAt: wrong ?? undefined });
  };

  // Where the learner stands, and whether the car holds its lane, go straight
  // to the drive: the joystick reads them on every step.
  const defaultSeat = useDefaultSeat();
  const seat = s.settings.seat ?? defaultSeat;
  const assist = s.settings.assist ?? true;
  // Drawn once a visit, so a random car stays the same from task to task.
  const [carRoll] = React.useState(() => Math.random());
  // With a sponsoring school, a learner who has not chosen a car gets one the
  // school has paint for.
  const sponsor = useVisitSponsor();
  const boardCar = resolveCar(
    s.settings.car,
    carRoll,
    sponsor?.livery
      ? (Object.keys(sponsor.livery.cars) as BoardCarId[])
      : undefined,
  );
  React.useEffect(() => {
    drive.seat = seat;
    drive.assist = assist;
  }, [seat, assist]);

  const challenge = s.queue[s.pos] ?? null;
  // "Watch your drive": the drive just passed, from the board's cameras.
  const watching = React.useSyncExternalStore(
    subscribeReplay,
    isReplaying,
    () => false,
  );
  React.useEffect(() => {
    if (s.phase !== "passed") stopReplay();
  }, [s.phase]);
  React.useEffect(() => () => stopReplay(), []);
  // Free drive: no task, no green box, every rule said and counted.
  const free = challenge != null && isFreeDrive(challenge);
  // Each new task or level puts the next school on the board (owner,
  // 2026-11-22). A new round or level makes a new queue and the next task
  // moves along it; a retry or a restart changes neither, so it keeps its
  // school.
  //
  // A lane options level is one round from its line-up to its last car: the
  // whole line wears one school (owner, 2026-11-22), though each car taken is
  // a new queue. Before the table's own effects, so its cars are not first
  // painted for the school that is leaving.
  const lessonArm = s.lanes?.arm;
  const lessonRound = React.useMemo(
    () => [s.level, lessonArm],
    [s.level, lessonArm],
  );
  React.useLayoutEffect(() => {
    if (lessonArm) startRound(lessonRound, 0);
    else if (s.queue[s.pos]) startRound(s.queue, s.pos);
  }, [lessonArm, lessonRound, s.queue, s.pos]);
  // A lane options level: every car of one road is out, and one is driven at
  // a time. The one being driven is the learner's car for now.
  const lineUp = React.useMemo(
    () => (s.lanes ? queueCars(s.lanes.arm, s.lanes.only) : null),
    [s.lanes],
  );
  const pickedCar = lineUp?.find((one) => one.id === s.lanes?.picked) ?? null;
  // The vehicle on the start line. Angle parking bays are for small cars: a
  // learner in a lorry or a van is handed a car for a task that uses one
  // (owner, 2026-11-22), one the school has paint for.
  const askedCar = pickedCar?.car ?? boardCar;
  const handedCar =
    challenge !== null && taskUsesAngleBay(challenge) && isBig(askedCar);
  const drivenCar = handedCar
    ? resolveCar(
        "random",
        carRoll,
        SMALL_CARS.filter((id) => !sponsor?.livery || sponsor.livery.cars[id]),
      )
    : askedCar;
  // Before the drive is set up for the eye: the physics goes by its size.
  React.useLayoutEffect(() => setVehicle(drivenCar), [drivenCar]);
  const lanesRest = s.lanes?.rest;
  const frontCars = React.useMemo(
    () => (lineUp && lanesRest ? pickable(lineUp, Object.keys(lanesRest)) : []),
    [lineUp, lanesRest],
  );
  // An upside-down car a card is talking about (`blocked-roads`).
  const shownBlock = useStage((st) => st.block);
  const standingCars = React.useMemo(
    () =>
      shownBlock
        ? blockCars(shownBlock).map((one) => ({
            car: BOARD_CARS[0].id,
            paint: one.paint ?? CAR_COLORS.red,
            plate: "KCZ 718M",
            x: one.x,
            z: one.z,
            heading: one.heading,
            flipped: true,
          }))
        : lineUp && lanesRest && !pickedCar
          ? lineUp.map((one) => ({
              car: one.car,
              paint: one.paint,
              plate: one.plate,
              school: true,
              ...(lanesRest[one.id] ?? one.start),
              pick: frontCars.includes(one) ? one.id : undefined,
            }))
          : undefined,
    [shownBlock, lineUp, lanesRest, pickedCar, frontCars],
  );
  // The level of the course the game was opened on, if it was.
  const level = levelById(s.level) ?? null;
  // Another level, or none: the picker has done its job.
  React.useEffect(() => setLevelsOpen(false), [s.level]);
  // The first drive: nothing graded, so no clock, no stars and no hints.
  const warmup = level?.kind === "warmup";
  // A lesson car or an Easy level: a miss is "not quite", not an examiner.
  // A broken lane rule ends the attempt there too; only the words are kinder.
  const kindly =
    pickedCar != null ||
    (level?.kind === "drive" && level.difficulty === "Easy");
  // Reading or watching: no task, no clock, no joystick.
  const offClock = s.mode !== "drive";
  const nextUp = level ? levelAfter(level) : undefined;
  // After the last free level the way on is the pass, offered on the card.
  const nextNeedsPass = useNextNeedsPass(nextUp);
  const nextRef = React.useRef<string | null>(null);
  nextRef.current = nextUp?.id ?? null;
  // A popup is over the bottom of the screen. On a phone the clock and the
  // minimap step aside for it, so the zoom buttons stay clear above it.
  const sheetUp = s.phase !== "driving";
  // A popup is up, or the leave question: the other controls step back.
  const quiet = sheetUp || leaving;
  const reverseTask = challenge != null && hasReverse(challenge);
  // How to reverse is said at the start of a task. A free drive goes on and
  // on, so there it is said for a while and then the road is left clear.
  const [reverseNote, setReverseNote] = React.useState(true);
  React.useEffect(() => {
    setReverseNote(true);
    if (!free) return;
    const timer = window.setTimeout(() => setReverseNote(false), 12000);
    return () => window.clearTimeout(timer);
  }, [free, s.attempt]);
  const last = s.pos >= s.queue.length - 1;
  // A graded drive ends on the stars (as a lesson does): fetched while it
  // is driven, so they land the moment the pass card shows.
  const graded = !warmup && !free && pickedCar == null && s.mode === "drive";
  const warmStars = graded && s.phase === "driving";
  React.useEffect(() => {
    if (!warmStars) return;
    for (const n of [1, 2, 3] as const) warmMoment(`stars-${n}`);
    warmMoment("chapter");
  }, [warmStars]);

  // Today's drive (`daily-drive.ts`): the one task opened with `&daily=1` on
  // its own day. Its pass is the day's practice done: it is kept, counted,
  // and the pass card says the streak and "See you tomorrow".
  const [params] = useSearchParams();
  const daily =
    !level &&
    challenge != null &&
    isDailyDrive(challenge.id, params.get("daily"), kenyaDay(Date.now()));
  const course = useCourseStart();
  const [dailyStreak, setDailyStreak] = React.useState(0);
  const dailyPass =
    daily && s.phase === "passed" && challenge
      ? `${challenge.id}:${s.attempt}`
      : null;
  React.useEffect(() => {
    if (!dailyPass || !challenge) return;
    const clean = s.taskFaults === 0 && !s.hinted;
    recordDailyPass(challenge.id, clean);
    // The store has counted today by now (`bumpPracticeStreak` on a pass).
    const streak = liveStreak(readPracticeStreak()).days;
    setDailyStreak(streak);
    analytics.dailyDrivePassed({
      challenge_id: challenge.id,
      clean,
      stars: s.lastStars,
      tries: s.tries,
      streak_days: streak,
    });
    // Once a pass: the key changes with every attempt.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dailyPass]);

  // Lock the page behind the overlay, and give the keyboard its shortcuts.
  React.useEffect(() => {
    if (!s.overlayOpen) return;
    const before = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => {
      const store = useBoardStore.getState();
      // A sheet or the More menu closes itself on Escape. It must not take
      // the board with it. Radix marks the key handled as it closes, and
      // React has already re-rendered by now, so the flags below read false.
      if (e.defaultPrevented) return;
      if (heldRef.current.settingsOpen || heldRef.current.levelsOpen) return;
      if (e.key === "Escape") askRef.current();
      if (e.key === "Enter") {
        if (store.phase === "fault") {
          boardFeel("retry");
          store.retry();
        }
        if (store.phase === "passed") {
          // A level's pass card goes on to the next level, not a next task.
          if (!store.level) {
            // The last task's card sounds the round done instead.
            if (store.pos < store.queue.length - 1) boardFeel("next");
            store.next();
          } else if (nextRef.current) {
            boardFeel("next");
            navigate(levelHref(nextRef.current), { replace: true });
          }
        }
        if (store.phase === "watch") {
          boardFeel("next");
          store.resume();
        }
        if (store.phase === "ready" && store.cover) {
          boardFeel("retry");
          store.go();
        }
      }
    };
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = before;
      window.removeEventListener("keydown", onKey);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- navigate is stable
  }, [s.overlayOpen]);

  // The green box of a parking task moves with the parked cars.
  const layout = useParkingLayout();
  const minimap = React.useMemo(
    () =>
      challenge
        ? fullBoardSvg({
            box: taskGoalBox(challenge) ?? undefined,
            seen: seat,
            numbers: false,
            // a blocked way shows on the small map too
            cars: challenge.otherCars
              .filter((other) => other.flipped)
              .map((other) => ({
                x: other.x,
                z: other.z,
                heading: other.heading,
                color: CAR_COLORS.red,
                flipped: true,
              })),
          })
        : "",
    // eslint-disable-next-line react-hooks/exhaustive-deps -- see `layout`
    [challenge, seat, layout],
  );

  const goalBox = React.useMemo(
    () => (challenge ? taskGoalBox(challenge) : null),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- see `layout`
    [challenge, layout],
  );
  /** Back the view off to show the car and the finish together. */
  const peek = () => {
    if (free) {
      // No finish: the whole board, to find the way.
      peekAt({ ...BOUNDS }, seat === "east" || seat === "west");
      return;
    }
    if (!goalBox) return;
    peekAt(
      {
        x0: Math.min(goalBox.x0, car.x - 3),
        x1: Math.max(goalBox.x1, car.x + 3),
        z0: Math.min(goalBox.z0, car.z - 3),
        z1: Math.max(goalBox.z1, car.z + 3),
      },
      seat === "east" || seat === "west",
    );
  };

  const overlay = (
    <div
      data-board-game
      onClickCapture={onBoardClick}
      className="fixed inset-0 z-40 overflow-hidden bg-game text-white"
    >
      {unsupported ? (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-4 px-6 text-center">
          <p className="m-0 max-w-sm text-[15px] leading-snug">
            This phone or browser can't draw the game board. The guides still
            have every lane rule, and the sign trainers work everywhere.
          </p>
          <Button asChild variant="rush">
            {/* a full page load: it leaves the game behind cleanly */}
            <a href="/guides">Read the guides</a>
          </Button>
          <Button variant="paper" onClick={s.exit}>
            Close
          </Button>
        </div>
      ) : (
        <BoardViewer
          challenge={challenge}
          driving={s.phase === "driving"}
          attempt={s.attempt}
          quality={s.settings.quality}
          seat={seat}
          car={drivenCar}
          paint={pickedCar?.paint}
          extraCars={standingCars}
          learning={offClock}
          focus={s.phase === "fault"}
          // Every go at a drive, retries too, opens with a full turn round
          // the car, so the learner sees its paint and the school whose paint
          // it is (owner, 2026-11-21), then, on a phone, a look at where it
          // ends. A lane lesson's line-up car too: it wears the school's
          // paint like any other (owner, 2026-11-22).
          sweep={s.mode === "drive"}
          onUnsupported={() => setUnsupported(true)}
          onPainted={() => setPainted(true)}
          className="absolute inset-0"
        />
      )}

      {/* While the table loads, under the loader: the school sponsoring the board. */}
      {!unsupported && !painted && (
        <SponsorCredit
          sponsor={sponsor}
          lead="Board by"
          place="loader"
          className="pointer-events-auto absolute inset-x-0 bottom-[max(1.5rem,env(safe-area-inset-bottom))] z-30 mx-auto w-fit max-w-[calc(100%-2rem)] rounded-md border border-white/15 bg-white/10 px-3 py-2 text-white"
        />
      )}

      {/* While the table loads there is no task bar yet, so the way out is
          drawn here. Learn and level panels bring their own. */}
      {!unsupported && !painted && s.mode === "drive" && (
        <Button
          variant="game"
          size="icon"
          aria-label="Close"
          onClick={s.exit}
          className="absolute top-[max(0.75rem,env(safe-area-inset-top))] right-3 z-30 sm:top-5 sm:right-6"
        >
          <Icon icon={CloseIcon} size={20} />
        </Button>
      )}

      <BoardFps />
      {/* Ten quiet seconds on a card or sheet: what to tap next pulses, as
          in a lesson. Never while the car is being driven. */}
      <IdleNudge
        targets={boardNudgeTargets}
        off={
          unsupported ||
          !painted ||
          s.phase === "driving" ||
          s.phase === "watch" ||
          settingsOpen ||
          levelsOpen ||
          moreOpen
        }
      />

      {/* The learner can slide and zoom the view, in a drive and off the clock. */}
      {!unsupported && s.phase !== "complete" && (
        <BoardCameraPad
          driving={s.phase === "driving"}
          // In a drive the zoom buttons stand under the minimap instead.
          buttons={offClock}
          buttonsClassName={
            offClock
              ? "top-[max(0.75rem,env(safe-area-inset-top))] sm:top-5"
              : undefined
          }
        />
      )}

      {!unsupported && s.mode === "learn" && (
        <BoardLearn seat={seat} onSettings={() => setSettingsOpen(true)} />
      )}
      {!unsupported && s.mode === "level" && level && (
        <OpenLevelsContext.Provider value={openLevels}>
          <BoardLevel
            key={level.id}
            level={level}
            seat={seat}
            onSettings={() => setSettingsOpen(true)}
          />
        </OpenLevelsContext.Provider>
      )}

      {!unsupported &&
        painted &&
        s.mode === "level" &&
        s.lanes &&
        !settingsOpen && <BoardCarPicks cars={frontCars} onPick={s.pickCar} />}

      {/* The examiner's task, top left. Status and the way out, top right. */}
      {!unsupported && painted && challenge && s.phase !== "complete" && (
        <div
          data-board-hud
          className="pointer-events-none absolute inset-x-0 top-0 z-20 flex items-start justify-between gap-3 px-3 pt-[max(0.75rem,env(safe-area-inset-top))] sm:px-6 sm:pt-5"
        >
          {/* Everything said to the learner while driving stands in this one
              column, one under the other, so nothing lands on anything. */}
          {s.phase === "driving" ? (
            <div
              className={cn(
                "flex max-w-[19rem] min-w-0 flex-1",
                awayForTurn(showing),
              )}
            >
              <HudColumn>
                <TaskCard
                  key={`${challenge.id}-${s.attempt}`}
                  place={
                    free
                      ? "The whole board"
                      : level
                        ? `Level ${level.n} of ${COURSE_LEVELS.length}`
                        : `Task ${s.pos + 1} of ${s.queue.length}`
                  }
                  title={challenge.title}
                  prompt={
                    handedCar
                      ? `${challenge.prompt} Angle bays are for small cars, so you have a car for this one.`
                      : challenge.prompt
                  }
                />
                <TaskHint
                  challenge={challenge}
                  attempt={s.attempt}
                  onNextStep={() => s.hint("next_step")}
                  onShowMe={() => showTheWay("show_me")}
                  bare={warmup || free}
                >
                  {s.notice && !summaryOpen && (
                    <StarLost
                      notice={s.notice}
                      lesson={pickedCar != null || warmup || free}
                    />
                  )}
                  <BoardSignCue active />
                </TaskHint>
              </HudColumn>
            </div>
          ) : (
            <span />
          )}

          <div className="flex shrink-0 flex-col items-end gap-2">
            <div className="pointer-events-auto flex items-center gap-2">
              {/* The whole board as a model on a shelf, the drive going on
                  under it: tap again for the drive's own view. */}
              {!quiet && s.phase === "driving" && <DioramaToggle />}
              {/* A popup owns the screen: only the way out stays beside it. */}
              {!quiet && (
                <DropdownMenu
                  open={moreOpen}
                  onOpenChange={setMoreOpen}
                  // The game stays live under it: a tap on the table closes
                  // the menu and lands where it was aimed.
                  modal={false}
                >
                  <DropdownMenuTrigger asChild>
                    <Button
                      variant="game"
                      size="icon"
                      aria-label="More: restart, settings, zoom"
                      className="data-[state=open]:border-white data-[state=open]:bg-white/15"
                    >
                      <Icon icon={MenuIcon} size={20} />
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent
                    align="end"
                    sideOffset={8}
                    className="w-48 rounded-md border-2 border-white/15 bg-game/95 p-1.5 text-white shadow-none"
                  >
                    <DropdownMenuItem
                      className={moreItem}
                      onSelect={s.restart}
                      data-feel="retry"
                    >
                      <Icon icon={RefreshIcon} size={18} />
                      Restart
                    </DropdownMenuItem>
                    {pickedCar && (
                      <DropdownMenuItem
                        className={moreItem}
                        onSelect={s.putBack}
                      >
                        <Icon icon={ChevronLeftIcon} size={18} />
                        Put it back
                      </DropdownMenuItem>
                    )}
                    {level && (
                      <DropdownMenuItem
                        className={moreItem}
                        onSelect={openLevels}
                      >
                        <Icon icon={GridIcon} size={18} />
                        All levels
                      </DropdownMenuItem>
                    )}
                    {/* The whole board with no task. In place of this drive,
                        as moving between levels is, so Close still leaves
                        the game. */}
                    {!free && (
                      <DropdownMenuItem
                        className={moreItem}
                        onSelect={() =>
                          navigate(freeDriveHref("more_menu"), {
                            replace: true,
                          })
                        }
                      >
                        <Icon icon={GoIcon} size={18} />
                        Free drive
                      </DropdownMenuItem>
                    )}
                    <DropdownMenuItem
                      className={moreItem}
                      onSelect={() => setSettingsOpen(true)}
                    >
                      <Icon icon={SettingsIcon} size={18} />
                      Settings
                    </DropdownMenuItem>
                    <DropdownMenuSeparator className="mx-0 my-1.5 bg-white/15" />
                    {/* Zoom keeps the menu open, for a few taps in a row. */}
                    <div className="flex gap-1">
                      {zoomActions(true).map((action) => (
                        <DropdownMenuItem
                          key={action.label}
                          aria-label={action.label}
                          className={cn(moreItem, "flex-1 justify-center px-0")}
                          onSelect={(e) => {
                            e.preventDefault();
                            action.run();
                          }}
                        >
                          <Icon icon={action.icon} size={20} />
                        </DropdownMenuItem>
                      ))}
                    </div>
                  </DropdownMenuContent>
                </DropdownMenu>
              )}
              <Button
                variant="game"
                size="icon"
                aria-label="Close"
                onClick={askToLeave}
              >
                <Icon icon={CloseIcon} size={20} />
              </Button>
            </div>
            {/* Free drive: the clock, the count, and the way to finish. On a
                phone they stack, so the task column keeps its width. */}
            {free && (
              <div
                className={cn(
                  "pointer-events-auto flex flex-col items-end gap-2 sm:flex-row sm:items-center",
                  sheetUp && "max-sm:hidden",
                  awayForTurn(showing),
                )}
              >
                <div
                  data-free-tally
                  role="status"
                  className="flex items-center gap-2 rounded-md border-2 border-white/15 bg-game/85 px-2.5 py-1.5 font-mono text-[12px] font-bold"
                >
                  <Clock
                    running={s.phase === "driving" && !held}
                    key={s.attempt}
                  />
                  {(() => {
                    const n = rulesBroken(s.freeLog).length;
                    return (
                      <span className={n ? "text-game-gold" : "text-white/80"}>
                        <span className="sm:hidden">
                          {n === 0 ? "Clean" : `${n} broken`}
                        </span>
                        <span className="max-sm:hidden">
                          {n === 0
                            ? "No rules broken"
                            : `${n} ${n === 1 ? "rule" : "rules"} broken`}
                        </span>
                      </span>
                    );
                  })()}
                </div>
                <Button
                  variant="game-gold"
                  onClick={() => setSummaryOpen(true)}
                  className="px-3.5 text-[13.5px] font-bold"
                >
                  Finish
                </Button>
              </div>
            )}
            {/* A car from a line-up is a lesson: no clock, no stars. */}
            {!pickedCar && !warmup && !free && (
              <div
                className={cn(
                  "flex items-center gap-2 rounded-md border-2 border-white/15 bg-game/85 px-2.5 py-1.5 font-mono text-[12px] font-bold",
                  sheetUp && "max-sm:hidden",
                  awayForTurn(showing),
                )}
              >
                <Clock
                  running={s.phase === "driving" && !held}
                  key={s.attempt}
                />
                {/* Off its route the drive cannot pass, so there are no stars to show. */}
                {s.offRoute ? (
                  <span
                    role="status"
                    data-msg="off-route"
                    className="rounded-sm bg-game-gold px-1.5 py-0.5 text-[10px] tracking-widest text-game-gold-foreground uppercase"
                  >
                    Off route
                  </span>
                ) : (
                  <Stars count={liveStars(s.faults, s.hinted)} />
                )}
              </div>
            )}
            {(goalBox || free) && (
              <div
                className={cn(sheetUp && "max-sm:hidden", awayForTurn(showing))}
              >
                <Minimap
                  svg={minimap}
                  live={s.phase === "driving"}
                  seat={seat}
                  finish={
                    goalBox
                      ? {
                          x: (goalBox.x0 + goalBox.x1) / 2,
                          z: (goalBox.z0 + goalBox.z1) / 2,
                        }
                      : undefined
                  }
                  onPeek={peek}
                />
              </div>
            )}
          </div>
        </div>
      )}

      {/* During the turn round the car: whose car it is. */}
      {!unsupported &&
        showing &&
        s.mode === "drive" &&
        sponsor?.livery?.cars[drivenCar] && (
          <SponsorCredit
            sponsor={sponsor}
            lead="Car by"
            place="showcase"
            // At the bottom edge, where the joystick was: clear of the car.
            className="dr-rise pointer-events-auto absolute inset-x-0 bottom-[max(1.5rem,env(safe-area-inset-bottom))] z-30 mx-auto w-fit max-w-[calc(100%-2rem)] gap-2.5 rounded-md border border-white/15 bg-black/55 px-4 py-2.5 text-[15px] text-white backdrop-blur-sm"
          />
        )}

      {/* First drive only: three short tips, one at a time. */}
      {!unsupported &&
        painted &&
        coaching &&
        !warmup &&
        !free &&
        s.mode === "drive" &&
        s.phase === "driving" &&
        !showing &&
        !held && (
          <div
            role="status"
            className="dr-rise absolute inset-x-0 bottom-[calc(13.5rem+env(safe-area-inset-bottom))] z-30 mx-auto w-[min(19rem,calc(100%-1.5rem))] rounded-md border-2 border-game-gold-foreground bg-game-gold p-3 text-game-gold-foreground shadow-[0_6px_0_rgba(0,0,0,0.45)]"
          >
            <p className="m-0 text-[14px] leading-snug font-bold">
              {COACH_STEPS[coachStep]}
            </p>
            <div className="mt-2 flex items-center justify-between gap-3">
              <span className="font-mono text-[10.5px] font-bold tracking-widest uppercase">
                Tip {coachStep + 1} of {COACH_STEPS.length}
              </span>
              <span className="flex items-center gap-1">
                {coachStep < COACH_STEPS.length - 1 && (
                  <Button
                    variant="ghost"
                    onClick={endCoach}
                    className="px-3 font-mono text-[11px] font-bold tracking-widest text-game-gold-foreground uppercase underline underline-offset-4 hover:bg-black/10 focus-visible:outline-game-gold-foreground"
                  >
                    Skip
                  </Button>
                )}
                <Button
                  variant="game"
                  onClick={() =>
                    coachStep < COACH_STEPS.length - 1
                      ? setCoachStep((n) => n + 1)
                      : endCoach()
                  }
                  className="border-transparent bg-game-gold-foreground px-4 font-mono text-[11px] font-bold tracking-widest uppercase hover:bg-game"
                >
                  {coachStep < COACH_STEPS.length - 1 ? "Next" : "Got it"}
                </Button>
              </span>
            </div>
          </div>
        )}

      {!unsupported &&
        painted &&
        challenge &&
        !free &&
        s.phase === "driving" &&
        !settingsOpen && (
          <div className={awayForTurn(showing)}>
            <BoardFinishCue parks={taskParks(challenge)} onPeek={peek} />
          </div>
        )}
      {!unsupported && painted && s.mode === "drive" && (
        <div className={awayForTurn(showing)}>
          <BoardControls
            active={s.phase === "driving" && !held && !showing}
            reverse={reverseTask}
            quietHint={coaching && !warmup}
            nudge={warmup}
            onFirstPush={
              warmup && challenge
                ? (first) =>
                    analytics.boardFirstMove({
                      challenge_id: challenge.id,
                      ...first,
                    })
                : undefined
            }
            note={
              reverseTask && reverseNote
                ? "To reverse: stop, pull the joystick back and hold it. The back of the car goes where you point."
                : undefined
            }
          />
        </div>
      )}
      {!unsupported &&
        painted &&
        s.mode === "drive" &&
        s.phase === "driving" &&
        !held &&
        !free &&
        !(coaching && !warmup) && (
          <StuckChip key={s.attempt} onRestart={s.restart} />
        )}
      {levelsAsked && level && (
        <React.Suspense fallback={null}>
          <BoardLevelsSheet
            open={levelsOpen}
            onOpenChange={setLevelsOpen}
            level={level}
          />
        </React.Suspense>
      )}
      <BoardSettingsSheet
        open={settingsOpen}
        onOpenChange={setSettingsOpen}
        seat={seat}
        car={boardCar}
      />

      {/* Free drive's finish: what was broken, and where to go from here. */}
      {free && summaryOpen && s.phase === "driving" && (
        <BoardFreeSummary
          log={s.freeLog}
          seconds={elapsedSeconds()}
          onKeepDriving={() => setSummaryOpen(false)}
          onNewDrive={() => s.freeDrive("summary")}
          onClose={s.exit}
        />
      )}

      {/* Leaving mid-drive: one question, so a slip of the thumb costs nothing. */}
      {leaving && s.phase === "driving" && (
        <BoardSheet
          tone="ask"
          strip="Before you go"
          role="alertdialog"
          aria-labelledby="board-leave-title"
        >
          <h2
            id="board-leave-title"
            className="m-0 font-display text-[clamp(22px,5.5vw,28px)] leading-none font-extrabold tracking-tight uppercase"
          >
            Close the board?
          </h2>
          <p className="m-0 text-[13.5px] leading-snug text-ink-2">
            The tasks you have passed are saved. This one starts again next
            time.
          </p>
          <div className="flex gap-2 [&>*]:flex-1">
            <Button
              variant="rush"
              size="lg"
              onClick={() => setLeaving(false)}
              autoFocus
            >
              Keep driving
            </Button>
            <Button variant="paper" size="lg" onClick={askToLeave}>
              Close
            </Button>
          </div>
        </BoardSheet>
      )}

      {/* Stopped by the referee: the rule, and another go. */}
      {s.phase === "fault" && s.fault && (
        <BoardSheet
          tone="fault"
          strip={
            s.missed
              ? "Not a pass"
              : kindly
                ? "Not quite"
                : "The examiner stopped you"
          }
          role="alertdialog"
          aria-labelledby="board-fault-title"
        >
          <h2
            id="board-fault-title"
            className="m-0 font-display text-[clamp(22px,5.5vw,28px)] leading-none font-extrabold tracking-tight uppercase"
          >
            {s.missed ? "You left the route" : faultTip(s.fault).title}
          </h2>
          {challenge && !free && (
            <p className="m-0 text-[13px] leading-snug text-ink-2">
              You were asked: {challenge.prompt}
            </p>
          )}
          <BoardFaultTip tip={faultTip(s.fault)} offRoute={s.missed} />
          {s.missed && s.lastScore != null && (
            <p className="m-0 text-[13.5px] leading-snug font-semibold text-ink">
              Score {scorePercent(s.lastScore)}%. Not saved. You reached the
              box, but not by the way you were asked to go.
            </p>
          )}
          <p className="m-0 flex items-center gap-2 text-[12.5px] leading-snug font-semibold text-ink-2">
            <span
              aria-hidden
              className="inline-block h-1.5 w-7 shrink-0 rounded-full bg-game-wrong"
            />
            The line on the table is the way you drove.
          </p>
          <Button
            variant="rush"
            size="lg"
            className="w-full"
            onClick={s.retry}
            autoFocus
            data-feel="retry"
            data-primary
            data-nudge
          >
            <Icon icon={RefreshIcon} size={16} />
            Try again
          </Button>
          {!free && (
            <Button
              variant="ink"
              className="w-full"
              onClick={() => showTheWay("after_fault")}
              data-feel="show"
            >
              <Icon icon={PlayIcon} size={14} />
              Watch the right way
            </Button>
          )}
          <Button
            variant="quiet"
            onClick={pickedCar ? s.putBack : s.exit}
            className="w-full text-[13.5px]"
          >
            {pickedCar ? "Back to the cars" : "Close"}
          </Button>
          {level && !pickedCar && (
            <Button
              variant="quiet"
              onClick={openLevels}
              className="-mt-2 w-full text-[13.5px]"
            >
              All levels
            </Button>
          )}
        </BoardSheet>
      )}

      {s.phase === "watch" && (
        <WatchCard wrongStep={wrongStep} onDone={s.resume} />
      )}

      {/* A done driving level, opened again: its cover, as a finished
          lesson's. The car waits on its start line under it. */}
      {s.phase === "ready" && s.cover && challenge && level && (
        <DriveCover
          level={level}
          challenge={challenge}
          onRedo={s.go}
          onWatch={challengeRoute(challenge) ? watchAgain : undefined}
          onLevels={openLevels}
        />
      )}

      {/* Three stars get the confetti, as a lesson's do. */}
      {s.phase === "passed" && graded && s.lastStars === 3 && (
        <div className="pointer-events-none absolute inset-0 z-40 grid place-items-center">
          <LottieMoment
            name="chapter"
            className="aspect-square w-[min(100vw,30rem)]"
          />
        </div>
      )}

      {/* Watching the drive back: the share moment, the card out of the way. */}
      {s.phase === "passed" && challenge && watching && (
        <div className="pointer-events-auto absolute inset-x-0 bottom-0 z-30 flex flex-col items-center gap-2 px-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
          <p className="m-0 rounded-md bg-game/85 px-3 py-1.5 text-center text-[13px] leading-snug font-semibold text-white">
            Your drive, from the board's cameras.
          </p>
          <div className="flex w-full max-w-sm gap-2">
            <ShareButton
              surface="board_replay"
              payload={{ kind: "board", total: 1, firstTry: 1 }}
              className="flex-1"
            />
            <Button
              variant="paper"
              size="lg"
              className="flex-1"
              onClick={stopReplay}
            >
              Done
            </Button>
          </div>
        </div>
      )}

      {s.phase === "passed" && challenge && !watching && (
        <BoardSheet
          tone="pass"
          role="status"
          className={warmup ? undefined : "max-h-[80dvh]"}
          strip={
            warmup ? (
              "Done"
            ) : (
              <>
                {level ? `Level ${level.n} passed` : "Passed"}
                <Stars count={s.lastStars} />
              </>
            )
          }
        >
          {warmup || s.lastScore == null ? (
            <h2 className="m-0 font-display text-[clamp(22px,5.5vw,28px)] leading-none font-extrabold tracking-tight uppercase">
              {warmup ? "You can drive it." : challenge.title}
            </h2>
          ) : (
            <DriveResult
              challenge={challenge}
              eyebrow={level ? level.title : challenge.title}
              heading={
                s.taskFaults === 0
                  ? s.hinted
                    ? "Passed, with a hint."
                    : "Clean, first try."
                  : s.tries > 1
                    ? `Passed on try ${s.tries}.`
                    : "Passed."
              }
              stars={s.lastStars}
              score={s.lastScore}
              bestBefore={s.lastBestBefore}
              seconds={s.lastSeconds}
              par={s.lastPar}
            />
          )}
          {daily && (
            <p
              role="status"
              className="m-0 flex items-center gap-2 text-[14.5px] leading-snug font-bold text-ink"
            >
              <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-kenya-green text-kenya-green-foreground">
                <Icon icon={CheckIcon} size={14} />
              </span>
              Today's drive is done.{" "}
              {dailyStreak > 1
                ? `Day ${dailyStreak} in a row.`
                : "Day 1 of your streak."}{" "}
              See you tomorrow.
            </p>
          )}
          <p className="m-0 text-[13.5px] leading-snug text-ink-2">
            {warmup
              ? "Push to go, let go to stop. That is all the control there is. Now learn the board you will drive on."
              : s.taskFaults > 0
                ? `You got there with ${s.taskFaults} ${s.taskFaults === 1 ? "mistake" : "mistakes"}. ${level || daily ? "Drive it again for a better score, or carry on." : "It will come back in a later round."}`
                : s.hinted
                  ? level || daily
                    ? "You got there with help. Try it again on your own, or carry on."
                    : "You got there with help. It will come back in a later round, to do on your own."
                  : `${
                      taskParks(challenge)
                        ? "In the bay, inside the lines and straight."
                        : isRouteTask(challenge)
                          ? "Right way, right lane, and you stopped in the box."
                          : "Right lane, right exit, and you stopped in the box."
                    }${s.lastSeconds > s.lastPar ? " Over par: a quicker drive scores more." : ""}`}
          </p>
          {s.lastWay && (
            <div
              data-msg="other-way"
              className="space-y-1.5 border-2 border-ink bg-paper-2 p-3 text-left"
            >
              <p className="m-0 text-[14px] leading-snug font-bold text-ink">
                {s.lastWay === "longer"
                  ? "Passed another correct way. Rule 1 picks a shorter one."
                  : "Passed another correct way, just as good."}
              </p>
              <p className="m-0 flex items-center gap-2 text-[12.5px] leading-snug font-semibold text-ink-2">
                <span
                  aria-hidden
                  className="inline-block h-1.5 w-7 shrink-0 rounded-full"
                  style={{ background: ROUTE_COLOR }}
                />
                {s.lastWay === "longer"
                  ? "The yellow line is the shortest correct route, the one an examiner wants. It cost 15%."
                  : "The yellow line is the way the route rules pick."}
              </p>
              <p className="m-0 flex items-center gap-2 text-[12.5px] leading-snug font-semibold text-ink-2">
                <span
                  aria-hidden
                  className="inline-block h-1.5 w-7 shrink-0 rounded-full bg-game-wrong"
                />
                The red line is the way you drove.
              </p>
            </div>
          )}
          {level && <LevelCheer level={level} className="text-ink" />}
          {level && nextUp && nextNeedsPass && <FreeDoneOffer next={nextUp} />}
          {level && nextUp && !nextNeedsPass && (
            <Button
              asChild
              variant="rush"
              size="lg"
              className="h-auto min-h-12 w-full py-2 text-center leading-snug whitespace-normal"
            >
              <Link
                to={levelHref(nextUp.id)}
                replace
                data-feel="next"
                data-primary
                data-nudge
              >
                Next: level {nextUp.n}, {nextUp.title}
              </Link>
            </Button>
          )}
          {/* Not after the first drive: that is only push to go. The test
              plan, or the date asked for, or else the install nudge. */}
          {level && !warmup && (
            <LevelTestNote
              levelId={level.id}
              surface="level_passed"
              onDark={false}
            />
          )}
          {level && !warmup && (
            <DailyDriveLink surface="level_passed" onDark={false} />
          )}
          {/* Wraps on a phone: Share drops to its own full-width row. */}
          <div className="flex flex-wrap gap-2">
            {level ? (
              <Button
                variant="paper"
                size="lg"
                className="flex-1"
                onClick={openLevels}
              >
                <Icon icon={GridIcon} size={16} />
                All levels
              </Button>
            ) : daily ? (
              // The day's drive is done: on with the course.
              <Button asChild variant="rush" size="lg" className="flex-1">
                <Link to={course.href} replace autoFocus>
                  {course.label}
                </Link>
              </Button>
            ) : (
              <Button
                variant="rush"
                size="lg"
                className="flex-1"
                onClick={s.next}
                autoFocus
                // The last task's card sounds the round done instead.
                data-feel={last ? "none" : "next"}
                data-primary
                data-nudge
              >
                {last ? "See how you did" : "Next task"}
              </Button>
            )}
            {/* A clean pass is the moment worth sending to someone. */}
            {s.taskFaults === 0 && !s.hinted && !warmup && (
              <ShareButton
                surface="board_task_passed"
                payload={{ kind: "board", total: 1, firstTry: 1 }}
                className="flex-1"
              />
            )}
          </div>
          {/* The drive again from the board's cameras, to keep or send. */}
          {!warmup && lastDrive.replay && (
            <Button
              variant="quiet"
              onClick={() => watchDrive()}
              className="w-full text-[13.5px]"
            >
              <Icon icon={PlayIcon} size={16} />
              Watch your drive
            </Button>
          )}
          {/* A level's own redo, under everything to do next, as a lesson's. */}
          {level && (
            <Button
              variant="quiet"
              onClick={() => s.startLevel(level.id, { cover: false })}
              className="w-full text-[13.5px]"
            >
              <Icon icon={RefreshIcon} size={16} />
              {warmup
                ? "Again"
                : s.lastScore != null && scorePercent(s.lastScore) >= 100
                  ? "Drive it again"
                  : "Redo for a better score"}
            </Button>
          )}
        </BoardSheet>
      )}

      {s.phase === "complete" && (
        <React.Suspense fallback={null}>
          <TrainerResultCard
            trainer="board"
            selfGraded
            scope="round"
            signsTotal={s.queue.length}
            recalled={s.queue.length}
            firstTry={s.runClean.length}
            missed={s.runFaulted.map((id) => ({
              id,
              name: BOARD_CHALLENGES.find((c) => c.id === id)?.title ?? id,
            }))}
            poolTotal={POOL}
            counts={signCounts(s.progress, BOARD_CHALLENGE_IDS)}
            bestStreak={s.runBestStreak}
            summary={
              s.runFaulted.length > 0
                ? `${s.runClean.length} of ${s.queue.length} tasks clean. These rules stopped you:`
                : s.runClean.length === s.queue.length
                  ? "Every task on the first try."
                  : `${s.runClean.length} of ${s.queue.length} tasks clean. The rest took a hint.`
            }
            missedSlot={
              <ul className="m-0 grid list-none gap-1.5 p-0 text-left">
                {s.runFaultRules.map((id) => (
                  <li
                    key={id}
                    className="border-2 border-ink bg-paper-2 px-3 py-2 text-[13px] leading-snug font-semibold text-ink"
                  >
                    {faultRule(id)}
                  </li>
                ))}
              </ul>
            }
            nextLabel="Drive another round"
            crossLink={{
              to: "/road-signs/pelican",
              label: "Learn the signs on the board",
            }}
            share={{
              surface: "board_complete",
              payload: {
                kind: "board",
                total: s.queue.length,
                firstTry: s.runClean.length,
              },
            }}
            footerSlot={
              <SponsorReadyCard
                sponsor={sponsor}
                ready={
                  s.queue.length > 0 && s.runClean.length === s.queue.length
                }
              />
            }
            onDrill={() => s.start(s.runFaulted)}
            onNext={() => s.start()}
            onResetMastery={s.resetProgress}
            onExit={s.exit}
          />
        </React.Suspense>
      )}
    </div>
  );

  return mounted && s.overlayOpen ? createPortal(overlay, document.body) : null;
}

/** The diorama view's button: the whole board, then back to the drive. */
function DioramaToggle() {
  const on = React.useSyncExternalStore(
    subscribeDiorama,
    () => cam.diorama,
    () => false,
  );
  // Leaving the drive leaves the diorama too.
  React.useEffect(() => () => setDiorama(false), []);
  return (
    <Button
      variant="game"
      size="icon"
      aria-label={on ? "Back to the drive's view" : "See the whole board"}
      aria-pressed={on}
      onClick={() => setDiorama(!on)}
      className="aria-pressed:border-white aria-pressed:bg-white/15"
    >
      <Icon icon={on ? FocusIcon : GridIcon} size={20} />
    </Button>
  );
}
