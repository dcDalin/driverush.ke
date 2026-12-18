/**
 * The board's place in a lesson step plays as a theory scene does (owner,
 * 2026-12-04: one app, the same guided discovery on the 3D table): theory's
 * own pieces, driven by the board's stage and camera director.
 *
 *  - `useBoardGate`: the answers wait, blurred, until the table is drawn
 *    ("Setting up the board") and the look the learner is asked to watch
 *    is over ("Watch the board first"), as `answer-gate.tsx` for a scene;
 *  - `BoardScene`: the slot, glowing amber with theory's "your turn" pill
 *    (`SceneCue`) while it asks, which the idle nudge also finds;
 *  - `BoardControls`: Watch again and ½× over the table, once there is
 *    something to watch, never while the learner decides;
 *  - `BoardCaption`: one short line over the table for the step of the
 *    route the car is making (`captionFor`), only after answering.
 */
import { Icon } from "@workspace/ui/components/icons/icon";
import { RefreshIcon } from "@workspace/ui/components/icons/icons";
import { Button } from "@workspace/ui/components/ui/button";
import { cn } from "@workspace/ui/lib/utils";
import * as React from "react";

import { onShotEnd } from "~/lib/board/director";
import { useStage } from "~/lib/board/stage";
import { captionFor } from "~/lib/lesson/board-plan";

import { type SceneAsk, SceneCue } from "../world3d/scene-cue";
import { BoardSlot } from "./board-frame";

/** Nothing waits longer than this on a look (a hidden tab draws nothing). */
const MOST_WAIT_MS = 7000;

/**
 * Watch first, then answer, for a board block. `shown` is the table drawn
 * (or given up on); `watchFirst(shot)` holds the answers until the camera
 * director has played that shot (`onShotEnd`). A settled or preview block
 * never waits.
 */
export function useBoardGate({
  shown,
  settled,
}: {
  shown: boolean;
  settled: boolean;
}) {
  const [watching, setWatching] = React.useState(false);
  const stop = React.useRef<(() => void) | null>(null);
  const watchFirst = React.useCallback((shot: string) => {
    stop.current?.();
    setWatching(true);
    const done = () => {
      stop.current?.();
      stop.current = null;
      setWatching(false);
    };
    // Listening before the shot can end, even with less motion asked for.
    const off = onShotEnd((name) => {
      if (name === shot) done();
    });
    const timer = window.setTimeout(done, MOST_WAIT_MS);
    stop.current = () => {
      off();
      window.clearTimeout(timer);
    };
  }, []);
  React.useEffect(() => () => stop.current?.(), []);
  const reason = settled
    ? null
    : !shown
      ? "Setting up the board"
      : watching
        ? "Watch the board first"
        : null;
  return { reason, open: reason === null, watchFirst };
}

/** The table in a step, with theory's "your turn" while it asks. */
export function BoardScene({
  slotRef,
  label,
  ask,
  top,
  children,
  className,
}: {
  slotRef: React.RefObject<HTMLDivElement | null>;
  label: string;
  /** What the learner is asked to do now, or null. */
  ask?: SceneAsk | null;
  /** Over the top of the table: the controls, a caption. */
  top?: React.ReactNode;
  children?: React.ReactNode;
  className?: string;
}) {
  return (
    <BoardSlot
      slotRef={slotRef}
      label={label}
      waiting={Boolean(ask)}
      className={className}
    >
      {children}
      {top}
      {ask ? <SceneCue ask={ask} /> : null}
    </BoardSlot>
  );
}

/**
 * Watch again and slow motion (theory's `SceneControls`), for the stage's
 * playback: `replay` starts the drive again from where it is meant to.
 */
export function BoardControls({
  replay,
  rate,
  className,
}: {
  replay: () => void;
  /** The usual speed, which ½× halves. */
  rate: number;
  className?: string;
}) {
  const now = useStage((s) => s.rate);
  const slow = now < rate;
  return (
    <div className={cn("absolute top-2 right-2 z-10 flex gap-1.5", className)}>
      <Button
        size="icon-sm"
        variant="paper"
        aria-label="Watch again"
        title="Watch again"
        onClick={replay}
      >
        <Icon icon={RefreshIcon} size={16} />
      </Button>
      <Button
        size="icon-sm"
        variant={slow ? "amber" : "paper"}
        aria-label={slow ? "Normal speed" : "Slow motion"}
        aria-pressed={slow}
        title={slow ? "Normal speed" : "Slow motion"}
        onClick={() => useStage.getState().setRate(slow ? rate : rate / 2)}
        className="w-auto px-2 text-[12px] font-bold tabular-nums"
      >
        ½×
      </Button>
    </div>
  );
}

/**
 * The line for the step the car is making, over the table (theory's
 * `SceneCaption`): one at a time, as the car reaches each move.
 */
export function BoardCaption({
  active,
  className,
}: {
  /** Teaching now: after the answer, never while deciding. */
  active: boolean;
  className?: string;
}) {
  const step = useStage((s) =>
    s.route && s.playing ? (s.route.steps[s.step] ?? null) : null,
  );
  const text = active && step ? captionFor(step) : null;
  return (
    <div
      className={cn(
        "pointer-events-none absolute inset-x-0 top-2 z-10 flex justify-center px-14",
        className,
      )}
      aria-live="polite"
    >
      {text ? (
        <span
          key={text}
          className="board-caption-pill rounded-full bg-amber px-3 py-1 text-center text-[12px] font-semibold text-amber-foreground shadow-md sm:text-[13px]"
        >
          {text}
        </span>
      ) : null}
    </div>
  );
}
