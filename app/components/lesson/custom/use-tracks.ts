/**
 * Moves the things in a scene along tracks: where each one is at each
 * second, as plain numbers (the same numbers a task is judged on, so the
 * picture and the verdict cannot disagree). Each track becomes one Web
 * Animation of `transform`, which the browser runs on the compositor like a
 * CSS animation; nothing is drawn again per frame.
 *
 *     const tracks = useTracks(TRACKS, { duration: 12, loop: true, run });
 *     <g ref={tracks.bind("matatu")} style={tracks.rest("matatu")}>...</g>
 *     tracks.now(); // seconds into the loop, for the judge
 *
 * A track only moves its thing over the flat of an `<IsoStage>`; a key's
 * `r` is which way it heads, and a `<Vehicle {...tracks.facing(name)}>`
 * inside it shows the picture for that heading (each picture it may need
 * is drawn, and all but one hidden, by an opacity animation that steps).
 */
import * as React from "react";

import { frameOf } from "~/lib/lesson/iso";

export type Key = {
  /** Seconds from the start. */
  t: number;
  x: number;
  y: number;
  /** Degrees, clockwise; 0 is heading right. */
  r?: number;
  /** How the stretch that starts at this key is driven. */
  ease?: string;
  /** How much of it shows (0 to 1), for something that comes into sight. */
  o?: number;
};

export type Track = readonly Key[];

function pose(key: Key | undefined): string {
  if (!key) return "none";
  return `translate(${key.x}px, ${key.y}px)`;
}

/** Where a track heads at each moment it changes picture, sampled finely. */
export function headingAt(track: Track, t: number): number {
  const i = track.findIndex((key) => key.t > t);
  if (i <= 0) return (i === 0 ? track[0] : track.at(-1))?.r ?? 0;
  const a = track[i - 1]!;
  const b = track[i]!;
  const k = (t - a.t) / (b.t - a.t || 1);
  return (a.r ?? 0) + ((b.r ?? 0) - (a.r ?? 0)) * k;
}

const SAMPLE = 1 / 30;

/** Every heading a track takes, for the pictures its vehicle needs. */
export function headingsOf(track: Track): number[] {
  const seen: number[] = [];
  const end = track.at(-1)?.t ?? 0;
  for (let t = 0; t <= end + SAMPLE; t += SAMPLE) {
    const r = Math.round(headingAt(track, t));
    if (!seen.includes(r)) seen.push(r);
  }
  return seen;
}

/** Steps each picture of a turning vehicle on and off as it turns. */
function frameAnimations(
  element: SVGGElement,
  track: Track,
  duration: number,
  options: KeyframeAnimationOptions,
): Animation[] {
  const pictures = element.querySelectorAll<SVGGElement>("[data-frame]");
  if (!pictures.length) return [];
  const yaw = Number(element.closest("[data-yaw]")?.getAttribute("data-yaw"));
  const changes: { t: number; frame: number }[] = [];
  for (let t = 0; t <= duration + SAMPLE / 2; t += SAMPLE) {
    const frame = frameOf(headingAt(track, Math.min(t, duration)), yaw || 0);
    if (changes.at(-1)?.frame !== frame) {
      changes.push({ t: Math.min(t, duration), frame });
    }
  }
  return Array.from(pictures, (picture) => {
    const mine = Number(picture.dataset.frame);
    const keys: Keyframe[] = changes.map((c) => ({
      offset: Math.min(1, c.t / duration),
      opacity: c.frame === mine ? 1 : 0,
      easing: "step-end",
    }));
    keys.push({ offset: 1, opacity: changes.at(-1)?.frame === mine ? 1 : 0 });
    return picture.animate(keys, options);
  });
}

export function useTracks<Name extends string>(
  tracks: Record<Name, Track>,
  options: {
    /** Seconds. */
    duration: number;
    loop?: boolean;
    paused?: boolean;
    /** Start again from `startAt` whenever this changes. */
    run: string | number;
    /** Seconds into the tracks to start from. */
    startAt?: number;
    /** Show where everything ends up, without the journey. */
    finished?: boolean;
  },
) {
  const { duration, loop = false, paused = false, run, startAt = 0 } = options;
  const finished = options.finished ?? false;
  const elements = React.useRef(new Map<Name, SVGGElement>());
  const animations = React.useRef<Animation[]>([]);
  // The tracks as they are when a run starts: a new object every render
  // must not restart the run.
  const latest = React.useRef(tracks);
  const from = React.useRef(startAt);
  React.useLayoutEffect(() => {
    latest.current = tracks;
    from.current = startAt;
  });

  React.useEffect(() => {
    const made: Animation[] = [];
    const still =
      !loop &&
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    for (const [name, element] of elements.current) {
      const track = latest.current[name];
      if (!track || track.length < 2 || !element.animate) continue;
      const timing: KeyframeAnimationOptions = {
        duration: duration * 1000,
        iterations: loop ? Infinity : 1,
        fill: "both",
      };
      const moves = [
        element.animate(
          track.map((key, i) => ({
            transform: pose(key),
            ...(key.o === undefined ? {} : { opacity: key.o }),
            // The last key at exactly 1: a hair short (rounding) and the
            // browser ends on the element's resting style, the start.
            offset:
              i === track.length - 1 && key.t >= duration - 0.05
                ? 1
                : Math.max(0, Math.min(1, key.t / duration)),
            easing: key.ease ?? "linear",
          })),
          timing,
        ),
        ...frameAnimations(element, track, duration, timing),
      ];
      for (const animation of moves) {
        animation.currentTime = from.current * 1000;
        if (finished || still) animation.finish();
        made.push(animation);
      }
    }
    animations.current = made;
    return () => {
      for (const animation of made) animation.cancel();
      animations.current = [];
    };
  }, [run, duration, loop, finished]);

  // A new moment to stand at, with nothing else changed: the same
  // animations, moved (a slider dragging through a scene).
  React.useEffect(() => {
    for (const animation of animations.current) {
      if (animation.playState !== "finished") {
        animation.currentTime = startAt * 1000;
      }
    }
  }, [startAt]);

  React.useEffect(() => {
    for (const animation of animations.current) {
      if (animation.playState === "finished") continue;
      if (paused) animation.pause();
      else animation.play();
    }
  }, [paused, run, duration, loop, finished]);

  return {
    bind: (name: Name) => (element: SVGGElement | null) => {
      if (element) elements.current.set(name, element);
      else elements.current.delete(name);
    },
    /** Where a track rests, for before the animation takes over. */
    rest: (name: Name): React.CSSProperties => {
      const key = finished ? tracks[name].at(-1) : tracks[name][0];
      return {
        transform: pose(key),
        ...(key?.o === undefined ? {} : { opacity: key.o }),
      };
    },
    /** For the `<Vehicle>` a track moves: where it heads at rest, and every way it turns. */
    facing: (name: Name) => {
      const track = tracks[name];
      const rest = finished ? track.at(-1) : track[0];
      return { heading: rest?.r ?? 0, turns: headingsOf(track), track };
    },
    /** Seconds into the tracks (into the loop, when looping). */
    now: () => {
      const time = Number(animations.current[0]?.currentTime ?? 0) / 1000;
      return loop ? time % duration : Math.min(time, duration);
    },
  };
}
