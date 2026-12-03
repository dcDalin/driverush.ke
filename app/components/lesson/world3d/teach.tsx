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
import type { TeachGuide } from "~/lib/lesson/street/street";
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

/** When a moment's caption shows: one at a time, each giving way to the next. */
export type CaptionWindow = { from: number; to: number };

export function captionWindows(
  moments: readonly TeachMoment[],
): CaptionWindow[] {
  const ats = moments.map((m) => m.at);
  return moments.map((m) => {
    const next = Math.min(...ats.filter((a) => a > m.at), Infinity);
    return {
      from: m.at - SHOW_BEFORE,
      to: Math.min(m.at + SHOW_AFTER, next - SHOW_BEFORE - 0.05),
    };
  });
}

/**
 * Whether a caption is up: its window, reached by playing into it (a pass
 * that starts past a moment does not flash its words; the replay from the
 * start shows it).
 */
function useReached() {
  const last = React.useRef<number | null>(null);
  const armed = React.useRef(false);
  return React.useCallback((t: number, w: CaptionWindow) => {
    const prev = last.current;
    last.current = t;
    if (prev === null || t < prev - 0.05) {
      armed.current = t <= w.from + 0.05;
    } else if (prev <= w.from && t > w.from) {
      armed.current = true;
    }
    return armed.current && t >= w.from && t <= w.to;
  }, []);
}

