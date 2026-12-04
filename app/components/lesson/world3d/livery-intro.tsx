/**
 * The opening look at your car (owner, 2026-12-04: "just like we do in the
 * model town board … camera movement showing the driving school livery,
 * nicely done and not overly aggressive"). The board turns all the way
 * round the car on every drive (`lib/board/showcase.ts`); a lesson is
 * gentler: once a lesson, the first scene with your car opens close on it
 * in the school's paint, drifts a quarter of the way round it, and eases
 * back out to the scene, about three and a half seconds, with a small pill
 * naming the school. The scene's clock waits for it, so nothing is missed.
 *
 * Never when the learner asks for less motion, nor on a car with no livery
 * (`?promos=off`, nobody sponsoring), nor for the stills' photographers.
 * A tap on the scene skips it.
 */
import { useFrame, useThree } from "@react-three/fiber";
import * as React from "react";
import * as THREE from "three";

import type { Sponsor } from "~/lib/board/school-catalog";
import { sponsorShown } from "~/lib/board/sponsor-visit";
import type { Track } from "~/lib/lesson/sim/track";

import { frame, type Shot } from "./camera";

/** Close on the car, round it, then out to the scene (s). */
const HOLD = 0.35;
const ROUND = 2.2;
const OUT = 1.1;
export const INTRO_SECONDS = HOLD + ROUND + OUT;
/** How far round the car the camera drifts (radians): a quarter turn. */
const SWEEP = Math.PI / 2;
/** Low, a little above the roof line, then a touch higher. */
const TILT_FROM = (9 * Math.PI) / 180;
const TILT_TO = (17 * Math.PI) / 180;
/** What the close-up frames (m): the car with a margin. */
const FRAME_ACROSS = 6.2;
const FRAME_DEEP = 4.4;

const smooth = (t: number) => t * t * (3 - 2 * t);
const easeInOut = (t: number) => (1 - Math.cos(Math.PI * t)) / 2;
const clamp01 = (t: number) => Math.min(1, Math.max(0, t));

/** Lessons whose opening look has played this visit (one a lesson). */
const played = new Set<string>();

/** Where your car stands when the scene starts (m) and which way it faces. */
export type IntroCar = { x: number; z: number; heading: number };

/** Your car at the start of its track, in the scene's metres. */
export function introCarOf(track: Track, metre: number): IntroCar | null {
  const first = track[0];
  if (!first) return null;
  return {
    x: first.x / metre,
    z: first.y / metre,
    heading: ((first.r ?? 0) * Math.PI) / 180,
  };
}

/**
 * The camera `t` seconds into the opening look: its place and what it
 * looks at, blended into the scene's own framing (`end`) as it ends.
 * Pure, for the test.
 */
export function introPose(
  t: number,
  car: IntroCar,
  end: { position: THREE.Vector3; quaternion: THREE.Quaternion },
  view: { aspect: number; halfV: number },
  out: { position: THREE.Vector3; quaternion: THREE.Quaternion },
) {
  const tanV = Math.tan(view.halfV);
  const tanH = tanV * Math.max(0.1, view.aspect);
  const dist = Math.max(FRAME_DEEP / (2 * tanV), FRAME_ACROSS / (2 * tanH));
  // Start a little ahead of the car's side that faces the scene's camera,
  // and drift round toward that camera, so the pull out is short.
  const toCamera = Math.atan2(end.position.z - car.z, end.position.x - car.x);
  const round = easeInOut(clamp01((t - HOLD) / ROUND));
  const angle = toCamera - SWEEP + SWEEP * round;
  const tilt = TILT_FROM + (TILT_TO - TILT_FROM) * round;
  const target = new THREE.Vector3(car.x, 0.7, car.z);
  const close = new THREE.Vector3(
    car.x + Math.cos(angle) * dist * Math.cos(tilt),
    0.7 + dist * Math.sin(tilt),
    car.z + Math.sin(angle) * dist * Math.cos(tilt),
  );
  const look = new THREE.Matrix4().lookAt(close, target, UP);
  const closeTurn = new THREE.Quaternion().setFromRotationMatrix(look);
  const away = smooth(clamp01((t - HOLD - ROUND) / OUT));
  out.position.copy(close).lerp(end.position, away);
  out.quaternion.copy(closeTurn).slerp(end.quaternion, away);
}

const UP = new THREE.Vector3(0, 1, 0);

/**
 * Whether this scene opens with the look at your car, and when it is over.
 * `ready`: the scene is up and on screen; `sponsor`: whose paint the car
 * wears (null: none, so no look).
 */
