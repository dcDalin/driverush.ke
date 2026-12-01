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
  Block,
  IsoStage,
  picturesOf,
  StageClip,
  Thing,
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
import { type Track, useTracks } from "./use-tracks";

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
    >
      {children}
    </SceneChoice>
  );
}

/** The camera's turn, as the junction's: the road runs away to the right. */
const YAW = -22.5;

/** Everything the scene draws, to fetch before it shows. */
export const PICTURES = picturesOf(YAW, {
  you: [0],
  "child-walk": [90],
  "child-stand": [90],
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
const ROAD = { top: 40, bottom: 130, middle: 85 } as const;
const MINE = 62;
const ZEBRA = { x: 232, width: 40 } as const;
/** Where you stop: the line before the stripes. */
const LINE = ZEBRA.x - 8;
const PATH = ZEBRA.x + ZEBRA.width / 2;
const SECONDS = 4.8;

const car = (x: number) => ({ x, y: MINE, r: 0 });
const foot = (x: number, y: number) => ({ x, y, r: 0 });
const KERBSIDE = foot(PATH, 31);
const ACROSS = foot(PATH, 139);

const PLAYS: Record<Outcome, { you: Track; walker: Track }> = {
  stop: {
    you: [
      { t: 0, ...car(50), ease: "ease-out" },
      { t: 1.2, ...car(LINE - 21) },
      { t: 3.4, ...car(LINE - 21), ease: "ease-in" },
      { t: SECONDS, ...car(460) },
    ],
    walker: [
      { t: 0, ...KERBSIDE },
      { t: 0.6, ...KERBSIDE },
      { t: 3.2, ...ACROSS },
      { t: SECONDS, ...ACROSS },
    ],
  },
  through: {
    you: [
      { t: 0, ...car(50) },
      { t: 1.5, ...car(460) },
      { t: SECONDS, ...car(460) },
    ],
    walker: [
      { t: 0, ...KERBSIDE },
      { t: 0.2, ...KERBSIDE },
      { t: 0.55, ...foot(PATH, 45), ease: "ease-out" },
      { t: 0.8, ...KERBSIDE },
      { t: SECONDS, ...KERBSIDE },
    ],
  },
  on: {
    you: [
      { t: 0, ...car(50), ease: "ease-out" },
      { t: 1.3, ...car(PATH - 2) },
      { t: SECONDS, ...car(PATH - 2) },
    ],
    walker: [
      { t: 0, ...KERBSIDE },
      { t: 1.5, ...KERBSIDE },
      { t: 2, ...foot(PATH + 26, 38) },
      { t: 3, ...foot(PATH + 26, 86) },
      { t: 3.5, ...foot(PATH, 106) },
      { t: 4.2, ...ACROSS },
      { t: SECONDS, ...ACROSS },
    ],
  },
};

const WAITING: { you: Track; walker: Track } = {
  you: [
    { t: 0, ...car(50) },
    { t: 1, ...car(50) },
  ],
  walker: [
    { t: 0, ...KERBSIDE },
    { t: 1, ...KERBSIDE },
  ],
};

const FLAGS: Partial<Record<Outcome, { text: string; at: number }>> = {
  through: { text: "Near miss", at: 550 },
  on: { text: "Stopped on the crossing", at: 1300 },
};

function Scene({ play }: { play: ScenePlay<Outcome> }) {
  const move = useTracks(play.outcome ? PLAYS[play.outcome] : WAITING, {
    duration: play.outcome ? SECONDS : 1,
    run: `${play.outcome}-${play.run}`,
    finished: play.finished || !play.outcome,
  });
  const flag = play.outcome ? FLAGS[play.outcome] : undefined;
  // Who is in front: the child is behind your car while still on the far
  // pavement, in front of it once on the road (a car that drives through
  // has gone by before they step out).
  const walker = (
    <g ref={move.bind("walker")} style={move.rest("walker")}>
      <Thing name={play.outcome ? "child-walk" : "child-stand"} heading={90} />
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
            <Vehicle name="you" heading={0} />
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
