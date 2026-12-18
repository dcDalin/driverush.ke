/**
 * The board half of `/schools`' livery viewer (`livery-peek.tsx`), loaded
 * only when the viewer comes near the screen, so none of the board's code
 * (the table, its camera director, the car's runtime) is in the page's
 * first download.
 *
 * The game's own table (`BoardTable`, not `BoardViewer`: a pitch page's
 * visit is not a learner loading the board) with the school's saloon on the
 * roundabout, as on the board's cover, the camera circling it for ever
 * (`showcase`); a still view when less motion is asked. The board wears
 * the school with `holdPreview` while this is mounted, and `releasePreview`
 * hands it back after, so a learner's own school or turns are untouched.
 */
import { dirOf, ringRadius } from "@workspace/board-core/geometry";
import * as React from "react";

import BoardTable from "~/components/board/board-table";
import {
  coverPose,
  direct,
  type Shot,
  showcase,
  still,
} from "~/lib/board/director";
import type { BoardTier } from "~/lib/board/quality";
import { car as boardCar } from "~/lib/board/runtime";
import type { Sponsor } from "~/lib/board/school-catalog";
import { holdPreview, releasePreview } from "~/lib/board/sponsor-visit";
import { cam, panBy } from "~/lib/board/stage";

/** Ring lane 2, at the bottom of the roundabout: where the cover stands it. */
const RING_LANE = 2;
const BEARING = Math.PI;

/** The car on the roundabout, the camera free to circle it. */
function poseCar() {
  const r = ringRadius(RING_LANE);
  const out = dirOf(BEARING);
  boardCar.x = out.x * r;
  boardCar.z = out.z * r;
  // clockwise round the island
  boardCar.heading = BEARING + Math.PI / 2;
  boardCar.speed = 0;
  boardCar.steer = 0.17;
  cam.free = true;
  cam.follow = false;
  cam.lift = 0;
  cam.side = 0;
  // asks the scene for a frame, and leaves the view where it is
  panBy(0, 0);
}

/**
 * Round the car for ever, slowly; held on the cover's view when less
 * motion is asked, or for a photograph (`still`).
 */
function film(hold: boolean, view?: CoverView) {
  if (hold || window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
    direct(still(coverPose(boardCar, view)));
    return;
  }
  const round: Shot = { ...showcase(null, 16) };
  round.then = round;
  direct(round);
}

/** Where a photograph's camera stands round the car (`coverPose`'s options). */
export type CoverView = NonNullable<Parameters<typeof coverPose>[1]>;

/** The lighter picture on a phone, the full one on a bigger screen. */
function tierHere(): BoardTier {
  return window.matchMedia("(max-width: 767px)").matches ? "low" : "high";
}

export default function BoardPeekScene({
  school,
  onDrawn,
  still = false,
  view,
}: {
  school: Sponsor;
  /** The board is painted and the camera is rolling. */
  onDrawn: () => void;
  /** Hold the cover's view instead of circling (a photograph's). */
  still?: boolean;
  /** The held view, when not the cover's own. */
  view?: CoverView;
}) {
  const [tier] = React.useState(tierHere);

  React.useEffect(() => {
    holdPreview(school);
  }, [school]);
  React.useEffect(
    () => () => {
      direct(null);
      releasePreview();
    },
    [],
  );

  return (
    <BoardTable
      challenge={null}
      driving={false}
      attempt={0}
      tier={tier}
      seat="south"
      car="saloon"
      onReady={() => {
        poseCar();
        film(still, view);
        onDrawn();
      }}
    />
  );
}