/** A ring on the road under an actor and its words over them, near its moment. */
export function CoachMark({
  moment,
  window: shown,
  track,
  clock,
  active,
}: {
  moment: TeachMoment;
  window: CaptionWindow;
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
  const reached = useReached();
  useFrame(({ clock: wall }) => {
    const t = clock.now();
    const on = reached(t, shown) && active;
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

/** A moment about no one in particular: its words over the top of the scene. */
export function SceneCaption({
  moment,
  window: shown,
  clock,
  active,
}: {
  moment: TeachMoment;
  window: CaptionWindow;
  clock: Clock;
  active: boolean;
}) {
  const box = React.useRef<HTMLDivElement>(null);
  const reached = useReached();
  React.useEffect(() => {
    let frame = 0;
    const tick = () => {
      const on = active && reached(clock.now(), shown);
      if (box.current) box.current.style.opacity = on ? "1" : "0";
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [active, clock, reached, shown]);
  return (
    <div className="pointer-events-none absolute inset-x-0 top-14 flex justify-center px-3">
      <div
        ref={box}
        className="rounded-full bg-amber px-3 py-1 text-[12px] font-semibold text-amber-foreground opacity-0 shadow-md transition-opacity duration-200 sm:text-[13px]"
      >
        {moment.text}
      </div>
    </div>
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

const GAP_COLOURS = { close: "#d7263d", fair: "#ffb224", safe: "#2fb36b" };

/** Guides on the road while the scene teaches (`TeachGuide`). */
export function TeachGuides({
  guides,
  tracks,
  clock,
  active,
  captions,
}: {
  guides: readonly TeachGuide[];
  tracks: ReadonlyMap<string, Track>;
  clock: Clock;
  active: boolean;
  /** While one of these is up, a guide keeps its shape but not its words. */
  captions: readonly CaptionWindow[];
}) {
  const quiet = React.useCallback(
    (t: number) => captions.some((w) => t >= w.from && t <= w.to),
    [captions],
  );
  return (
    <>
      {guides.map((g, i) =>
        g.kind === "gap" ? (
          <GapGuide
            key={i}
            guide={g}
            behind={tracks.get(g.behind)}
            ahead={tracks.get(g.ahead)}
            clock={clock}
            active={active}
          />
        ) : (
          <PlaceGuide
            key={i}
            guide={g}
            clock={clock}
            active={active}
            quiet={quiet}
          />
        ),
      )}
    </>
  );
}

/** The time gap between two cars, drawn on the tar between them, as it changes. */
function GapGuide({
  guide,
  behind,
  ahead,
  clock,
  active,
}: {
  guide: Extract<TeachGuide, { kind: "gap" }>;
  behind?: Track;
  ahead?: Track;
  clock: Clock;
  active: boolean;
}) {
  const metre = React.useContext(SceneMetre);
  const band = React.useRef<THREE.Mesh>(null);
  const label = React.useRef<HTMLDivElement>(null);
  const anchor = React.useRef<THREE.Group>(null);
  const a = React.useRef(emptyPose());
  const b = React.useRef(emptyPose());
  const a2 = React.useRef(emptyPose());
  const material = React.useMemo(
    () =>
      new THREE.MeshBasicMaterial({
        color: GAP_COLOURS.fair,
        transparent: true,
        opacity: 0.55,
        depthWrite: false,
      }),
    [],
  );
  useFrame(() => {
    const m = band.current;
    const g = anchor.current;
    if (!m || !g || !behind || !ahead) return;
    const t = clock.now();
    const on = active && t >= guide.from && t <= guide.to;
    m.visible = on;
    // Its seconds sit low between the cars: they stay up under a caption.
    if (label.current) label.current.style.opacity = on ? "1" : "0";
    if (!on) return;
    const p = poseAt(behind, undefined, t, a.current, metre);
    const q = poseAt(ahead, undefined, t, b.current, metre);
    const later = poseAt(behind, undefined, t + 0.1, a2.current, metre);
    const speed = Math.hypot(later.x - p.x, later.z - p.z) / 0.1;
    const fx = Math.cos(p.heading);
    const fz = Math.sin(p.heading);
    // From the follower's nose to the leader's tail, along the follower's way.
    const nose = { x: p.x + fx * 2, z: p.z + fz * 2 };
    const tail = { x: q.x - fx * 2.2, z: q.z - fz * 2.2 };
    const length = Math.max(
      0.1,
      (tail.x - nose.x) * fx + (tail.z - nose.z) * fz,
    );
    m.position.set((nose.x + tail.x) / 2, 0.03, (nose.z + tail.z) / 2);
    m.rotation.set(-Math.PI / 2, 0, -p.heading);
    m.scale.set(length, 1, 1);
    g.position.set((nose.x + tail.x) / 2, 1.2, (nose.z + tail.z) / 2);
    const seconds = speed > 0.5 ? length / speed : Infinity;
    material.color.set(
      seconds < 2
        ? GAP_COLOURS.close
        : seconds < 3
          ? GAP_COLOURS.fair
          : GAP_COLOURS.safe,
    );
    if (label.current) {
      label.current.textContent = Number.isFinite(seconds)
        ? `${seconds.toFixed(1)} s gap`
        : "Stopped";
    }
  });
  return (
    <group>
      <mesh ref={band} material={material}>
        <planeGeometry args={[1, 1.6]} />
      </mesh>
      <group ref={anchor}>
        <Html center zIndexRange={[20, 0]} style={{ pointerEvents: "none" }}>
          <div
            ref={label}
            className="rounded-full bg-ink px-2.5 py-1 text-[12px] font-bold whitespace-nowrap text-paper tabular-nums shadow-md transition-opacity duration-200"
          />
        </Html>
      </group>
    </group>
  );
}

/** A place on the road ringed, or an area shaded, with its words. */
function PlaceGuide({
  guide,
  clock,
  active,
  quiet,
}: {
  guide: Extract<TeachGuide, { kind: "spot" | "zone" }>;
  clock: Clock;
  active: boolean;
  quiet: (t: number) => boolean;
}) {
  const metre = React.useContext(SceneMetre);
  const shape = React.useRef<THREE.Group>(null);
  const label = React.useRef<HTMLDivElement>(null);
  const material = React.useMemo(
    () =>
      new THREE.MeshBasicMaterial({
        color: "#ffb224",
        transparent: true,
        opacity: guide.kind === "zone" ? 0.3 : 0.9,
        depthWrite: false,
      }),
    [guide.kind],
  );
  const zone = guide.kind === "zone";
  const cx = (zone ? guide.x + guide.w / 2 : guide.x) / metre;
  const cz = (zone ? guide.y + guide.h / 2 : guide.y) / metre;
  useFrame(({ clock: wall }) => {
    const t = clock.now();
    const on = active && t >= guide.from && t <= guide.to;
    if (shape.current) {
      shape.current.visible = on;
      if (!zone) {
        shape.current.scale.setScalar(1 + 0.1 * Math.sin(wall.elapsedTime * 5));
      }
    }
    if (label.current) {
      label.current.style.opacity = on && !quiet(t) ? "1" : "0";
    }
  });
  return (
    <group position={[cx, 0, cz]}>
      <group ref={shape}>
        <mesh
          rotation={[-Math.PI / 2, 0, 0]}
          position-y={0.035}
          material={material}
        >
          {zone ? (
            <planeGeometry args={[guide.w / metre, guide.h / metre]} />
          ) : (
            <ringGeometry args={[0.7, 0.95, 36]} />
          )}
        </mesh>
      </group>
      <group position={[0, 1.6, 0]}>
        <Html center zIndexRange={[20, 0]} style={{ pointerEvents: "none" }}>
          <div
            ref={label}
            className="rounded-full bg-amber px-2.5 py-1 text-[12px] font-semibold whitespace-nowrap text-amber-foreground shadow-md transition-opacity duration-200"
          >
            {guide.text}
          </div>
        </Html>
      </group>
    </group>
  );
}
