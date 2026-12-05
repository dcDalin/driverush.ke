/**
 * The scenes' director (owner, 2026-12-04: "be creative with the camera …
 * push the driving school livery when a scene starts, and play around with
 * the camera when something happens … the way game cut scenes operate").
 * It works on top of whatever frames the scene (`SceneCamera`, a camera
 * riding along), as a film's camera operator does over the storyboard:
 *
 *  - **The opening** (`opening`, timed by `livery-intro.tsx`, the scene's
 *    clock held): every scene with your car locks onto it in the school's
 *    paint, drifts round it and pulls out to the whole scene (owner: "it is
 *    paramount that we sell the driving schools"); one with no car of
 *    yours cranes down into its shot.
 *  - **Replays as cuts.** A scene that is done replays its lesson: its last
 *    frame holds for the livery beat (the camera goes in to your car and
 *    starts round it, `liveryBeat`), then it cuts (no fade, no cars jumping
 *    back in the same shot) to your car, and glides out again. A seamless
 *    loop (a road that repeats) never cuts.
 *  - **The moment.** Around a crash, a near miss or a teaching moment the
 *    camera pushes in on who is involved while the clock slows down
 *    (`useSceneClock`'s `slowAt`), holds, and eases back; a crash shakes
 *    it. Only while the learner watches an answer, never while they decide
 *    (that would tell them).
 *  - **The end** (owner, 2026-12-05: "we just don't want it to end
 *    abruptly … keep subtly promoting the liveries"): a scene or lab the
 *    learner is done with never stands still. Once its clock stops, the
 *    camera goes round the end loop (`showroomShot`): in to your car, round
 *    it, out, a sway over the scene, again and again. A touch sends it
 *    back to the framing (`held`), and anything that plays again does too,
 *    eased, never a snap.
 *
 * Nothing moves for anyone who asks for less motion, nor for the stills'
 * photographers. Every pose is worked out fresh each frame from the
 * framing below it, so nothing is left behind when a move ends.
 */
import { useFrame, useThree } from "@react-three/fiber";
import * as React from "react";
import * as THREE from "three";

import type { Track } from "~/lib/lesson/sim/track";

import { isPerspective } from "./camera";
import {
  aimOf,
  type Beat,
  beatWeight,
  LIVERY_BEAT,
  liveryBeat,
  lookFrom,
  onYourCar,
  openingShot,
  openingWeight,
  type Pose,
  pushedIn,
  showroomShot,
  smooth,
} from "./director-shots";
import { emptyPose, poseAt } from "./sample";
import type { SceneClock } from "./use-scene-clock";

/** How long the camera takes to push in on a moment learnt as it happened (s). */
const LATE = 0.6;
/** How long the camera takes back to the framing when the end loop stops (s). */
const LEAVE = 0.45;

/**
 * The near plane for where the director has put the camera: the framing's
 * own (set for a wide shot, metres out), brought in with the camera as it
 * comes down to a car, so a close shot never cuts away the car's body and
 * the road under it.
 */
function fitNear(camera: THREE.PerspectiveCamera, framing: number) {
  const near = Math.min(framing, Math.max(0.2, camera.position.y * 0.2));
  if (Math.abs(camera.near - near) < 1e-4) return;
  camera.near = near;
  camera.updateProjectionMatrix();
}

