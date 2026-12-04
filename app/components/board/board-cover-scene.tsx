/**
 * The board's cover, as a scene: the game's own table at its best quality,
 * the school's saloon on the roundabout and two more of its cars waiting on
 * the road in, the camera low beside the saloon with the island and the
 * school's banner behind it (owner, 2026-12-04: the old view from high
 * "doesn't make users want to play"; `coverPose`). It wears the paint of
 * the school on the board for this visit (`?sponsor=`, a held `?livery=`
 * preview).
 *
 * Two places photograph it: `/tools/og?card=board-3d` (the scripts, with
 * its `tweaks` from the address) and the console's Board pictures
 * (`livery-stills.tsx`), drawn right in the page: the site is never framed
 * (`X-Frame-Options: DENY`). Always 1200 x 630; shrink it with CSS.
 */
import * as React from "react";

import { coverPose, direct, still } from "~/lib/board/director";
import {
  dirOf,
  laneBearing,
  lanePoint,
  ringRadius,
} from "~/lib/board/geometry";
import type { Seat } from "~/lib/board/joystick";
import { car as boardCar } from "~/lib/board/runtime";
import { cam, panBy } from "~/lib/board/stage";

const BoardTable = React.lazy(() => import("~/components/board/board-table"));

/** The scene's own size: the cover's, and the social card's. */
export const COVER_SIZE = { width: 1200, height: 630 } as const;

/**
 * Two more cars waiting on the road in, beside the saloon going round. With a
 * school on the board all three wear its paint, as a lane lesson's line-up
 * does. Lane and distance from the roundabout.
 */
const STILL_CARS = [
  { car: "pickup", paint: "#c8102e", plate: "KDA 101B", lane: 1, along: 41 },
  { car: "suv", paint: "#1e8449", plate: "KCB 442T", lane: 4, along: 39.5 },
] as const;

/** Where the car stands and where the camera looks; each one can be moved. */
export const COVER_DEFAULTS = {
  // The seat's own view (behind `shot: "ring"`): the roundabout as a phone
  // shows it while driving round (owner, 2026-11-21).
  seat: "south" as Seat,
  x: -11,
  z: 3,
  span: 54,
  // On ring lane 2 at this bearing, in degrees, unless `carX` stands it on
  // a road instead.
  bearing: 180,
  carX: null as number | null,
  carZ: 38,
  carHeading: 8,
  // a right lock to follow ring lane 2 round the island
  steer: 0.17,
  // The cover (`coverPose`): round the car from its nose, metres, the lean
  // of the look toward the island, the lens.
  shot: "cover" as "cover" | "ring",
  angle: 62,
  dist: 8,
  height: 2.5,
  aim: 0.5,
  fov: 34,
};

export type CoverTweaks = Partial<typeof COVER_DEFAULTS>;

const RING_LANE = 2;

export default function BoardCoverScene({
  tweaks,
  pixelRatio,
  onDrawn,
}: {
  tweaks?: CoverTweaks;
  /** Pixels per CSS pixel: 2 makes a 2400 x 1260 picture. */
  pixelRatio?: number;
  /** The table is drawn and posed (the wraps may still be arriving). */
  onDrawn?: () => void;
}) {
  const t = { ...COVER_DEFAULTS, ...tweaks };
  const [mounted, setMounted] = React.useState(false);
  React.useEffect(() => setMounted(true), []);

  /** Stand the car in its place and hold the camera on the framing. */
  const pose = React.useCallback(() => {
    const bearing = (t.bearing * Math.PI) / 180;
    const r = ringRadius(RING_LANE);
    const out = dirOf(bearing);
    boardCar.x = t.carX ?? out.x * r;
    boardCar.z = t.carX === null ? out.z * r : t.carZ;
    // clockwise: a quarter turn on from where it is on the ring
    boardCar.heading =
      t.carX === null ? bearing + Math.PI / 2 : (t.carHeading * Math.PI) / 180;
    boardCar.speed = 0;
    boardCar.steer = t.steer;
    cam.free = true;
    cam.follow = false;
    cam.lift = 0;
    cam.side = 0;
    cam.x = t.x;
    cam.z = t.z;
    cam.span = t.span;
    // asks the scene for a frame, and leaves the view where it is
    panBy(0, 0);
    direct(
      t.shot === "cover"
        ? still(
            coverPose(boardCar, {
              angle: t.angle,
              dist: t.dist,
              height: t.height,
              aim: t.aim,
              fov: t.fov,
            }),
          )
        : null,
    );
    // Posed again only when a number changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [JSON.stringify(t)]);
  React.useEffect(() => {
    if (mounted) pose();
  }, [mounted, pose]);
  // Leaving: the camera is the game's too.
  React.useEffect(() => () => direct(null), []);

  return (
    <div
      style={{ width: COVER_SIZE.width, height: COVER_SIZE.height }}
      className="bg-[#4f4c47]"
    >
      {mounted && (
        <React.Suspense fallback={null}>
          <BoardTable
            challenge={null}
            extraCars={STILL_CARS.map((spot) => ({
              car: spot.car,
              paint: spot.paint,
              plate: spot.plate,
              school: true,
              ...lanePoint("S", "approach", spot.lane, spot.along),
              heading: laneBearing("S", "approach"),
            }))}
            driving={false}
            attempt={0}
            tier="high"
            // a still: sharp, and with the promotions off
            pixelRatio={pixelRatio ?? window.devicePixelRatio}
            seat={t.seat}
            car="saloon"
            onReady={() => {
              pose();
              onDrawn?.();
            }}
          />
        </React.Suspense>
      )}
    </div>
  );
}
