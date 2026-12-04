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
 * (`stage`), already loaded with the block.
 */
import "../lesson-type.css";
import "./scenes.css";

import * as React from "react";

import { LoadingPanel } from "~/components/brand/traffic-loader";
import type {
  JunctionPlay,
  JunctionRun,
  junctionRun,
} from "~/lib/lesson/junction-physics";

import type { JunctionStageProps } from "../world3d/junction-world";
import { SceneFlag } from "../world3d/scene-flag";

export type JunctionOutcome = "roll" | "stop" | "slow";

export type JunctionSign = "stop" | "give-way";

/**
 * The physics' runs (`junction-physics.ts` and its baked file) are fetched only
 * when a choice is played, never before the picture: the scene standing
 * still needs none of it, and the home page's first screen draws this
 * scene. It is asked for once the page is idle, so it is here by the time
 * a learner taps.
 */
type Physics = { junctionRun: typeof junctionRun };
let physics: Physics | null = null;
let fetching: Promise<Physics> | null = null;
function loadPhysics(): Promise<Physics> {
  // Its baked runs (`npm run scenes:bake`) come with it.
  fetching ??= Promise.all([
    import("~/lib/lesson/junction-physics"),
    import("~/lib/lesson/world/load-runs").then((r) => r.loadRuns("junction")),
  ]).then(([m]) => {
    physics = m;
    return m;
  });
  return fetching;
}

/** Where everything stands before anything moves (the physics' own starts). */
const still = (play: "still" | "wait"): JunctionRun => {
  const y = play === "wait" ? 175 : 215;
  const hold = (x: number, yy: number, r: number) => [
    { t: 0, x, y: yy, r },
    { t: 0.5, x, y: yy, r },
  ];
  return {
    seconds: 0.5,
    tracks: {
      you: hold(151, y, -90),
      matatu: hold(327, 129, 180),
      boda: hold(425, 113, 180),
    },
    flag: null,
    crashes: [],
    hardest: {},
  };
};

function useJunctionRun(
  outcome: JunctionPlay,
  options: { boda: boolean; traffic: boolean },
): JunctionRun & { ready: boolean } {
  const [, arrived] = React.useState(0);
  React.useEffect(() => {
    if (physics) return;
    let alive = true;
    const go = () =>
      void loadPhysics().then(() => {
        if (alive) arrived((n) => n + 1);
      });
    if (outcome !== "still") go();
    else if (typeof window.requestIdleCallback === "function") {
      const id = window.requestIdleCallback(go, { timeout: 3000 });
      return () => {
        alive = false;
        window.cancelIdleCallback(id);
      };
    } else {
      const id = window.setTimeout(go, 1500);
      return () => {
        alive = false;
        window.clearTimeout(id);
      };
    }
    return () => {
      alive = false;
    };
  }, [outcome]);
  if (outcome === "still" || outcome === "wait") {
    return { ...still(outcome), ready: true };
  }
  if (!physics) return { ...still("still"), ready: false };
  return { ...physics.junctionRun(outcome, options), ready: true };
}

/** The 3D, fetched in the browser once the page is up. */
const LazyStage = React.lazy(() =>
  import("../world3d/junction-world").then((m) => ({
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
  /** The 3D, when the caller has it loaded (else fetched in the browser). */
  stage?: React.ComponentType<JunctionStageProps>;
}) {
  // The traffic is played by the physics (`junction-physics.ts`): the
  // matatu and the boda brake for you as people do, and what happens is
  // what the run says. The gap task's traffic is its own looped strip.
  const play = useJunctionRun(outcome ?? "still", {
    boda,
    traffic: !convoy,
  });
  const [client, setClient] = React.useState(false);
  React.useEffect(() => setClient(true), []);
  const settled = React.useCallback(() => onSettled?.(true), [onSettled]);

  const props: JunctionStageProps = {
    sign,
    label: `A side road with a ${sign === "stop" ? "STOP" : "GIVE WAY"} sign joins a two-way main road. Traffic in the near lane comes from the right.`,
    run: play,
    playKey: `${outcome}-${runKey}-${boda}-${play.ready}`,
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
    flag: convoy ? null : play.flag,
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
  };

  if (Stage) return <Stage {...props} />;
  if (!client) return <Waiting />;
  return (
    <React.Suspense fallback={<Waiting />}>
      <LazyStage {...props} />
    </React.Suspense>
  );
}
