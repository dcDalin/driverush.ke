/**
 * Where the task ends, said over the table while the learner drives. With the
 * finish on screen, a flag stands over it. With it off screen, which on a
 * phone is most of the time, a button sits at the edge of the view on the side
 * the finish lies, with an arrow and how far it is. Pressing it backs the view
 * off to show the car and the finish together.
 *
 * The scene works out where the finish is on the screen (`stage.ts`'s
 * `finish`). This moves the two markers with transforms, once a frame, so
 * driving never re-renders React.
 */
import { Icon } from "@workspace/ui/components/icons/icon";
import {
  ArrowRightIcon,
  FinishIcon,
} from "@workspace/ui/components/icons/icons";
import * as React from "react";

import { blockSpots, finish } from "~/lib/board/stage";

const EDGE = 10;

export function BoardFinishCue({
  parks,
  onPeek,
}: {
  /** The task ends in a parking bay. */
  parks: boolean;
  /** Show the car and the finish together. */
  onPeek: () => void;
}) {
  const root = React.useRef<HTMLDivElement>(null);
  const flag = React.useRef<HTMLDivElement>(null);
  const chip = React.useRef<HTMLButtonElement>(null);
  const arrow = React.useRef<HTMLSpanElement>(null);
  const metres = React.useRef<HTMLSpanElement>(null);

  React.useEffect(() => {
    let frame = 0;
    let n = 0;
    // The clear part of the view: under the task and its messages, above the
    // joystick, and left of the minimap and the zoom buttons.
    let top = 150;
    let low = 400;
    let right = 300;
    let shown = "";
    const place = () => {
      frame = requestAnimationFrame(place);
      const box = root.current;
      const f = flag.current;
      const c = chip.current;
      if (!box || !f || !c) return;
      const w = box.clientWidth;
      const h = box.clientHeight;
      // These change size as cards open and close, so look again a few times
      // a second.
      if (n % 15 === 0) {
        const edge = (name: string) =>
          document
            .querySelector(`[data-board-${name}]`)
            ?.getBoundingClientRect();
        top = Math.min((edge("hud-left")?.bottom ?? 150) + 8, h * 0.45);
        low = Math.max(top + 70, (edge("stick")?.top ?? h - 232) - 8);
        right = (edge("minimap")?.left ?? w) - 8;
      }
      n += 1;
      if (!finish.on) {
        f.style.visibility = "hidden";
        c.style.visibility = "hidden";
        return;
      }
      const x = finish.x * w;
      const y = finish.y * h;
      const inView = x > 24 && x < right && y > top + 30 && y < low;
      f.style.visibility = inView ? "visible" : "hidden";
      c.style.visibility = inView ? "hidden" : "visible";
      if (inView) {
        f.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, -100%)`;
        return;
      }
      // Off screen: sit on the edge of the clear part of the view, on the line
      // from its middle to the finish.
      const halfW = c.offsetWidth / 2;
      const halfH = c.offsetHeight / 2;
      const x0 = EDGE + halfW;
      const x1 = Math.max(x0 + 2, right - halfW);
      const cx = (x0 + x1) / 2;
      const cy = (top + low) / 2;
      const dx = x - cx;
      const dy = y - cy;
      const reachX = (x1 - x0) / 2;
      const reachY = Math.max(1, (low - top) / 2 - halfH);
      const t = Math.min(
        1,
        reachX / Math.max(1, Math.abs(dx)),
        reachY / Math.max(1, Math.abs(dy)),
      );
      const px = cx + dx * t;
      let py = cy + dy * t;
      // Never over the learner's car or an upside-down car: go below every
      // car it would cover, or above them all where there is no room below.
      const clearY = halfH + 34;
      const covered = blockSpots
        .map((spot) => ({ x: spot.x * w, y: spot.y * h }))
        .filter((spot) => Math.abs(spot.x - px) <= halfW + 30);
      const hits = (y: number) =>
        covered.some((spot) => Math.abs(spot.y - y) < clearY);
      if (hits(py)) {
        const ys = covered.map((spot) => spot.y);
        const below = Math.max(...ys) + clearY;
        const above = Math.min(...ys) - clearY;
        // between two cars there is rarely room, so only above or below
        py = below + halfH <= low ? below : Math.max(top + halfH, above);
      }
      c.style.transform = `translate(${px.toFixed(1)}px, ${py.toFixed(1)}px) translate(-50%, -50%)`;
      if (arrow.current) {
        arrow.current.style.transform = `rotate(${Math.atan2(dy, dx).toFixed(3)}rad)`;
      }
      // To the nearest 5 m: it is a guide, and a steady number reads better.
      const text = `${Math.max(5, Math.round(finish.metres / 5) * 5)} m`;
      if (metres.current && text !== shown) {
        shown = text;
        metres.current.textContent = text;
      }
    };
    frame = requestAnimationFrame(place);
    return () => cancelAnimationFrame(frame);
  }, []);

  return (
    <div
      ref={root}
      className="pointer-events-none absolute inset-0 z-[15] overflow-hidden"
    >
      <div
        ref={flag}
        aria-hidden
        className="absolute top-0 left-0 flex flex-col items-center will-change-transform"
        style={{ visibility: "hidden" }}
      >
        <span className="inline-flex items-center gap-1.5 rounded-2xl border border-game-goal-foreground bg-game-goal px-2.5 py-1 font-display text-[12px] font-bold tracking-wider text-game-goal-foreground uppercase shadow-[0_3px_0_0_var(--color-paper-lip)]">
          <Icon icon={FinishIcon} size={14} />
          {parks ? "Park here" : "Stop here"}
        </span>
        <span className="h-3 w-0.5 bg-game-goal" />
      </div>

      <button
        ref={chip}
        type="button"
        aria-label="Show where this task ends"
        onClick={onPeek}
        className="pointer-events-auto absolute top-0 left-0 inline-flex min-h-11 items-center gap-2 rounded-full border border-game-goal-foreground bg-game-goal py-1.5 pr-3.5 pl-2 text-game-goal-foreground shadow-[0_3px_0_0_var(--color-paper-lip)] will-change-transform outline-none focus-visible:border-ink"
        style={{ visibility: "hidden" }}
      >
        <span
          ref={arrow}
          className="inline-flex size-7 items-center justify-center rounded-full bg-game-goal-foreground text-game-goal"
        >
          <Icon icon={ArrowRightIcon} size={16} />
        </span>
        <span className="grid text-left leading-none">
          <span className="font-display text-[12px] font-bold tracking-wider uppercase">
            Finish
          </span>
          <span
            ref={metres}
            className="mt-0.5 text-[13px] font-bold tabular-nums"
          />
        </span>
      </button>
    </div>
  );
}
