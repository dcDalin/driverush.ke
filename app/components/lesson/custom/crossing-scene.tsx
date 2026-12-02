/**
 * A pedestrian crossing on a two-way road, on the scenes' stage
 * (`iso-stage.tsx`) (lesson 1.5), a custom
 * block: someone steps towards the crossing as you come up to it. The
 * handbook (p. 10): a pedestrian crossing is a safe and marked area where
 * the driver needs to slow down and stop, to enable pedestrians to cross.
 *
 * A question with `<Option outcome>`s, played out right or wrong: `stop`
 * (stops before the crossing, they cross, you go), `through` (keeps going,
 * they jump back) or `on` (stops late, on the stripes, and they walk round
 * the bonnet). `predict` makes it a guess.
 */
import "./scenes.css";

import type * as React from "react";

import {
  CROSSING,
  crossingMoment,
  crossingRun,
} from "~/lib/lesson/crossing-physics";
import { frameOf, FRAMES } from "~/lib/lesson/iso";

import type { IsoName } from "./iso-sprites.gen";
import {
  Block,
  IsoStage,
  picturesOf,
  StageClip,
  Stand,
  Thing,
  useCamera,
  Vehicle,
} from "./iso-stage";
import { SceneChoice, type ScenePlay } from "./scene-choice";
import {
  GRASS,
  KERB,
  PAVEMENT,
  SceneFlag,
  TAR,
  WHITE,
  YELLOW,
  Zebra,
} from "./street-art";
import { headingsOf, useTracks } from "./use-tracks";

type Outcome = "stop" | "through" | "on";

export function CrossingScene({
  predict,
  why,
  children,
}: {
  id: string;
  predict?: boolean;
  why?: string;
  children?: React.ReactNode;
}) {
  return (
    <SceneChoice<Outcome>
      predict={predict}
      why={why}
      scene={(play) => <Scene play={play} />}
      momentOf={crossingMoment}
    >
      {children}
    </SceneChoice>
  );
}

/** The camera's turn, as the junction's: the road runs away to the right. */
const YAW = -22.5;

/** Every way the physics turns one of them, in every answer. */
function runHeadings(id: "you" | "walker"): number[] {
  return (["stop", "through", "on", null] as const).flatMap((outcome) =>
    headingsOf(crossingRun(outcome).tracks[id]),
  );
}

/** Everything the scene draws, to fetch before it shows. */
export const PICTURES = picturesOf(YAW, {
  you: runHeadings("you"),
  "child-walk": runHeadings("walker"),
  "child-stand": runHeadings("walker"),
  "woman-stand": [90],
  "man-walk": [180],
  "tree-large": undefined,
  "tree-small": undefined,
  "tree-round": undefined,
  bush: undefined,
  lamp: [90, 270],
});

const W = 400;
const H = 170;
/**
 * The child, drawn a third bigger (about an adult's height): at life size
 * she was a few pixels on a phone, and the whole scene is about her. The
 * marker over her head says she is the one to watch.
 */
const CHILD_SIZE = 1.3;
const ROAD = { top: 40, bottom: 130, middle: 85 } as const;
/** The crossing and your stop line: the physics' own numbers. */
const ZEBRA = CROSSING.zebra;
const LINE = CROSSING.line;

