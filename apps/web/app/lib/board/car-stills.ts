/**
 * Pictures of the board's cars in a school's paint, taken in the browser
 * for the fleet pages (owner, 2026-12-16: a school and staff see each car
 * in its livery). Liveries have no stills of their own (owner, 2026-12-05),
 * and eight live 3D views on one page would be too many, so one hidden
 * canvas (`components/livery/car-still-studio.tsx`, loaded only when a
 * picture is wanted) draws each car in turn, waits until it wears its
 * paint, and hands back a picture. They are kept for the visit, so a car
 * is drawn once however often it is shown.
 *
 * This file has no three.js in it: cards ask with `useCarStill`, the
 * studio works through `useStillQueue`.
 */
import type { BoardCarId } from "@workspace/board-core/cars";
import * as React from "react";

import type { FleetLivery } from "./fleet";
import type { TopBoard } from "./school-catalog";

export type StillJob = {
  car: BoardCarId;
  /** The car's paint (its `lo` picture is plenty for a card), or none. */
  wrap: string | null;
  base: string;
  roof: TopBoard | null;
};

export type Still =
  { state: "waiting" } | { state: "ready"; src: string } | { state: "failed" };

/** One picture per look: the same car in the same paint is the same picture. */
export function stillKey(job: StillJob): string {
  return [job.car, job.wrap ?? "", job.roof?.src ?? "", job.base].join("|");
}

/** A car's picture in a livery: its `lo` paint is plenty for a card. */
export function stillJob(livery: FleetLivery, car: BoardCarId): StillJob {
  return {
    car,
    wrap: livery.cars[car]?.lo ?? null,
    base: livery.base,
    roof: livery.topBoard ?? null,
  };
}

/** At most this many pictures are kept (the oldest goes first). */
export const STILLS_KEPT = 160;

const taken = new Map<string, string | null>();
let queue: { key: string; job: StillJob }[] = [];
const listeners = new Set<() => void>();

function notify() {
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** Asks for a car's picture; asking again for one taken or waiting is free. */
export function requestStill(job: StillJob) {
  const key = stillKey(job);
  if (taken.has(key) || queue.some((q) => q.key === key)) return;
  queue = [...queue, { key, job }];
  notify();
}

/** A picture is taken (`null`: it could not be). */
export function finishStill(key: string, src: string | null) {
  taken.delete(key);
  taken.set(key, src);
  while (taken.size > STILLS_KEPT) {
    const oldest = taken.keys().next().value;
    if (oldest === undefined) break;
    taken.delete(oldest);
  }
  queue = queue.filter((q) => q.key !== key);
  notify();
}

/** A card no longer on screen gives up its place in the line. */
export function dropStill(job: StillJob) {
  const key = stillKey(job);
  const before = queue.length;
  queue = queue.filter((q) => q.key !== key);
  if (queue.length !== before) notify();
}

/** The picture of a car in a look: asked for when first shown. */
export function useCarStill(job: StillJob | null): Still {
  const key = job ? stillKey(job) : null;
  const src = React.useSyncExternalStore(
    subscribe,
    () => (key ? taken.get(key) : undefined),
    () => undefined,
  );
  React.useEffect(() => {
    if (!job) return;
    requestStill(job);
    return () => dropStill(job);
    // The key says everything the job does.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  if (src === undefined) return { state: "waiting" };
  return src === null ? { state: "failed" } : { state: "ready", src };
}

const EMPTY = null;

/** The next picture to take, for the studio. */
export function useStillQueue(): { key: string; job: StillJob } | null {
  return React.useSyncExternalStore(
    subscribe,
    () => queue[0] ?? EMPTY,
    () => EMPTY,
  );
}

/** For tests: forget every picture and the line. */
export function resetStills() {
  taken.clear();
  queue = [];
  notify();
}
