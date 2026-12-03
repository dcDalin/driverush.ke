/**
 * How a scene teaches once the learner has answered (the debrief):
 *
 *  - a teaching moment (`TeachMoment`) is when, and on whom, the lesson
 *    happens: the child stepping out, the boda in the gap. The clock eases
 *    down to a crawl around it (`useSceneClock`'s `slowAt`), and a coach
 *    mark rings that actor on the road with a few words over it;
 *  - the learner can watch it again, or slowly (`SceneControls`), as many
 *    times as they like;
 *  - a scene that is done keeps replaying its lesson quietly, and the
 *    stage nudges them on ("Got it? Tap Continue").
 *
 * A question under a scene says when it is answered through
 * `SceneDoneContext`, so every scene question gets all of this.
 */
import { Html } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import * as React from "react";
import * as THREE from "three";

import { Icon } from "~/components/brand/icon";
import { RefreshIcon } from "~/components/brand/icons";
import { Button } from "~/components/ui/button";
import type { Track } from "~/lib/lesson/sim/track";
import { cn } from "~/lib/utils";

import { type Clock, SceneMetre } from "./actors";
import { emptyPose, poseAt } from "./sample";
import type { SceneClock } from "./use-scene-clock";

export type TeachMoment = {
  /** Seconds into the run the lesson happens. */
  at: number;
  /** Who it happens to (a cast member's id): ringed on the road. */
  actor?: string;
  /** A few words over them ("Hidden until now"). */
  text: string;
};

/** Set by a question under a scene once it is answered, while it is the one in play. */
export const SceneDoneContext = React.createContext(false);

/** How long a coach mark shows around its moment (s). */
const SHOW_BEFORE = 0.4;
const SHOW_AFTER = 2.4;

/** A ring on the road under an actor and its words over them, near its moment. */
export function CoachMark({
  moment,
  track,
  clock,
  active,
}: {
  moment: TeachMoment;
  track: Track;
  clock: Clock;
  /** Teaching now (not while the learner is still deciding). */
  active: boolean;
}) {
  const metre = React.useContext(SceneMetre);
  const ring = React.useRef<THREE.Group>(null);
  const label = React.useRef<HTMLDivElement>(null);
  const scratch = React.useRef(emptyPose());
  const material = React.useMemo(
    () =>
      new THREE.MeshBasicMaterial({
        color: "#ffb224",
        transparent: true,
        depthWrite: false,
      }),
    [],
  );
  useFrame(({ clock: wall }) => {
    const t = clock.now();
    const on =
      active && t > moment.at - SHOW_BEFORE && t < moment.at + SHOW_AFTER;
    const p = poseAt(track, undefined, t, scratch.current, metre);
    const g = ring.current;
    if (g) {
      g.visible = on && p.opacity > 0.5;
      g.position.set(p.x, 0.04, p.z);
      const pulse = 1 + 0.12 * Math.sin(wall.elapsedTime * 6);
      g.scale.setScalar(pulse);
      material.opacity = 0.85;
    }
    if (label.current) {
      label.current.style.opacity = on && p.opacity > 0.5 ? "1" : "0";
    }
  });
  return (
    <group>
      <group ref={ring}>
        <mesh rotation={[-Math.PI / 2, 0, 0]} material={material}>
          <ringGeometry args={[1.25, 1.55, 40]} />
        </mesh>
        <Html
          position={[0, 3.2, 0]}
          center
          zIndexRange={[20, 0]}
          style={{ pointerEvents: "none" }}
        >
          <div
            ref={label}
            className="rounded-full bg-amber px-2.5 py-1 text-[12px] font-semibold whitespace-nowrap text-amber-foreground shadow-md transition-opacity duration-200 sm:text-[13px]"
          >
            {moment.text}
          </div>
        </Html>
      </group>
    </group>
  );
}

/** Watch again, and slowly: over the scene once there is something to watch. */
export function SceneControls({
  clock,
  className,
}: {
  clock: SceneClock;
  className?: string;
}) {
  return (
    <div className={cn("absolute top-2 right-2 flex gap-1.5", className)}>
      <Button
        size="icon-sm"
        variant="paper"
        aria-label="Watch again"
        title="Watch again"
        onClick={clock.replay}
      >
        <Icon icon={RefreshIcon} size={16} />
      </Button>
      <Button
        size="icon-sm"
        variant={clock.slow ? "amber" : "paper"}
        aria-label={clock.slow ? "Normal speed" : "Slow motion"}
        aria-pressed={clock.slow}
        title={clock.slow ? "Normal speed" : "Slow motion"}
        onClick={() => clock.setSlow(!clock.slow)}
        className="w-auto px-2 text-[12px] font-bold tabular-nums"
      >
        ½×
      </Button>
    </div>
  );
}

/**
 * A short jolt of the camera when a crash happens, so an impact feels like
 * one: a few centimetres of shake, eased off within half a second (none
 * for anyone who asks for less motion).
 */
export function CrashJolt({ at, clock }: { at: number; clock: Clock }) {
  const base = React.useRef<THREE.Vector3 | null>(null);
  const still = React.useMemo(
    () =>
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches,
    [],
  );
  useFrame(({ camera }) => {
    if (still) return;
    const t = clock.now() - at;
    if (t >= 0 && t < 0.5) {
      base.current ??= camera.position.clone();
      const k = (1 - t / 0.5) * 0.12;
      camera.position.set(
        base.current.x + Math.sin(t * 90) * k,
        base.current.y + Math.sin(t * 71 + 1) * k * 0.6,
        base.current.z + Math.sin(t * 83 + 2) * k,
      );
    } else if (base.current) {
      camera.position.copy(base.current);
      base.current = null;
    }
  });
  return null;
}
