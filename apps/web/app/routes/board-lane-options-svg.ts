/**
 * The lane options guide's two pictures as SVG files
 * (`lib/board/lane-options-picture.ts`), prerendered beside the guide.
 */
import {
  laneOptionsPicture,
  laneOptionsRoadOf,
} from "~/lib/board/lane-options-picture";

import type { Route } from "./+types/board-lane-options-svg";

export function loader({ url }: Route.LoaderArgs) {
  const road = laneOptionsRoadOf(url.pathname);
  if (!road) throw new Response("Not found", { status: 404 });
  return new Response(laneOptionsPicture(road), {
    headers: { "Content-Type": "image/svg+xml; charset=utf-8" },
  });
}