function Scene({ play }: { play: ScenePlay<Outcome> }) {
  // Played by the physics (`crossing-physics.ts`): the car brakes as a car
  // can, the child is someone it can hit, and the flag says what happened.
  const run = crossingRun(play.outcome);
  const move = useTracks(run.tracks, {
    duration: run.seconds,
    run: `${play.outcome}-${play.run}`,
    finished: play.finished || !play.outcome,
  });
  const flag = run.flag
    ? { text: run.flag.text, at: Math.round(run.flag.at * 1000) }
    : undefined;
  // Who is in front: the child is behind your car while still on the far
  // pavement, in front of it once on the road (a car that drives through
  // has gone by before they step out).
  const walker = (
    <g ref={move.bind("walker")} style={move.rest("walker")}>
      <Walker
        name={play.outcome ? "child-walk" : "child-stand"}
        size={CHILD_SIZE}
        {...move.facing("walker")}
      />
      {/* a marker over the child's head: the one to watch */}
      <Stand>
        <path
          d="M-6.5 -34 L6.5 -34 L0 -26 Z"
          fill="#ffb224"
          stroke="#7a4a00"
          strokeWidth="1.2"
          strokeLinejoin="round"
        />
      </Stand>
    </g>
  );
  const behind = !play.outcome || play.outcome === "through";
  return (
    <div className="scene-frame iso-backdrop relative overflow-hidden rounded-soft border border-line">
      <IsoStage
        width={W}
        height={H}
        yaw={YAW}
        top={56}
        // On a phone, in closer: the road's ends are cut further, keeping
        // the car's start and the crossing.
        trim={0.9}
        label="A two-way road with a pedestrian crossing. Your car is coming up to it, and a child stands at the kerb about to cross."
      >
        <CrossingRoad />
        {/* the far side */}
        <Thing name="tree-large" x={28} y={10} />
        <Thing name="tree-small" x={120} y={12} />
        <Thing name="lamp" x={196} y={32} heading={90} />
        <Thing name="woman-stand" x={300} y={31} heading={90} />
        <Thing name="tree-round" x={356} y={12} />
        <StageClip width={W} height={H} tall={36}>
          {behind ? walker : null}
          <g ref={move.bind("you")} style={move.rest("you")}>
            <Vehicle name="you" {...move.facing("you")} />
          </g>
          {behind ? null : walker}
        </StageClip>
        {/* the near side */}
        <Thing name="lamp" x={170} y={138} heading={270} />
        <Thing name="man-walk" x={330} y={137} heading={180} />
        <Thing name="bush" x={70} y={156} />
        <Thing name="tree-round" x={120} y={160} />
        <Thing name="tree-small" x={384} y={158} />
      </IsoStage>
      {flag ? (
        <SceneFlag key={play.run} delay={play.finished ? 0 : flag.at}>
          {flag.text}
        </SceneFlag>
      ) : null}
    </div>
  );
}

/**
 * Someone walking: one picture for each way they turn on their track, all
 * but one hidden (`useTracks` steps them as they turn, as it does a car's).
 */
function Walker({
  name,
  heading,
  turns,
  size,
}: {
  name: IsoName;
  heading: number;
  turns: readonly number[];
  size?: number;
}) {
  const cam = useCamera();
  const first = frameOf(heading, cam.yaw);
  const frames = [first];
  for (const turn of turns) {
    const f = frameOf(turn, cam.yaw);
    if (!frames.includes(f)) frames.push(f);
  }
  if (frames.length === 1) {
    return <Thing name={name} heading={heading} size={size} />;
  }
  return (
    <>
      {frames.map((frame) => (
        <g
          key={frame}
          data-frame={frame}
          style={{ opacity: frame === first ? 1 : 0 }}
        >
          <Thing
            name={name}
            heading={(frame * 360) / FRAMES - cam.yaw}
            size={size}
          />
        </g>
      ))}
    </>
  );
}

/**
 * The road, its raised pavements and the crossing, on the flat (also the
 * queue picture's, `hotspot-art.tsx`): draw it inside an `<IsoStage>`.
 */
export function CrossingRoad() {
  return (
    <>
      <rect width={W} height={H} fill={GRASS} />
      <rect y={ROAD.top} width={W} height={ROAD.bottom - ROAD.top} fill={TAR} />
      <Block
        x={0}
        y={ROAD.top - 14}
        w={W}
        h={14}
        z={2.2}
        fill={PAVEMENT}
        side={KERB}
      />
      <Block
        x={0}
        y={ROAD.bottom}
        w={W}
        h={14}
        z={2.2}
        fill={PAVEMENT}
        side={KERB}
      />
      <g stroke={YELLOW} strokeWidth="2.5" strokeDasharray="14 10">
        <line x1="0" y1={ROAD.middle} x2={LINE - 6} y2={ROAD.middle} />
        <line
          x1={ZEBRA.x + ZEBRA.width + 14}
          y1={ROAD.middle}
          x2={W}
          y2={ROAD.middle}
        />
      </g>
      <Zebra
        x={ZEBRA.x}
        y={ROAD.top}
        width={ZEBRA.width}
        height={ROAD.bottom - ROAD.top}
      />
      <g stroke={WHITE} strokeWidth="3">
        <line x1={LINE} y1={ROAD.top + 3} x2={LINE} y2={ROAD.middle - 3} />
        <line
          x1={ZEBRA.x + ZEBRA.width + 8}
          y1={ROAD.middle + 3}
          x2={ZEBRA.x + ZEBRA.width + 8}
          y2={ROAD.bottom - 3}
        />
      </g>
    </>
  );
}