export function useLiveryIntro({
  enabled,
  ready,
  sponsor,
}: {
  enabled: boolean;
  ready: boolean;
  sponsor: Sponsor | null;
}): {
  playing: boolean;
  /** It played here (this scene opened with it). */
  played: boolean;
  /** It will play once the scene is up (the lesson's first look). */
  pending: boolean;
  skip: () => void;
  sponsor: Sponsor | null;
} {
  const [state, setState] = React.useState<"idle" | "playing" | "done">("idle");
  const key = React.useRef<string | null>(null);
  React.useEffect(() => {
    if (state !== "idle" || !ready || !enabled || !sponsor?.livery) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const lesson = window.location.pathname;
    if (played.has(lesson)) return;
    played.add(lesson);
    key.current = lesson;
    setState("playing");
    sponsorShown(sponsor, "car");
  }, [state, ready, enabled, sponsor]);
  // Its end, on a timer of its own: the start above re-runs as the state
  // changes, so a timer kept there would be cleared the moment it began
  // (and the scene's clock would wait for ever).
  React.useEffect(() => {
    if (state !== "playing") return;
    const id = window.setTimeout(
      () => setState("done"),
      INTRO_SECONDS * 1000 + 50,
    );
    return () => window.clearTimeout(id);
  }, [state]);
  const skip = React.useCallback(() => setState("done"), []);
  const pending =
    state === "idle" &&
    enabled &&
    Boolean(sponsor?.livery) &&
    typeof window !== "undefined" &&
    !played.has(window.location.pathname) &&
    !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  return {
    playing: state === "playing",
    played: state === "done" && key.current !== null,
    pending,
    skip,
    sponsor,
  };
}

/**
 * In the canvas, while the look plays: places the camera on its way
 * round, then hands it back to the scene's framing (`shot`) exactly.
 */
export function IntroCamera({
  car,
  shot,
  playing,
}: {
  car: IntroCar;
  shot: Shot;
  playing: boolean;
}) {
  const { camera, size, invalidate } = useThree();
  const started = React.useRef<number | null>(null);
  const end = React.useMemo(() => {
    if (!(camera instanceof THREE.PerspectiveCamera)) return null;
    const framed = camera.clone();
    frame(framed, shot, size.width / Math.max(1, size.height));
    return {
      position: framed.position.clone(),
      quaternion: framed.quaternion.clone(),
    };
  }, [camera, shot, size.width, size.height]);
  const pose = React.useMemo(
    () => ({
      position: new THREE.Vector3(),
      quaternion: new THREE.Quaternion(),
    }),
    [],
  );
  React.useEffect(() => {
    if (playing) {
      started.current = null;
      invalidate();
      return;
    }
    // Over (or skipped): the scene's own framing, exactly.
    if (camera instanceof THREE.PerspectiveCamera) {
      frame(camera, shot, size.width / Math.max(1, size.height));
      invalidate();
    }
  }, [playing, camera, shot, size.width, size.height, invalidate]);
  useFrame(({ clock }) => {
    if (!playing || !end || !(camera instanceof THREE.PerspectiveCamera)) {
      return;
    }
    started.current ??= clock.elapsedTime;
    const t = clock.elapsedTime - started.current;
    introPose(
      t,
      car,
      end,
      {
        aspect: size.width / Math.max(1, size.height),
        halfV: (camera.fov * Math.PI) / 360,
      },
      pose,
    );
    camera.position.copy(pose.position);
    camera.quaternion.copy(pose.quaternion);
    camera.updateMatrixWorld(true);
    invalidate();
  });
  return null;
}

/** The pill over the look: whose colours the car is in. */
export function IntroCredit({
  sponsor,
  onSkip,
}: {
  sponsor: Sponsor;
  onSkip: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onSkip}
      aria-label={`Your car today: ${sponsor.school}. Skip to the scene`}
      className="livery-credit absolute top-3 left-3 flex max-w-[80%] items-center gap-2 rounded-full bg-ink/75 py-1.5 pr-3.5 pl-1.5 text-left text-[13px] leading-tight font-semibold text-paper shadow-md backdrop-blur-sm"
    >
      <span
        className="grid size-7 shrink-0 place-items-center rounded-full"
        style={{ background: sponsor.colors.paint }}
      >
        <img src={sponsor.logo.mono} alt="" className="size-5 object-contain" />
      </span>
      <span className="min-w-0">
        <span className="block text-[11px] font-medium text-paper/75">
          Your car today
        </span>
        <span className="block truncate">{sponsor.school}</span>
      </span>
    </button>
  );
}