export function Director({
  clock,
  tracks,
  metre,
  you,
  beats,
  opening: openingNow,
  cut,
  outro,
  held,
  off,
}: {
  clock: SceneClock;
  tracks: ReadonlyMap<string, Track>;
  metre: number;
  /** Your car's id in the cast, if it is in this scene. */
  you: string | null;
  beats: readonly Beat[];
  /** The scene's opening is playing (the scene's clock waits for it). */
  opening: boolean;
  /** Replays are cuts to your car (a done scene that loops with a rest). */
  cut: boolean;
  /** The scene is done: once its clock stops, the end loop plays. */
  outro: boolean;
  /** The learner is touching the scene: the end loop waits. */
  held: boolean;
  /** Nothing at all (a still is shot, the scene cannot be drawn). */
  off: boolean;
}) {
  // A frame as the opening or the end loop starts and ends, even on a
  // still scene: it lands on the framing exactly.
  const invalidate = useThree((t) => t.invalidate);
  React.useEffect(() => {
    invalidate();
  }, [openingNow, outro, held, invalidate]);
  const still = React.useMemo(
    () =>
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches,
    [],
  );
  const state = React.useMemo(
    () => ({
      base: {
        position: new THREE.Vector3(),
        quaternion: new THREE.Quaternion(),
      },
      wrote: {
        position: new THREE.Vector3(),
        quaternion: new THREE.Quaternion(),
      },
      moved: false,
      /** The framing's own near plane. */
      near: 0.3,
      firstTake: -1,
      /** When the opening began (the canvas's own seconds), or null. */
      openFrom: null as number | null,
      /** When the end loop began (the canvas's own seconds), or null. */
      endFrom: null as number | null,
      /** When the end loop stopped, and where the camera was then. */
      leftAt: -Infinity,
      left: {
        position: new THREE.Vector3(),
        quaternion: new THREE.Quaternion(),
      } as Pose,
      aim: new THREE.Vector3(),
      car: new THREE.Vector3(),
      scratch: {
        position: new THREE.Vector3(),
        quaternion: new THREE.Quaternion(),
      },
      shot: {
        position: new THREE.Vector3(),
        quaternion: new THREE.Quaternion(),
      },
      pose: emptyPose(),
      focus: new THREE.Vector3(),
      view: { aspect: 1, halfV: 0.3 },
      /**
       * When each beat became known (its moment, seconds): a crash in a
       * run played for the first time is learnt as it happens, and the
       * camera eases in from then instead of jumping halfway.
       */
      known: new Map<number, number>(),
    }),
    [],
  );

  /** Where the cast ids are now: their middle (m), or null if none shows. */
  const middleOf = (
    ids: readonly string[],
    t: number,
  ): THREE.Vector3 | null => {
    let n = 0;
    state.focus.set(0, 0, 0);
    for (const id of ids) {
      const track = tracks.get(id);
      if (!track?.length) continue;
      const p = poseAt(track, undefined, t, state.pose, metre);
      if (p.opacity < 0.5) continue;
      state.focus.x += p.x;
      state.focus.z += p.z;
      n += 1;
    }
    if (!n) return null;
    state.focus.multiplyScalar(1 / n);
    state.focus.y = 0.8;
    return state.focus;
  };

  useFrame(({ camera, size, clock: wall }) => {
    if (!isPerspective(camera)) return;
    const s = state;
    // What frames the scene now: whatever the camera is, unless it is what
    // this wrote last frame (then the framing below has not moved).
    if (
      !s.moved ||
      !camera.position.equals(s.wrote.position) ||
      !camera.quaternion.equals(s.wrote.quaternion)
    ) {
      s.base.position.copy(camera.position);
      s.base.quaternion.copy(camera.quaternion);
      s.near = camera.near;
    }
    if (off || still) {
      s.moved = false;
      return;
    }
    const t = clock.now();
    const view = s.view;
    view.aspect = size.width / Math.max(1, size.height);
    view.halfV = (camera.fov * Math.PI) / 360;

    // The scene's opening: on your car (or a crane down), then the framing.
    if (openingNow) {
      s.openFrom ??= wall.elapsedTime;
      const track = you ? tracks.get(you) : undefined;
      const car = track?.length
        ? poseAt(track, undefined, t, s.pose, metre)
        : null;
      openingShot(wall.elapsedTime - s.openFrom, s.base, car, view, s.shot);
      camera.position.copy(s.shot.position);
      camera.quaternion.copy(s.shot.quaternion);
      camera.updateMatrixWorld(true);
      fitNear(camera, s.near);
      s.wrote.position.copy(camera.position);
      s.wrote.quaternion.copy(camera.quaternion);
      s.moved = true;
      return;
    }
    s.openFrom = null;

    // The end: a done scene whose clock has stopped goes round the end loop.
    if (outro && !held && !clock.running() && clock.resting() === 0) {
      s.endFrom ??= wall.elapsedTime;
      const track = you ? tracks.get(you) : undefined;
      const car = track?.length
        ? poseAt(track, undefined, t, s.pose, metre)
        : null;
      showroomShot(
        wall.elapsedTime - s.endFrom,
        s.base,
        car && car.opacity >= 0.5 ? car : null,
        view,
        s.shot,
      );
      camera.position.copy(s.shot.position);
      camera.quaternion.copy(s.shot.quaternion);
      camera.updateMatrixWorld(true);
      fitNear(camera, s.near);
      s.wrote.position.copy(camera.position);
      s.wrote.quaternion.copy(camera.quaternion);
      s.moved = true;
      return;
    }
    if (s.endFrom !== null) {
      // Stopped: from wherever it was, back to the framing (eased below).
      s.endFrom = null;
      s.leftAt = wall.elapsedTime;
      s.left.position.copy(s.wrote.position);
      s.left.quaternion.copy(s.wrote.quaternion);
    }

    const takes = clock.takes();
    if (s.firstTake < 0 && takes > 0) s.firstTake = takes;
    // A replay of a done scene is a cut to your car, once it plays.
    const opening =
      Boolean(you) &&
      cut &&
      takes > s.firstTake &&
      (clock.running() || clock.take() > 0);

    const pose = s.shot;
    pose.position.copy(s.base.position);
    pose.quaternion.copy(s.base.quaternion);
    let moved = false;

    // A moment: pushed in on who is in it.
    let jolt = 0;
    for (const beat of beats) {
      let known = s.known.get(beat.at);
      if (known === undefined || known > t) {
        known = t;
        s.known.set(beat.at, t);
      }
      const late = known > beat.at - LATE ? smooth((t - known) / LATE) : 1;
      const k = beatWeight(beat, t) * beat.strength * late;
      if (k <= 0) continue;
      const focus = middleOf(beat.focus, t);
      if (!focus) continue;
      pushedIn(s.base, focus, k, pose);
      moved = true;
      if (beat.jolt) {
        const d = t - beat.at;
        if (d >= 0 && d < 0.5) jolt = (1 - d / 0.5) * 0.14;
      }
      break;
    }

    // A loop's last frame: the livery beat, in to your car and round it,
    // before the cut.
    const resting = clock.resting();
    if (cut && you && resting > 0) {
      const track = tracks.get(you);
      const car = track?.length
        ? poseAt(track, undefined, t, s.pose, metre)
        : null;
      if (car && car.opacity >= 0.5) {
        liveryBeat(1 - resting / LIVERY_BEAT, s.base, car, view, pose);
        moved = true;
      }
    }

    // A take's opening: from close on your car, out to the framing.
    const open01 = opening ? openingWeight(clock.take()) : 0;
    if (open01 > 0 && you) {
      const track = tracks.get(you);
      const car = track?.length
        ? poseAt(track, undefined, t, s.pose, metre)
        : null;
      if (car) {
        onYourCar(s.base, car, view, 0.3 * (1 - open01), s.scratch);
        // Out along a straight line, always looking at a point that slides
        // from your car to what the framing looks at: the car stays in the
        // picture all the way out (turning alone swings past it).
        const k = smooth(open01);
        pose.position.lerp(s.scratch.position, k);
        aimOf(s.base, s.aim);
        s.aim.lerp(s.car.set(car.x, 0.7, car.z), smooth(open01 * 1.4));
        lookFrom(pose.position, s.aim, s.scratch);
        pose.quaternion.slerp(s.scratch.quaternion, k);
        moved = true;
      }
    }

    if (jolt > 0) {
      pose.position.x += Math.sin(t * 90) * jolt;
      pose.position.y += Math.sin(t * 71 + 1) * jolt * 0.6;
      pose.position.z += Math.sin(t * 83 + 2) * jolt;
      moved = true;
    }

    // Just out of the end loop: eased from where it was to the shot.
    const leaving = (wall.elapsedTime - s.leftAt) / LEAVE;
    if (leaving < 1) {
      const k = smooth(leaving);
      pose.position.lerpVectors(s.left.position, pose.position, k);
      s.scratch.quaternion.copy(s.left.quaternion).slerp(pose.quaternion, k);
      pose.quaternion.copy(s.scratch.quaternion);
      moved = true;
    }

    if (!moved && !s.moved) return;
    // Moving, or back to the framing exactly once a move ends.
    camera.position.copy(pose.position);
    camera.quaternion.copy(pose.quaternion);
    camera.updateMatrixWorld(true);
    fitNear(camera, s.near);
    s.wrote.position.copy(camera.position);
    s.wrote.quaternion.copy(camera.quaternion);
    s.moved = moved;
  });
  return null;
}
