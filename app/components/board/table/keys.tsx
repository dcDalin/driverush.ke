/**
 * The board's keys, through drei's `KeyboardControls`: read where they are
 * needed (the physics step, the view's frame) with `get()`, so a key never
 * re-renders React.
 *
 *  - Arrows and WASD drive (and, off the clock, slide the view); Shift drives
 *    gently; Space lets go of everything.
 *  - + and - zoom, 0 shows the whole table (or, driving, goes back to the car).
 */
import { KeyboardControls, useKeyboardControls } from "@react-three/drei";
import { useFrame, useThree } from "@react-three/fiber";
import * as React from "react";

import type { Seat } from "~/lib/board/joystick";
import { fitTable, followCar, panBy, zoomBy } from "~/lib/board/stage";

export type BoardKey =
  | "up"
  | "down"
  | "left"
  | "right"
  | "gentle"
  | "release"
  | "zoomIn"
  | "zoomOut"
  | "fit";

const MAP: { name: BoardKey; keys: string[] }[] = [
  { name: "up", keys: ["ArrowUp", "w", "W"] },
  { name: "down", keys: ["ArrowDown", "s", "S"] },
  { name: "left", keys: ["ArrowLeft", "a", "A"] },
  { name: "right", keys: ["ArrowRight", "d", "D"] },
  { name: "gentle", keys: ["Shift"] },
  { name: "release", keys: [" "] },
  { name: "zoomIn", keys: ["+", "="] },
  { name: "zoomOut", keys: ["-", "_"] },
  { name: "fit", keys: ["0"] },
];

export function BoardKeys({ children }: { children: React.ReactNode }) {
  return <KeyboardControls map={MAP}>{children}</KeyboardControls>;
}

/** The direction "away from me" on the table, for each seat. */
const AWAY: Record<Seat, { x: number; z: number }> = {
  south: { x: 0, z: -1 },
  west: { x: 1, z: 0 },
  north: { x: 0, z: 1 },
  east: { x: -1, z: 0 },
};

/** Metres a second the arrow keys slide the view, off the clock. */
const SLIDE = 40;

/**
 * The view's keys: zoom and the whole table, and off the clock the arrows
 * slide the view (in a drive they steer instead).
 */
export function ViewKeys({ driving, seat }: { driving: boolean; seat: Seat }) {
  const [subscribe, get] = useKeyboardControls<BoardKey>();
  const invalidate = useThree((s) => s.invalidate);
  const latest = React.useRef(driving);
  latest.current = driving;
  React.useEffect(() => {
    const stops = [
      // Off the clock the table draws only when asked: a held arrow asks.
      subscribe(
        (state) => state.up || state.down || state.left || state.right,
        (held) => held && invalidate(),
      ),
      subscribe(
        (state) => state.zoomIn,
        (down) => down && zoomBy(0.8),
      ),
      subscribe(
        (state) => state.zoomOut,
        (down) => down && zoomBy(1.25),
      ),
      subscribe(
        (state) => state.fit,
        (down) => {
          if (!down) return;
          if (latest.current) followCar();
          else fitTable();
        },
      ),
    ];
    return () => stops.forEach((stop) => stop());
  }, [subscribe, invalidate]);
  useFrame((_, delta) => {
    if (driving) return;
    const k = get();
    const across = (k.right ? 1 : 0) - (k.left ? 1 : 0);
    const up = (k.up ? 1 : 0) - (k.down ? 1 : 0);
    if (!across && !up) return;
    const away = AWAY[seat];
    const right = { x: -away.z, z: away.x };
    const step = SLIDE * Math.min(delta, 0.1);
    panBy(
      (right.x * across + away.x * up) * step,
      (right.z * across + away.z * up) * step,
    );
    invalidate();
  }, -3);
  return null;
}
