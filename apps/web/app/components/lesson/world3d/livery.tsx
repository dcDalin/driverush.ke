/**
 * The learner's car in a lesson scene wears the visit's livery, as it does
 * on the board (`sponsor-visit.ts` decides whose: the school of a running
 * pass, else a rotation): the school's paint and the name board on its
 * roof, worn by the board's own car (`<BoardCar>`). The scene waits for both
 * behind its loader (owner, 2026-11-22: a car is never shown plain, then
 * painted), at most `CAR_PATIENCE`; a paint that does not come leaves the
 * car in the school's base colour.
 */
import type { RoofArt } from "@workspace/board-3d/table/board-car";
import { useSturdyTexture } from "@workspace/board-3d/use-sturdy-texture";
import type { BoardCarId } from "@workspace/board-core/cars";
import * as React from "react";

import type { BoardTier } from "~/lib/board/quality";
import type { Sponsor } from "~/lib/board/school-catalog";
import { sponsorShown, visitSponsor } from "~/lib/board/sponsor-visit";

/** How long the scene waits for the paint on a slow line (ms), as the board does. */
const CAR_PATIENCE = 8000;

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

/** What the learner's car wears: for `<BoardCar>`. */
export type YouLook = {
  base: string;
  wrap: string | null;
  roof: RoofArt | null;
};

/**
 * The visit's livery for the learner's car (model `carId`): suspends the
 * scene until its paint and roof board are in the picture cache, or the
 * wait has run out (then the school's plain body colour, no board).
 */
export function useYouLivery({
  base,
  tier,
  carId = "saloon",
}: {
  /** The car's own colour, without a livery. */
  base: string;
  tier: BoardTier;
  /** The model the car is: its own wrap of the livery (fitted per vehicle). */
  carId?: BoardCarId;
}): YouLook {
  const sponsor = React.use(liveryDecided());
  const small = tier === "low";
  const paint = sponsor?.livery?.cars[carId] ?? sponsor?.livery?.cars.saloon;
  const wrapUrl = paint ? (small ? paint.lo : paint.hi) : null;
  const board = sponsor?.topBoard ?? null;
  const wrapIn = wrapUrl
    ? React.use(useSturdyTexture.ready(wrapUrl, CAR_PATIENCE))
    : false;
  const roofIn = board
    ? React.use(useSturdyTexture.ready(board.src, CAR_PATIENCE))
    : false;
  const look = React.useMemo<YouLook>(
    () => ({
      base: sponsor?.livery?.base ?? base,
      wrap: wrapIn ? wrapUrl : null,
      roof: roofIn && board ? { spec: board, src: board.src } : null,
    }),
    [sponsor, base, wrapIn, wrapUrl, roofIn, board],
  );
  React.useEffect(() => {
    if (sponsor && (look.wrap || look.roof)) sponsorShown(sponsor, "car");
  }, [sponsor, look]);
  return look;
}
