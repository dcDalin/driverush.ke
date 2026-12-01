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
 * A track's art is drawn around 0,0 heading right; a key's `r` turns it.
 */
import * as React from "react";

export type Key = {
  /** Seconds from the start. */
  t: number;
  x: number;
  y: number;
  /** Degrees, clockwise; 0 is heading right. */
  r?: number;
  /** How the stretch that starts at this key is driven. */
  ease?: string;
};

export type Track = readonly Key[];

function pose(key: Key | undefined): string {
  if (!key) return "none";
  return `translate(${key.x}px, ${key.y}px) rotate(${key.r ?? 0}deg)`;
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
      const animation = element.animate(
        track.map((key) => ({
          transform: pose(key),
          offset: Math.max(0, Math.min(1, key.t / duration)),
          easing: key.ease ?? "linear",
        })),
        {
          duration: duration * 1000,
          iterations: loop ? Infinity : 1,
          fill: "both",
        },
      );
      animation.currentTime = from.current * 1000;
      if (finished || still) animation.finish();
      made.push(animation);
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
    rest: (name: Name): React.CSSProperties => ({
      transform: pose(finished ? tracks[name].at(-1) : tracks[name][0]),
    }),
    /** Seconds into the tracks (into the loop, when looping). */
    now: () => {
      const time = Number(animations.current[0]?.currentTime ?? 0) / 1000;
      return loop ? time % duration : Math.min(time, duration);
    },
  };
}
