/**
 * The home page's junction (lesson 1's first question): its still first,
 * the live 3D once the page is idle, on a phone that can draw it (owner,
 * 2026-12-10). The 3D is most of the work a phone does on the home page,
 * so the first paint never waits for it:
 *
 *  - the still is a plain picture (`BLOCK_STILLS`, the same block), sized
 *    like the scene's frame, so nothing moves when the 3D takes its place;
 *  - the scene's code (and its CSS) is fetched only once the still is near
 *    the screen and the page is idle, never on data saver, a 2G line, a
 *    phone with no WebGL or a low tier (`canDraw3d`, `sceneTier`), which
 *    keep the still;
 *  - the still stays over the 3D until the scene says its picture is up,
 *    then fades.
 */
import { cn } from "@workspace/ui/lib/utils";
import * as React from "react";

import type { JunctionRoad } from "~/components/lesson/custom/junction-road";
import type { JunctionStageProps } from "~/components/lesson/world3d/junction-world";
import { canDraw3d, sceneTier } from "~/components/lesson/world3d/scene-device";
import { importWithRetry } from "~/lib/import-with-retry";
import { HOME_DEMO } from "~/lib/lesson/home-demo";
import { BLOCK_STILLS } from "~/lib/lesson/world/block-stills.gen";
import { shouldSkipWarm, whenIdle } from "~/lib/three/warm";

/** The opening still of the block the home page shows. */
const HOME_JUNCTION_STILL =
  BLOCK_STILLS[
    `/theory/${HOME_DEMO.chapterId}/${HOME_DEMO.lessonId}#${HOME_DEMO.blockId}`
  ];

type Live = {
  Road: typeof JunctionRoad;
  Stage: React.ComponentType<JunctionStageProps>;
};

/** Whether this phone gets the live scene at all. */
function wantsLive(): boolean {
  return !shouldSkipWarm() && canDraw3d() && sceneTier() !== "low";
}

/** Both modules at once, so the still is never swapped for a loader. */
function loadLive(): Promise<Live> {
  return Promise.all([
    importWithRetry(() => import("~/components/lesson/custom/junction-road")),
    importWithRetry(() => import("~/components/lesson/world3d/junction-world")),
  ]).then(([road, world]) => ({
    Road: road.JunctionRoad,
    Stage: world.JunctionStage,
  }));
}

export function HomeJunction() {
  const frame = React.useRef<HTMLDivElement>(null);
  const [live, setLive] = React.useState<Live | null>(null);
  const [drawn, setDrawn] = React.useState(false);

  React.useEffect(() => {
    const node = frame.current;
    if (!node || typeof IntersectionObserver === "undefined") return;
    let stopIdle: (() => void) | null = null;
    let cancelled = false;
    const seen = new IntersectionObserver(
      (entries) => {
        if (!entries.some((entry) => entry.isIntersecting)) return;
        seen.disconnect();
        stopIdle = whenIdle(() => {
          if (cancelled || !wantsLive()) return;
          loadLive()
            .then((modules) => {
              if (!cancelled) setLive(modules);
            })
            // The still stays: nothing is lost.
            .catch(() => {});
        });
      },
      { rootMargin: "200px 0px" },
    );
    seen.observe(node);
    return () => {
      cancelled = true;
      seen.disconnect();
      stopIdle?.();
    };
  }, []);

  const onSettled = React.useCallback((up: boolean) => {
    if (up) setDrawn(true);
  }, []);

  const still = (
    <div
      aria-hidden={live ? true : undefined}
      className={cn(
        "overflow-hidden rounded-soft border border-line bg-surface/70",
        "aspect-[var(--lt-scene,4/3)] sm:aspect-[var(--lt-scene,16/9)]",
        live &&
          "pointer-events-none absolute inset-0 transition-opacity duration-300",
        drawn && "opacity-0",
      )}
    >
      {HOME_JUNCTION_STILL ? (
        <img
          src={HOME_JUNCTION_STILL}
          alt={
            live
              ? ""
              : "A side road with a STOP sign joins a two-way main road. A matatu is far off on the right."
          }
          width={720}
          height={407}
          loading="lazy"
          decoding="async"
          className="block size-full object-cover"
        />
      ) : null}
    </div>
  );

  return (
    <div ref={frame} className="relative">
      {live ? (
        <live.Road
          sign="stop"
          outcome={null}
          runKey="home-idle"
          boda
          stage={live.Stage}
          onSettled={onSettled}
        />
      ) : null}
      {still}
    </div>
  );
}
