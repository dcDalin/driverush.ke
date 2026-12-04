/**
 * The learner's car in a lesson scene wears the visit's livery, as it does
 * on the board (`sponsor-visit.ts` decides whose: the school of a running
 * pass, else a rotation): the school's paint and the name board on its
 * roof. The scene waits for both behind its loader (owner, 2026-11-22: a
 * car is never shown plain, then painted), at most `CAR_PATIENCE`; a paint
 * that does not come leaves the car in the school's base colour.
 */
import * as React from "react";
import type * as THREE from "three";

import {
  loadPicture,
  loadWrap,
  wearWrap,
} from "~/components/board/board-sponsor";
import { wearTopBoard } from "~/components/board/top-board";
import type { BoardCarId } from "~/lib/board/cars";
import type { BoardTier } from "~/lib/board/quality";
import type { Sponsor } from "~/lib/board/school-catalog";
import { sponsorShown, visitSponsor } from "~/lib/board/sponsor-visit";

/** How long the scene waits for the paint on a slow line (ms), as the board does. */
const CAR_PATIENCE = 8000;

const pictures = new Map<string, Promise<THREE.Texture | null>>();

function within<T>(promise: Promise<T>): Promise<T | null> {
  return Promise.race([
    promise.catch(() => null),
    new Promise<null>((done) =>
      window.setTimeout(() => done(null), CAR_PATIENCE),
    ),
  ]);
}

function picture(
  url: string,
  kind: "wrap" | "flat",
  anisotropy: number,
): Promise<THREE.Texture | null> {
  const key = `${kind}:${url}`;
  let p = pictures.get(key);
  if (!p) {
    p = within(
      kind === "wrap"
        ? loadWrap(url, anisotropy)
        : loadPicture(url, anisotropy),
    );
    pictures.set(key, p);
  }
  return p;
}

let decided: Promise<Sponsor | null> | null = null;

/**
 * `?promos=off`: no livery and no ads (the stills' photographers: a still
 * is shown to anyone whose phone cannot draw the scene, paying or not).
 */
export function promosOff(): boolean {
  try {
    return new URLSearchParams(window.location.search).get("promos") === "off";
  } catch {
    return false;
  }
}

/** Whose livery this visit wears, decided once, out of any render. */
export function liveryDecided(): Promise<Sponsor | null> {
  decided ??= new Promise((done) =>
    window.setTimeout(() => done(promosOff() ? null : visitSponsor()), 0),
  );
  return decided;
}

/**
 * Paints the learner's car (`holder`, whose `userData.model` is the car
 * model) in the visit's livery; suspends the scene until it can.
 */
export function YouLivery({
  holder,
  base,
  tier,
  carId = "saloon",
}: {
  /** The car's holder (its `userData.model` is the car). */
  holder: React.RefObject<THREE.Object3D | null>;
  /** The model the car is: its own wrap of the livery. */
  carId?: BoardCarId;
  /** The car's own colour, without a livery. */
  base: string;
  tier: BoardTier;
}) {
  const sponsor = React.use(liveryDecided());
  const small = tier === "low";
  const paint = sponsor?.livery?.cars[carId] ?? sponsor?.livery?.cars.saloon;
  const wrap = paint
    ? React.use(picture(small ? paint.lo : paint.hi, "wrap", small ? 4 : 16))
    : null;
  const board = sponsor?.topBoard;
  const roof = board
    ? React.use(picture(board.src, "flat", small ? 4 : 16))
    : null;
  React.useLayoutEffect(() => {
    // Once per look: wearing it again (an effect run twice) would swap in
    // new materials and free the old ones while the scene's shaders are
    // still being compiled from them.
    const car = holder.current;
    if (!car) return;
    const look = `${wrap?.uuid ?? sponsor?.livery?.base ?? base}|${roof?.uuid ?? ""}|${small}`;
    if (car.userData.worn === look) return;
    car.userData.worn = look;
    wearWrap(car, wrap, sponsor?.livery?.base ?? base);
    wearTopBoard(car, board, roof, small);
  }, [holder, wrap, roof, board, base, small, sponsor]);
  React.useEffect(() => {
    if (sponsor && (wrap || roof)) sponsorShown(sponsor, "car");
  }, [sponsor, wrap, roof]);
  return null;
}
