/**
 * Drives the car along the theory road: from the stop it was last seen at
 * to the learner's next stop, once, when they come back to the road after
 * finishing something. The car's place is remembered on this phone only (it
 * is how the road looked last time, not progress).
 *
 * The drive sets the car's transform straight on its SVG group each frame
 * (no React render per frame), eased so it pulls away and brakes gently,
 * and can carry the page with it (`follow`) until the learner scrolls
 * themself. With reduced motion the car is simply at its stop.
 */
import * as React from "react";

import {
  driveDuration,
  driveEase,
  type Pose,
  poseAt,
  type Road,
} from "~/lib/lesson/road";

import { placeCar } from "./livery-car";

/**
 * How long a page takes to come in (its view transition, `motion.css`),
 * with a little to spare: the page is not scrolled before then.
 */
export const PAGE_IN_MS = 240;

/** Where the car was last parked (a stop's id). This phone only. */
export const CAR_KEY = "driverush:theory-car";

export type Drive = {
  /** The stop the car is parked at (an index into the road's stops). */
  parked: number;
  driving: boolean;
  /** The stop just reached by a drive (for its arrival pop), else null. */
  arrived: number | null;
  /** The drive crossed into a new chapter (confetti). */
  crossedChapter: boolean;
};

const place = (el: SVGGElement | null, pose: Pose) => placeCar(el, pose);

function readCar(): string | null {
  try {
    return window.localStorage.getItem(CAR_KEY);
  } catch {
    return null;
  }
}

function saveCar(id: string) {
  try {
    window.localStorage.setItem(CAR_KEY, id);
  } catch {
    // Storage blocked: the car just starts at the next stop next time.
  }
}

export function useCarDrive({
  road,
  ids,
  order,
  chapters,
  target,
  ready,
  follow,
  carRef,
  frameRef,
  onDepart,
  onArrive,
}: {
  road: Road;
  /** The id of each stop drawn, in road order. */
  ids: readonly string[];
  /** Every stop's id in course order (the drawn ones may be a part). */
  order: readonly string[];
  /** The chapter of each stop drawn. */
  chapters: readonly string[];
  /** The stop the car should end at (an index into `ids`). */
  target: number;
  /** The learner's progress has been read. */
  ready: boolean;
  /** Scroll the page with the car. */
  follow: boolean;
  carRef: React.RefObject<SVGGElement | null>;
  /** The road's box on the page, to turn road units into page pixels. */
  frameRef: React.RefObject<HTMLElement | null>;
  onDepart?: () => void;
  onArrive?: (crossedChapter: boolean) => void;
}): Drive {
  const [drive, setDrive] = React.useState<Drive>({
    parked: target,
    driving: false,
    arrived: null,
    crossedChapter: false,
  });
  const callbacks = React.useRef({ onDepart, onArrive });
  React.useLayoutEffect(() => {
    callbacks.current = { onDepart, onArrive };
  });
  const targetId = ids[target];

  React.useEffect(() => {
    if (!ready || targetId === undefined) return;
    const car = carRef.current;
    const end = road.stopAt[target] ?? 0;
    const park = () => {
      place(car, poseAt(road, end));
      saveCar(targetId);
      setDrive((d) => ({ ...d, parked: target, driving: false }));
    };

    // Where it was last seen: a stop drawn here, one before this part of
    // the road (it drives in from the top), or nowhere to drive from.
    const saved = readCar();
    const savedAt = saved === null ? -1 : ids.indexOf(saved);
    const savedOrder = saved === null ? -1 : order.indexOf(saved);
    const targetOrder = order.indexOf(targetId);
    const behind = savedOrder !== -1 && savedOrder < targetOrder;
    const reduce = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;
    if (!behind || reduce) {
      park();
      return;
    }
    const start = savedAt === -1 ? 0 : (road.stopAt[savedAt] ?? 0);
    const crossed = savedAt === -1 || chapters[savedAt] !== chapters[target];
    const distance = end - start;
    const duration = driveDuration(distance);
    place(car, poseAt(road, start));
    setDrive({
      parked: savedAt === -1 ? target : savedAt,
      driving: true,
      arrived: null,
      crossedChapter: false,
    });

    // The page follows the car until the learner scrolls or taps
    // themself: from then on it never moves under their finger.
    let following = follow;
    const letGo = () => {
      following = false;
    };
    window.addEventListener("wheel", letGo, { passive: true });
    window.addEventListener("touchstart", letGo, { passive: true });
    window.addEventListener("touchmove", letGo, { passive: true });
    const look = (y: number, smooth: boolean) => {
      const frame = frameRef.current;
      if (!following || !frame) return;
      const box = frame.getBoundingClientRect();
      const onPage = box.top + window.scrollY + (y / road.height) * box.height;
      window.scrollTo({
        top: Math.max(0, onPage - window.innerHeight * 0.45),
        behavior: smooth ? "smooth" : "auto",
      });
    };

    let frame = 0;
    let began = 0;
    // A tap or a key anywhere skips the drive: the car is at its stop at
    // once, and the page stays where the learner has it.
    let skip = false;
    const skipIt = () => {
      skip = true;
      following = false;
    };
    window.addEventListener("pointerdown", skipIt, { passive: true });
    window.addEventListener("keydown", skipIt);
    // Once the page has come in (its view transition, `motion.css`, is
    // 200 ms: a scroll during it shows the page shifted under its header,
    // a dark band above it), straight to where the car starts (a long
    // smooth scroll would be a wait of its own), and it pulls away.
    const wait = window.setTimeout(() => {
      look(poseAt(road, start).y, false);
      callbacks.current.onDepart?.();
      const tick = (now: number) => {
        if (!began) began = now;
        const t = skip ? 1 : Math.min(1, (now - began) / duration);
        const pose = poseAt(road, start + distance * driveEase(t));
        place(car, pose);
        look(pose.y, false);
        if (t < 1) {
          frame = requestAnimationFrame(tick);
          return;
        }
        saveCar(targetId);
        setDrive({
          parked: target,
          driving: false,
          arrived: target,
          crossedChapter: crossed,
        });
        callbacks.current.onArrive?.(crossed);
      };
      frame = requestAnimationFrame(tick);
    }, PAGE_IN_MS);

    return () => {
      window.clearTimeout(wait);
      window.removeEventListener("pointerdown", skipIt);
      window.removeEventListener("keydown", skipIt);
      cancelAnimationFrame(frame);
      window.removeEventListener("wheel", letGo);
      window.removeEventListener("touchstart", letGo);
      window.removeEventListener("touchmove", letGo);
    };
    // The road and the lists are rebuilt each render; the ids say when they change.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, targetId, ids.join("|"), follow]);

  return drive;
}
