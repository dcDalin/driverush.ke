/**
 * The lane options guide's pictures: one road's cars lined up the way the
 * lesson sets them out, one per option, each with the line it takes through
 * the roundabout. Drawn from the trainer's own data (`queueCars`), so the
 * page and the game cannot disagree.
 *
 * Each is its own file (`routes/board-lane-options-svg.ts`, prerendered),
 * shown with an `<img>`: drawn inline, the whole board under each crop added
 * about 95 KB of markup to the page.
 */
import { fullBoardSvg, RING_R } from "@workspace/board-core/full-board";

import { queueCars } from "~/lib/board/lane-queue";

export type LaneOptionsRoad = "S" | "W";

/** Each road's picture, served from these addresses. */
export const LANE_OPTIONS_PICTURE: Record<LaneOptionsRoad, string> = {
  S: "/model-town-board/lane-options/four-lane-road.svg",
  W: "/model-town-board/lane-options/three-lane-road.svg",
};

/** The road a picture's address is for, if any. */
export function laneOptionsRoadOf(path: string): LaneOptionsRoad | undefined {
  return (Object.keys(LANE_OPTIONS_PICTURE) as LaneOptionsRoad[]).find(
    (road) => LANE_OPTIONS_PICTURE[road] === path,
  );
}

/** What the picture shows: the line-up and the roundabout, with a margin. */
function frame(road: LaneOptionsRoad) {
  const cars = queueCars(road);
  const xs = cars.map((c) => c.start.x);
  const zs = cars.map((c) => c.start.z);
  const pad = 6;
  return {
    x0: Math.min(-RING_R - pad, ...xs.map((x) => x - pad)),
    x1: Math.max(RING_R + pad, ...xs.map((x) => x + pad)),
    z0: Math.min(-RING_R - pad, ...zs.map((z) => z - pad)),
    z1: Math.max(RING_R + pad, ...zs.map((z) => z + pad)),
  };
}

/**
 * The picture's size in CSS pixels at its natural width, for the `<img>`'s
 * `width` and `height` (its shape, so the page does not jump as it loads).
 */
export function laneOptionsPictureSize(road: LaneOptionsRoad): {
  width: number;
  height: number;
} {
  const view = frame(road);
  const width = 720;
  return {
    width,
    height: Math.round((width * (view.z1 - view.z0)) / (view.x1 - view.x0)),
  };
}

/** The picture itself, an SVG document. */
export function laneOptionsPicture(road: LaneOptionsRoad): string {
  const cars = queueCars(road);
  return fullBoardSvg({
    view: frame(road),
    cars: cars.map((c) => ({ ...c.start, color: c.paint })),
    routes: cars.map((c) => ({
      points: c.option.route.points,
      color: c.paint,
      width: 0.7,
      opacity: 0.85,
      arrow: true,
    })),
  });
}
