/**
 * `/tools/celebrations`: every celebration of the theory course
 * (`scripts/build-celebrations.mjs`), to play again and to hold at a frame
 * (`?frame=60`): the first, the middle and the last frame of each are what
 * to check after changing one.
 */
import { Button } from "@workspace/ui/components/ui/button";
import * as React from "react";
import { useSearchParams } from "react-router";

import { LottieMoment, MOMENTS } from "~/components/lesson/lottie-moment";

import type { Route } from "./+types/celebrations";

export function meta(_: Route.MetaArgs) {
  return [
    { title: "Celebrations · DriveRush Tools" },
    { name: "robots", content: "noindex,nofollow" },
  ];
}

export default function Celebrations() {
  const [params] = useSearchParams();
  const frame = params.has("frame") ? Number(params.get("frame")) : undefined;
  const [replay, setReplay] = React.useState(0);
  return (
    <div className="flex flex-col gap-6">
      <div className="flex items-center justify-between gap-4">
        <h1 className="m-0 font-display text-[28px] font-semibold text-ink">
          Celebrations
        </h1>
        <Button type="button" onClick={() => setReplay((n) => n + 1)}>
          Play again
        </Button>
      </div>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {MOMENTS.map((name) => (
          <figure
            key={name}
            className="m-0 rounded-soft border border-line bg-surface p-3"
          >
            <LottieMoment
              name={name}
              frame={Number.isFinite(frame) ? frame : undefined}
              replay={replay}
              className={
                name.startsWith("stars")
                  ? "aspect-[360/220] w-full"
                  : "aspect-square w-full"
              }
            />
            <figcaption className="mt-2 text-[13px] font-semibold text-ink-2">
              {name}
            </figcaption>
          </figure>
        ))}
      </div>
    </div>
  );
}
