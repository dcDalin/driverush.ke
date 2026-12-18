/**
 * The joystick's words and room, in the page: the line of guidance over the
 * stick, "Reverse" as the gear comes in, and the band along the bottom of the
 * screen the stick floats in. The stick itself is 3D, drawn in the table's
 * canvas (`table/drive-stick.tsx`, drei `Hud`): this keeps the room for it,
 * says where (`stick-hud.ts`), and turns it on and off.
 *
 * Push it toward where you want the car to go on the screen, further to go
 * faster, and let go to stop. Up is always away from you, whichever side of
 * the table you stand at. On a computer the arrow keys (and WASD) steer the
 * car itself (drei `KeyboardControls`, in the canvas), and holding Shift
 * drives gently, for parking.
 *
 * With `nudge` on (the first drive), a stick nobody has pushed shows how:
 * as soon as it comes alive, or as soon as a tap lands anywhere without a
 * push, the resting knob slides the way the car faces and back, with a ring
 * round it. Most learners who left the first drive had never moved the car.
 */
import { cn } from "@workspace/ui/lib/utils";
import * as React from "react";

import { resetInput, view } from "~/lib/board/runtime";
import {
  resetStickHud,
  setStickLayout,
  setStickLive,
  startNudge,
  useStickHud,
} from "~/lib/board/stick-hud";

/**
 * How long an unpushed stick waits before it shows how to push it, ms: only
 * the moment it takes to appear (owner, 2026-12-16). It waited 3 seconds, and
 * in the 30 days to 16 Dec 2026 85% of first drives still needed the nudge,
 * the median learner taking 8 seconds to move the car.
 */
const NUDGE_AFTER = 600;

