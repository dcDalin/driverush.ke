/**
 * A pedestrian crossing on a two-way road, from above (lesson 1.5), a custom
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

import { SceneChoice, type ScenePlay } from "./scene-choice";
import {
  GRASS,
  GroundDefs,
  KERB,
  PAVEMENT,
  SceneFlag,
  SceneFrame,
  TAR,
  Vehicle,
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
  return (
    <SceneFrame>
      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="block h-auto w-full"
        role="img"
        aria-label="A two-way road from above with a pedestrian crossing. Your car is coming up to it, and a child stands at the kerb about to cross."
      >
        <CrossingRoad />
        <g ref={move.bind("walker")} style={move.rest("walker")}>
          <Vehicle
            kind="walker"
            who="child"
            facing={play.outcome ? "down" : "waiting"}
          />
        </g>
        <g ref={move.bind("you")} style={move.rest("you")}>
          <Vehicle kind="you" />
        </g>
      </svg>
      {flag ? (
        <SceneFlag key={play.run} delay={play.finished ? 0 : flag.at}>
          {flag.text}
        </SceneFlag>
      ) : null}
    </SceneFrame>
  );
}

/** The road, its pavements and the crossing (also the queue picture's). */
export function CrossingRoad() {
  return (
    <>
      <GroundDefs />
      <rect width={W} height={H} fill={GRASS} />
      <rect y={ROAD.top - 14} width={W} height="14" fill={PAVEMENT} />
      <rect y={ROAD.bottom} width={W} height="14" fill={PAVEMENT} />
      <rect y={ROAD.top} width={W} height={ROAD.bottom - ROAD.top} fill={TAR} />
      <g stroke={KERB} strokeWidth="2">
        <line x1="0" y1={ROAD.top} x2={W} y2={ROAD.top} />
        <line x1="0" y1={ROAD.bottom} x2={W} y2={ROAD.bottom} />
      </g>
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
