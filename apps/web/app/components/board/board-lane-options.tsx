/**
 * One road's lane options, for the lane options guide: a picture of the cars
 * lined up the way the lesson sets them out, one per option, each with the
 * line it takes through the roundabout, and a table of what each lane may do.
 * Both come from the data the trainer's lane options levels use
 * (`laneOptions`, `queueCars`), so the page and the game cannot disagree;
 * the picture is a file of its own (`lib/board/lane-options-picture.ts`).
 */
import { ARMS } from "@workspace/board-core/geometry";
import { laneOptions } from "@workspace/board-core/route-demos";

import { UNSURE_NOTE } from "~/components/board/board-playback";
import { MDX } from "~/components/brand/mdx-components";
import { COURSE_LEVELS } from "~/lib/board/curriculum";
import {
  LANE_OPTIONS_PICTURE,
  laneOptionsPictureSize,
  type LaneOptionsRoad,
} from "~/lib/board/lane-options-picture";
import { queueCars } from "~/lib/board/lane-queue";
import { levelHref } from "~/lib/board-guides";

type Road = LaneOptionsRoad;

const ROADS: Record<Road, { name: string; code: string; level: string }> = {
  S: { name: "four-lane road", code: "2124", level: "four-lane-1-3" },
  // Its options are taught in two levels; the guide links the first.
  W: { name: "three-lane road", code: "215", level: "three-lane-1-2" },
};

export function BoardLaneOptions({ arm }: { arm: Road }) {
  const road = ROADS[arm];
  const lanes = Array.from({ length: ARMS[arm].lanes }, (_, i) => i + 1);
  const index = COURSE_LEVELS.findIndex((l) => l.id === road.level);
  const cars = queueCars(arm);
  return (
    <>
      <figure className="my-6">
        <div className="overflow-hidden border-2 border-ink">
          {/* A file of its own, not drawn inline: the board under the crop
              is about 48 KB of markup (`lane-options-picture.ts`). */}
          <img
            src={LANE_OPTIONS_PICTURE[arm]}
            alt={`The ${road.name} lined up at the roundabout: one car for each lane option, ${cars.length} in all, each with the line it takes. Option code ${road.code}.`}
            {...laneOptionsPictureSize(arm)}
            loading="lazy"
            decoding="async"
            className="block h-auto w-full"
          />
        </div>
        <figcaption className="mt-2 text-[14px] text-ink-3">
          One car for each option on the {road.name}, {cars.length} in all. Each
          line is the way that car goes.
        </figcaption>
      </figure>
      {/* Two columns that wrap, so unlike the house table it needs no minimum
          width and reads on a phone without scrolling sideways. */}
      <div className="my-6">
        <table className="w-full border-collapse border-2 border-ink font-sans text-[14.5px] leading-snug">
          <thead>
            <tr>
              <MDX.th>Lane</MDX.th>
              <MDX.th>Its options, and how each goes</MDX.th>
            </tr>
          </thead>
          <tbody>
            {lanes.map((lane) => {
              const options = laneOptions(arm, lane);
              return (
                <tr key={lane}>
                  <MDX.td>
                    {lane}
                    <span className="block text-[13px] text-ink-3">
                      {options.length}{" "}
                      {options.length === 1 ? "option" : "options"}
                    </span>
                  </MDX.td>
                  <MDX.td>
                    {options.map((option) => (
                      <span key={option.id} className="block py-0.5">
                        <strong>
                          {option.label} ({option.degrees})
                        </strong>
                        {option.confirmed ? "" : "*"}: {option.how}
                      </span>
                    ))}
                  </MDX.td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {lanes.some((lane) =>
        laneOptions(arm, lane).some((option) => !option.confirmed),
      ) ? (
        <MDX.p className="text-[15px] text-ink-3">* {UNSURE_NOTE}</MDX.p>
      ) : null}
      {index >= 0 ? (
        <MDX.p>
          Drive it:{" "}
          <MDX.a href={levelHref(road.level)}>
            level {index + 1}, {COURSE_LEVELS[index]!.title}
          </MDX.a>
          . Every car is set out at once, and you take one at a time to its
          place.
        </MDX.p>
      ) : null}
    </>
  );
}
