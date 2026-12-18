/**
 * `<BoardLook at="roundabout" />`: the real 3D table inside a teaching card
 * (`<Teach>`, `<WorkedExample>`), the camera flown to the painted things
 * it names and the part lit up, as the instructor points at it on the
 * school's board. Several things: `at="stop-line give-way-line"`. The
 * words for each are `features.ts`'s, the board trainer's own.
 */
import {
  BOARD_FEATURES,
  type BoardFeature,
} from "@workspace/board-core/features";

import { direct, drift, establish } from "~/lib/board/director";
import { flyTo, useStage } from "~/lib/board/stage";

import { BoardSlot, boxOf, padBox } from "./board-frame";
import { useBoardSlot } from "./board-stage-host";

/** The largest part of the board lit up, metres across. */
const LIGHT_UP_TO = 32;

/** The features named, in the order written; unknown names are left out. */
export function featuresOf(at: string): BoardFeature[] {
  return at
    .split(/\s+/)
    .filter(Boolean)
    .flatMap((id) => BOARD_FEATURES.filter((f) => f.id === id));
}

export function BoardLook({ at }: { at: string }) {
  const features = featuresOf(at);
  const lit = features.length > 0 ? boxOf(features.map((f) => f.box)) : null;
  const { slot } = useBoardSlot(({ painted, once }) => {
    if (!lit) return;
    // A small part is lit; a big one (the roundabout, a whole road) is shown
    // by the camera alone: a light that size only washes the grass yellow.
    const across = Math.max(lit.x1 - lit.x0, lit.z1 - lit.z0);
    useStage.getState().show([], across <= LIGHT_UP_TO ? lit : null);
    flyTo(padBox(lit, 4));
    if (!painted) return;
    // The lesson's first look at the table sweeps in through the classroom
    // (the school's room, its banners); after that, a glide to the part
    // and a slow drift over it while the card is read.
    direct(once("establish") ? establish(lit) : drift(lit));
  });
  if (!lit) return null;
  return (
    <figure className="board-look m-0 flex flex-col items-center gap-1.5">
      <BoardSlot
        slotRef={slot}
        label={`The model town board: ${features.map((f) => f.name.toLowerCase()).join(", ")}, lit up.`}
      />
      <figcaption className="lt-small text-center text-ink-2">
        {features.map((f) => f.name).join(" · ")}
      </figcaption>
    </figure>
  );
}