export function BoardControls({
  active,
  reverse = false,
  note,
  quietHint = false,
  nudge = false,
  onFirstPush,
}: {
  active: boolean;
  /** Show how to push the stick when it sits unpushed (the first drive). */
  nudge?: boolean;
  /** The stick was pushed for the first time: how long it took, and with what. */
  onFirstPush?: (first: {
    ms: number;
    input: "touch" | "keys";
    nudged: boolean;
  }) => void;
  /** The first-drive tips are saying it, so the line here stays quiet. */
  quietHint?: boolean;
  /** The task has a reverse gear: say when it is coming in, and when it is in. */
  reverse?: boolean;
  /** Guidance for this task, shown once the first-push hint has gone. */
  note?: string;
}) {
  const band = React.useRef<HTMLDivElement>(null);
  const rest = React.useRef<HTMLDivElement>(null);
  const gear = React.useRef<HTMLParagraphElement>(null);
  const pushed = useStickHud((s) => s.pushed);
  const nudging = useStickHud((s) => s.nudging);
  // Shown until the learner has pushed the knob once.
  const hint = pushed === null;

  // The stick is live while the learner may drive. A fresh drive starts
  // unpushed; leaving lets go of everything.
  React.useEffect(() => {
    setStickLive(active, nudge);
    if (!active) resetInput();
  }, [active, nudge]);
  React.useEffect(() => {
    resetStickHud();
    return () => {
      setStickLive(false, false);
      resetStickHud();
      resetInput();
    };
  }, []);

  // Where the stick goes: the band a thumb may land in, and the middle of
  // the resting stick, measured whenever the page's shape changes.
  React.useLayoutEffect(() => {
    const measure = () => {
      const b = band.current?.getBoundingClientRect();
      const r = rest.current?.getBoundingClientRect();
      if (!b || !r) return;
      setStickLayout({
        band: { x0: b.left, y0: b.top, x1: b.right, y1: b.bottom },
        rest: { x: r.left + r.width / 2, y: r.top + r.height / 2 },
      });
    };
    measure();
    const watch = new ResizeObserver(measure);
    if (band.current) watch.observe(band.current);
    window.addEventListener("resize", measure);
    return () => {
      watch.disconnect();
      window.removeEventListener("resize", measure);
    };
  }, []);

  // The first push: how long it took from when the stick came alive (the
  // opening turn round the car, or a sheet over the table, is not time
  // spent not knowing what to do), and with what.
  const aliveAt = React.useRef<number | null>(null);
  const nudged = React.useRef(false);
  const firstPush = React.useRef(onFirstPush);
  firstPush.current = onFirstPush;
  const told = React.useRef(false);
  React.useEffect(() => {
    if (active && pushed === null) aliveAt.current = performance.now();
  }, [active, pushed]);
  React.useEffect(() => {
    if (nudging) nudged.current = true;
  }, [nudging]);
  React.useEffect(() => {
    if (!pushed || told.current || aliveAt.current === null) return;
    told.current = true;
    firstPush.current?.({
      ms: Math.round(performance.now() - aliveAt.current),
      input: pushed,
      nudged: nudged.current,
    });
  }, [pushed]);

  // The first drive: an unpushed stick shows how to push it as soon as it
  // appears, or straight away when a tap lands with no push (on the car, the
  // road, or the stick without dragging it).
  React.useEffect(() => {
    if (!nudge || !active || pushed) return;
    const wait = window.setTimeout(startNudge, NUDGE_AFTER);
    // After the thumb lifts, so a push that is under way is never nudged.
    const tapped = () => window.setTimeout(startNudge, 0);
    window.addEventListener("pointerup", tapped);
    return () => {
      window.clearTimeout(wait);
      window.removeEventListener("pointerup", tapped);
    };
  }, [nudge, active, pushed]);

  // Reverse gear takes a moment of holding back to come in. Say so, so the
  // learner knows the car heard them, and say when it is in.
  React.useEffect(() => {
    const el = gear.current;
    if (!el) return;
    if (!active || !reverse) {
      el.style.opacity = "0";
      return;
    }
    let frame = 0;
    let said = "";
    const look = () => {
      frame = requestAnimationFrame(look);
      const text = view.reversing
        ? "Reverse"
        : view.backing > 0
          ? "Keep holding to reverse"
          : "";
      if (text === said) return;
      said = text;
      if (text) el.textContent = text;
      el.style.opacity = text ? "1" : "0";
    };
    frame = requestAnimationFrame(look);
    return () => cancelAnimationFrame(frame);
  }, [active, reverse]);

  return (
    <div
      data-board-stick
      className={cn(
        "pointer-events-none absolute inset-x-0 bottom-0 z-20 flex flex-col items-center gap-1 pb-[max(0.75rem,env(safe-area-inset-bottom))] transition-opacity duration-200 sm:pb-6",
        active ? "opacity-100" : "opacity-0",
      )}
    >
      {/* One line of guidance, and no box at all once it has been read: the
          road above the joystick is where the car is. */}
      {((hint && !quietHint) || note) && (
        <p
          key={hint ? (nudging ? "nudge" : "hint") : "note"}
          className="dr-rise m-0 max-w-[17rem] rounded-2xl bg-surface px-3 py-1.5 text-center text-[12.5px] leading-snug font-semibold text-ink"
        >
          {hint && !quietHint ? (
            nudging ? (
              <>
                <span className="pointer-fine:hidden">
                  Put your thumb on the knob and push it the way the car faces.
                </span>
                <span className="hidden pointer-fine:inline">
                  Drag the knob the way the car faces, or press the up arrow.
                </span>
              </>
            ) : (
              "Push toward where you want to go. Let go to stop."
            )
          ) : (
            note
          )}
        </p>
      )}
      <p
        ref={gear}
        role="status"
        className="m-0 rounded-full bg-ink px-3 py-1 text-center font-display text-[12px] font-bold tracking-wider text-paper uppercase opacity-0 transition-opacity duration-150"
      />

      {/* Anywhere in this band, a thumb gets a stick right under it (the
          stick is drawn in the table's canvas; touches go through to it).
          On a phone it is the whole width; on a wide screen, the middle. */}
      <div className="absolute inset-x-0 bottom-0 h-[15rem]">
        <div
          ref={band}
          role="application"
          aria-label="Joystick. Put your thumb anywhere along the bottom and push toward where you want the car to go, and let go to stop. On a computer, the up arrow drives on, left and right turn, and down brakes and backs up; W, A, S and D work too. Hold Shift to go slowly."
          className="relative mx-auto h-full w-full max-w-[28rem]"
        />
      </div>
      {/* The room the stick rests in, where a thumb should go. */}
      <div ref={rest} aria-hidden className="size-[12.5rem]" />
    </div>
  );
}
