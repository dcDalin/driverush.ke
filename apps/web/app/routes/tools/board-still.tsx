/**
 * `/tools/board-still?feature=<id>`: the real 3D Model Town Board alone,
 * the camera on one of its painted things (`features.ts`) and the part lit
 * up as a lesson shows it, for `scripts/build-board-stills.ts` to
 * photograph. The pictures are what a board word's popup shows
 * (`<Term>`/`<Peek board>`, owner 2026-12-04: the 3D table everywhere,
 * popups included, never a flat board).
 *
 * `window.boardReady` turns true once the table is drawn and the camera
 * has settled on the part.
 *
 * Internal: noindex, outside the tools layout so nothing else is in the shot.
 */
import { BOARD_CARS } from "@workspace/board-core/cars";
import { BOARD_FEATURES } from "@workspace/board-core/features";
import * as React from "react";
import { useSearchParams } from "react-router";

import { BoardViewer } from "~/components/board/board-viewer";
import { boxOf, padBox } from "~/components/lesson/board/board-frame";
import { cam, flyTo, useStage } from "~/lib/board/stage";

import type { Route } from "./+types/board-still";

export function meta(_: Route.MetaArgs) {
  return [
    { title: "Board stills · DriveRush Tools" },
    { name: "robots", content: "noindex,nofollow" },
  ];
}

/** Keep in step with SIZE in `scripts/build-board-stills.ts`. */
const WIDTH = 640;
const HEIGHT = 480;
/** The largest part lit up, metres across (as `board-look.tsx`). */
const LIGHT_UP_TO = 32;
/** How long the camera takes to settle on the part. */
const SETTLE_MS = 2600;

export default function BoardStill() {
  const [params] = useSearchParams();
  const ids = (params.get("feature") ?? "").split(/[\s,]+/).filter(Boolean);
  const features = BOARD_FEATURES.filter((f) => ids.includes(f.id));
  const lit = features.length > 0 ? boxOf(features.map((f) => f.box)) : null;
  const [painted, setPainted] = React.useState(false);

  React.useEffect(() => {
    if (!painted || !lit) return;
    const across = Math.max(lit.x1 - lit.x0, lit.z1 - lit.z0);
    cam.lift = 0;
    cam.side = 0;
    useStage.getState().show([], across <= LIGHT_UP_TO ? lit : null);
    flyTo(padBox(lit, 4));
    const done = window.setTimeout(() => {
      (window as Window & { boardReady?: boolean }).boardReady = true;
    }, SETTLE_MS);
    return () => window.clearTimeout(done);
    // The part is read once, from the address.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [painted]);

  if (!lit) {
    return (
      <p className="p-6">
        Name a board feature: ?feature=
        {BOARD_FEATURES.map((f) => f.id).join(" | ")}
      </p>
    );
  }
  return (
    <>
      <style>{`html, body { margin: 0; background: #000 !important; }`}</style>
      <div style={{ width: WIDTH, height: HEIGHT, position: "relative" }}>
        <BoardViewer
          challenge={null}
          driving={false}
          attempt={0}
          quality="high"
          seat="south"
          car={BOARD_CARS[0].id}
          learning
          onPainted={() => setPainted(true)}
          className="absolute inset-0"
        />
      </div>
    </>
  );
}
