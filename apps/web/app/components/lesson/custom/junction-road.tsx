/**
 * The junction scene's picture (lesson 1.1): a side road joining a two-way
 * main road, drawn in 3D (`world3d/junction-world.tsx`), with your car at
 * the line and the main road's traffic, and the play of one outcome. It
 * knows nothing of the lesson around it, so the lesson's block
 * (`junction-scene.tsx`) and the home page's opening question
 * (`home-landing.tsx`) both draw it.
 *
 * The 3D is fetched only in the browser, after the page is up (the home
 * page's first screen draws this): until then, and on the server, the
 * frame shows the scenes' loader. The lesson's block hands its 3D in
 * (`stage`), already loaded with the block. The traffic is played live by
 * the physics in the 3D (`junction-physics.ts`): nothing of it is fetched
 * before the picture.
 */
import "../lesson-type.css";
import "./scenes.css";

import { LoadingPanel } from "@workspace/ui/components/brand/traffic-loader";
import * as React from "react";

import { importWithRetry } from "~/lib/import-with-retry";

import type { JunctionStageProps } from "../world3d/junction-world";
import { SceneFlag } from "../world3d/scene-flag";

export type JunctionOutcome = "roll" | "stop" | "slow";

export type JunctionSign = "stop" | "give-way";

/** The 3D, fetched in the browser once the page is up. */
const LazyStage = React.lazy(() =>
  importWithRetry(() => import("../world3d/junction-world")).then((m) => ({
    default: m.JunctionStage,
  })),
);

/** The frame and loader the 3D stands in (`SceneStage`'s own look). */
function Waiting() {
  return (
    <div className="scene-frame relative overflow-hidden rounded-soft border border-line">
      <div className="lt-scene grid w-full place-items-center bg-surface/70">
        <LoadingPanel label="Setting up the scene" size="md" />
      </div>
    </div>
  );
}

export function JunctionRoad({
  sign,
  outcome,
  runKey,
  boda,
  convoy,
  onSettled,
  onJoined,
  stage: Stage,
}: {
  sign: JunctionSign;
  outcome: JunctionOutcome | "join" | "wait" | "lurch" | null;
  runKey: string;
  boda: boolean;
  /** The gap task: its looped traffic, and when Go was pressed. */
  convoy?: {
    run: number;
    /** Seconds on the scene's clock when Go was pressed: your car's play starts then. */
    pressedAt?: number;
    /** Seconds after a too-soon Go that the nearest vehicle goes by. */
    missAt?: number;
    /** Hands back the scene's clock: the gap task's press is judged on it. */
    onClock?: (now: () => number) => void;
  };
  /** The picture is up: a timing task may start. */
  onSettled?: (settled: boolean) => void;
  /** Your car joining from the line is in its lane (the gap task's verdict). */
  onJoined?: () => void;
  /** The 3D, when the caller has it loaded (else fetched in the browser). */
  stage?: React.ComponentType<JunctionStageProps>;
}) {
  // The traffic is played live by the physics (`junction-physics.ts`):
  // the matatu and the boda brake for you as people do, and what happens is
  // what the run says. The gap task's traffic is its own looped strip.
  const [client, setClient] = React.useState(false);
  React.useEffect(() => setClient(true), []);
  const settled = React.useCallback(() => onSettled?.(true), [onSettled]);

  const props: JunctionStageProps = {
    sign,
    label: `A side road with a ${sign === "stop" ? "STOP" : "GIVE WAY"} sign joins a two-way main road. Traffic in the near lane comes from the right.`,
    play: outcome ?? "still",
    playKey: `${outcome}-${runKey}-${boda}`,
    traffic: !convoy,
    boda,
    gap: convoy
      ? {
          run: convoy.run,
          pressedAt: convoy.pressedAt,
          joining: outcome === "join",
        }
      : undefined,
    // The gap task's flag lands as the nearest vehicle goes by, after the
    // press: drawn over the picture from then (`overlay`).
    flag: convoy ? null : undefined,
    flagSlot: (flag) => <SceneFlag delay={flag.delay}>{flag.text}</SceneFlag>,
    overlay: convoy
      ? (_clock, ready) =>
          ready && (outcome === "lurch" || outcome === "roll") ? (
            <SceneFlag
              key={`flash-${runKey}`}
              delay={Math.round((convoy.missAt ?? 0.8) * 1000)}
            >
              Near miss
            </SceneFlag>
          ) : null
      : undefined,
    onClock: convoy?.onClock,
    onReady: settled,
    onJoined,
  };

  if (Stage) return <Stage {...props} />;
  if (!client) return <Waiting />;
  return (
    <React.Suspense fallback={<Waiting />}>
      <LazyStage {...props} />
    </React.Suspense>
  );
}
