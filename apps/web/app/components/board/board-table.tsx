/**
 * The Model Town Board as it is in a driving school: painted on a table, with
 * the learner standing at one side of it.
 *
 * The board's surface is the same drawing the page shows (`full-board.ts`),
 * laid on the table top, with the kerbs, the central reserve and the island
 * raised from it. The view is fixed to the side the learner stands at and never
 * turns. It closes in on the car while it moves and backs off when it stops:
 * right out to the whole table on a wide screen, part of the way on a phone.
 *
 * three.js, R3F, drei and Rapier only load with this file, which the viewer
 * fetches after Start. The scene is JSX in `./table/` (docs/3d.md); this file
 * is its canvas and the quality ladder.
 */
import { Canvas } from "@react-three/fiber";
import { CX, CZ, VFOV } from "@workspace/board-3d/table/shared";
import type { BoardCarId } from "@workspace/board-core/cars";
import type { BoardChallenge } from "@workspace/board-core/challenges";
import * as React from "react";
import * as THREE from "three";

import { analytics } from "~/lib/analytics";
import type { Seat } from "~/lib/board/joystick";
import {
  antialiasFor,
  type BoardTier,
  fpsSummary,
  pixelRatio as pixelRatioAt,
  rungAt,
  saveRung,
  stepDown,
  stepUp,
} from "~/lib/board/quality";
import { useStage } from "~/lib/board/stage";

import type { Adapt, Stretch } from "./table/quality-watch";
import { BoardScene } from "./table/scene";

export type { BoardTier };

export type BoardTableProps = {
  challenge: BoardChallenge | null;
  /** The learner has control. Otherwise the scene shows where things stand. */
  driving: boolean;
  /** Changes on every fresh attempt, so the view snaps back to the start. */
  attempt: number;
  tier: BoardTier;
  /**
   * The step of the quality ladder to start on (`LADDER` in `quality.ts`):
   * where this device settled last time. Left out, the top.
   */
  startRung?: number;
  /**
   * Draw at exactly this many pixels per CSS pixel. Only the still in
   * `/tools/og` sets it, to capture a sharp picture; the game leaves it out.
   */
  pixelRatio?: number;
  seat: Seat;
  /** The car the learner drives. */
  car: BoardCarId;
  /**
   * Its colour with no school on the board, when it is not the usual one: a
   * car picked from a line-up. With a school it wears the school's paint.
   */
  paint?: string;
  /** Learning, with no task on: the car only shows while a route plays. */
  learning?: boolean;
  /**
   * Stopped by the examiner: stay closed in on the car, held clear of the card
   * over the bottom of the screen, so the learner sees where it went wrong.
   */
  focus?: boolean;
  /**
   * Open this attempt with a close-up circling the car (its paint, a school's
   * when one sponsors the board; showcase.ts), then, on a screen that shows
   * only part of the table, a look at the finish before sliding back to the
   * car, so the learner has seen where the task ends before setting off.
   */
  sweep?: boolean;
  /** The board is painted and on screen. */
  onReady?: () => void;
  /**
   * More cars standing on the roads, each one of the pack's models: the cars
   * shown off in the still in `/tools/og`, and the line-up of a lane options
   * level while none of its cars is being driven.
   */
  extraCars?: readonly ExtraCar[];
};

export type ExtraCar = {
  car: BoardCarId;
  paint: string;
  plate: string;
  x: number;
  z: number;
  heading: number;
  /**
   * Wears the visiting school's paint and roof board (a lane lesson's
   * line-up). `paint` is then what it wears with no school.
   */
  school?: boolean;
  /** It can be picked: the scene says where it is on the screen (`picks`). */
  pick?: string;
  /** Turned upside down to close a way (`blocks.ts`). */
  flipped?: boolean;
};

/** The screen the scene is drawn on. The table fills the window, or nearly. */
function screenNow() {
  return {
    native: window.devicePixelRatio || 1,
    width: window.innerWidth,
    height: window.innerHeight,
  };
}

export default function BoardTable(props: BoardTableProps) {
  const { tier } = props;
  const high = tier === "high";
  const playing = useStage((s) => s.playing);
  // Where the device stands on the quality ladder. It starts where it settled
  // last time (a step down unless the chip is known to be strong), goes down
  // when the board runs slow and back up when it has room to spare, and
  // starts again if the picture is changed.
  const first = props.startRung ?? 0;
  const [held, setHeld] = React.useState({ tier, rung: first });
  const rung = held.tier === tier ? held.rung : first;
  const step = rungAt(tier, rung);
  const still = props.pixelRatio !== undefined;
  const move = React.useCallback(
    (to: number) => {
      if (to === rung) return;
      if (to > rung) analytics.boardQualityDropped({ tier, from: rung, to });
      else analytics.boardQualityClimbed({ tier, from: rung, to });
      saveRung(tier, to);
      setHeld({ tier, rung: to });
    },
    [tier, rung],
  );
  const onStretch = React.useCallback(
    (stretch: Stretch) => {
      const fps = fpsSummary(stretch.samples);
      analytics.framesMeasured({
        surface: "board",
        tier,
        fps_p50: fps.p50,
        fps_p10: fps.p10,
        rung_start: stretch.rungStart,
        rung_end: rung,
        seconds: stretch.seconds,
      });
    },
    [tier, rung],
  );
  const adapt = React.useMemo<Adapt | undefined>(() => {
    if (still) return undefined;
    const screen = screenNow();
    const up = stepUp(tier, rung, screen);
    const down = stepDown(tier, rung, screen);
    return {
      rung,
      canClimb: up !== rung,
      canDecline: down !== rung,
      onSlow: () => move(stepDown(tier, rung, screenNow())),
      onFast: () => move(stepUp(tier, rung, screenNow())),
      onStretch,
    };
  }, [still, tier, rung, move, onStretch]);
  // Smoothed edges only where they show: below 2 pixels per CSS pixel. It
  // can't be switched once the scene is running, so the screen decides.
  const [antialias] = React.useState(
    () => still || antialiasFor(window.devicePixelRatio || 1),
  );
  return (
    <Canvas
      // Never recorded by session replay (owner, 2026-12-09: 3D is not
      // recorded); the class keeps the recorder off it whatever it is set to.
      className="ph-no-capture"
      // PCF, not "soft": soft shadows are deprecated in three r184.
      shadows={high ? { type: THREE.PCFShadowMap } : false}
      dpr={props.pixelRatio ?? pixelRatioAt(step, screenNow())}
      frameloop={props.driving || playing ? "always" : "demand"}
      camera={{ fov: VFOV, near: 4, far: 2600, position: [CX, 240, CZ + 260] }}
      gl={{
        antialias,
        alpha: false,
        powerPreference: "high-performance",
        // The board is not recorded by session replay (owner, 2026-12-09),
        // so nothing reads the canvas back: no copy of every frame is kept.
        // A still (`/tools/og`) keeps it for its capture.
        preserveDrawingBuffer: still,
        toneMapping: THREE.ACESFilmicToneMapping,
        // The room's reflections light the high tier: a little less exposure.
        toneMappingExposure: high ? 0.8 : 0.95,
      }}
      style={{ touchAction: "none" }}
    >
      <BoardScene
        challenge={props.challenge}
        driving={props.driving}
        attempt={props.attempt}
        tier={tier}
        seat={props.seat}
        car={props.car}
        paint={props.paint}
        learning={props.learning}
        focus={props.focus}
        sweep={props.sweep}
        onReady={props.onReady}
        extraCars={props.extraCars}
        shadow={high ? step.shadow : 0}
        adapt={adapt}
        still={still}
      />
    </Canvas>
  );
}
