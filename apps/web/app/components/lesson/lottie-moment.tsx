/**
 * A celebration, played once: the stars a lesson earns, the medal of a road
 * test passed, the confetti of a chapter finished. Each is a Lottie file
 * written by `scripts/build-celebrations.mjs` (to the rules of Diffusion
 * Studio's text-to-lottie skill) and drawn by lottie-web's light player
 * (SVG, shapes only).
 *
 * Neither the player nor a file is part of a lesson's download: both are
 * fetched when a celebration is about to be shown. Until they arrive, and
 * if they never do, `fallback` stands in. With reduced motion a
 * celebration shows the pose it ends on, and one that ends on nothing
 * (confetti) is not shown at all.
 */
import { cn } from "@workspace/ui/lib/utils";
import type { AnimationItem } from "lottie-web";
import * as React from "react";

const FILES = {
  "stars-0": () => import("./lottie/stars-0.json"),
  "stars-1": () => import("./lottie/stars-1.json"),
  "stars-2": () => import("./lottie/stars-2.json"),
  "stars-3": () => import("./lottie/stars-3.json"),
  medal: () => import("./lottie/medal.json"),
  chapter: () => import("./lottie/chapter.json"),
} as const;

export type Moment = keyof typeof FILES;
export const MOMENTS = Object.keys(FILES) as Moment[];

/** The ones that end on an empty picture: nothing to show standing still. */
const PASSING: ReadonlySet<Moment> = new Set(["chapter"]);

/** Fetches the player and a celebration ahead of the moment it is shown. */
export function warmMoment(name: Moment): void {
  void import("lottie-web/build/player/lottie_light").catch(() => {});
  void FILES[name]().catch(() => {});
}

export function LottieMoment({
  name,
  label,
  className,
  fallback,
  frame,
  replay = 0,
}: {
  name: Moment;
  /** What it shows, for a screen reader; left out, it is decoration. */
  label?: string;
  className?: string;
  /** Shown until the celebration is ready to play. */
  fallback?: React.ReactNode;
  /** Hold it at this frame (the authoring preview). */
  frame?: number;
  /** Change it to play again. */
  replay?: number;
}) {
  const box = React.useRef<HTMLDivElement>(null);
  const [ready, setReady] = React.useState(false);
  const [calm] = React.useState(
    () =>
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches,
  );
  const skipped = calm && PASSING.has(name);

  React.useEffect(() => {
    if (skipped) return;
    let live = true;
    let item: AnimationItem | undefined;
    void Promise.all([
      import("lottie-web/build/player/lottie_light"),
      FILES[name](),
    ])
      .then(([player, file]) => {
        if (!live || !box.current) return;
        item = player.default.loadAnimation({
          container: box.current,
          renderer: "svg",
          loop: false,
          autoplay: false,
          // The player changes what it is given: each play gets its own copy.
          animationData: structuredClone(file.default),
          rendererSettings: { preserveAspectRatio: "xMidYMid meet" },
        });
        const last = item.totalFrames - 1;
        if (frame !== undefined) {
          item.goToAndStop(Math.min(Math.max(frame, 0), last), true);
        } else if (calm) item.goToAndStop(last, true);
        else item.play();
        setReady(true);
      })
      // No player, no celebration: the fallback stays.
      .catch(() => {});
    return () => {
      live = false;
      item?.destroy();
      setReady(false);
    };
  }, [name, frame, replay, calm, skipped]);

  if (skipped) return null;
  return (
    <div
      className={cn("relative", className)}
      role={label ? "img" : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
    >
      {ready ? null : fallback}
      <div
        ref={box}
        className={cn("absolute inset-0", !ready && "invisible")}
      />
    </div>
  );
}
