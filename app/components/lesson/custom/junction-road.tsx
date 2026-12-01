/**
 * The junction scene's picture (lesson 1.1): a side road joining a two-way
 * main road, on the scenes' stage (`iso-stage.tsx`), with your car at the
 * line and the main road's traffic, and the play of one outcome. It knows
 * nothing of the lesson around it, so the lesson's block
 * (`junction-scene.tsx`) and the home page's opening question
 * (`home-landing.tsx`) both draw it.
 *
 * Laid out on a flat 360 by 250, as the drawing from above was: the main
 * road runs left to right (y 70 to 150), the side road comes up to it from
 * you (x 130 to 210).
 */
import "./junction-scene.css";

import type * as React from "react";

import { CONVOY, ENTRY_X, PERIOD, STRIP } from "~/lib/lesson/junction-gap";
import { junctionRun } from "~/lib/lesson/junction-physics";
import { cn } from "~/lib/utils";

import {
  Block,
  Boda,
  IsoStage,
  picturesOf,
  Sign,
  StageClip,
  Thing,
  Vehicle,
} from "./iso-stage";
import { GRASS, KERB, PAVEMENT, TAR, WHITE } from "./street-art";
import { useTracks } from "./use-tracks";

export type JunctionOutcome = "roll" | "stop" | "slow";

export type JunctionSign = "stop" | "give-way";

/** The camera's turn: the side road comes at you from the front left. */
const YAW = -22.5;

/** Everything the scene draws, to fetch before it shows. */
export const PICTURES = picturesOf(YAW, {
  you: [-90, -112.5, -135, -157.5, 180, -202.5],
  "car-blue": [0],
  "car-silver": [180],
  matatu: [180, 157.5, 202.5],
  "tree-large": undefined,
  "tree-small": undefined,
  "tree-oak": undefined,
  "tree-round": undefined,
  bush: undefined,
  "house-a": undefined,
  "house-b": undefined,
  shop: undefined,
  lamp: [90, 180],
});

export function JunctionRoad({
  sign,
  outcome,
  runKey,
  boda,
  convoy,
}: {
  sign: JunctionSign;
  outcome: JunctionOutcome | "join" | "wait" | null;
  runKey: string;
  boda: boolean;
  convoy?: { paused: boolean; run: number };
}) {
  // The traffic is played by the physics (`junction-physics.ts`): the
  // matatu and the boda brake for you as people do, and what happens is
  // what the run says. The gap task's traffic is its own timed strip.
  const play = junctionRun(outcome ?? "still", {
    boda,
    traffic: !convoy,
  });
  const flag = convoy
    ? outcome === "roll"
      ? { text: "Near miss" as const, at: 0 }
      : null
    : play.flag;
  const physics = play.tracks;
  const tracks = useTracks(
    {
      you: physics.you,
      matatu: physics.matatu ?? physics.you,
      boda: physics.boda ?? physics.you,
    },
    { duration: play.seconds, run: `${outcome}-${runKey}-${boda}` },
  );

  return (
    <div className="scene-frame iso-backdrop relative overflow-hidden rounded-soft border border-line">
      <IsoStage
        width={360}
        height={250}
        yaw={YAW}
        top={48}
        label={`A side road with a ${sign === "stop" ? "STOP" : "GIVE WAY"} sign joins a two-way main road. Traffic in the near lane comes from the right.`}
      >
        <Ground sign={sign} />

        {/* far side of the main road: buildings and trees */}
        <Thing name="tree-large" x={22} y={30} />
        <Thing name="house-a" x={74} y={28} heading={90} size={0.8} />
        <Thing name="tree-small" x={128} y={40} />
        <Thing name="shop" x={196} y={30} heading={90} size={0.72} />
        <Thing name="lamp" x={262} y={63} heading={90} />
        <Thing name="house-b" x={318} y={28} heading={90} size={0.8} />

        <StageClip width={360} height={250} tall={30}>
          {/* far lane: traffic going right, for life */}
          <g
            className="jc-move jc-matatu"
            key={`far-${runKey}`}
            style={{ animationDuration: "9s", animationDirection: "reverse" }}
          >
            <MainRoadVehicle kind="car" x={40} y={80} flip />
          </g>

          {convoy ? (
            <g
              key={`convoy-${convoy.run}`}
              className={cn("jc-convoy", convoy.paused && "jc-paused")}
              style={
                {
                  "--jc-period": `${PERIOD}s`,
                  "--jc-strip": STRIP,
                } as React.CSSProperties
              }
            >
              {[0, STRIP].map((offset) =>
                CONVOY.map((v) => (
                  <MainRoadVehicle
                    key={`${offset}-${v.at}`}
                    kind={v.kind}
                    x={ENTRY_X + v.at + offset}
                    y={118}
                  />
                )),
              )}
            </g>
          ) : (
            <>
              <g ref={tracks.bind("matatu")} style={tracks.rest("matatu")}>
                <Vehicle name="matatu" {...tracks.facing("matatu")} />
              </g>
              {boda ? (
                <g ref={tracks.bind("boda")} style={tracks.rest("boda")}>
                  <Boda heading={180} />
                </g>
              ) : null}
            </>
          )}
        </StageClip>

        {/* near side: the sign, the verge */}
        <Thing name="tree-oak" x={40} y={206} />
        <Thing name="bush" x={92} y={236} />
        <Thing name="tree-round" x={300} y={214} />
        <Thing name="lamp" x={226} y={176} heading={180} />

        <StageClip width={360} height={250} tall={30}>
          {/* your car */}
          <g ref={tracks.bind("you")} style={tracks.rest("you")}>
            <Vehicle name="you" {...tracks.facing("you")} />
          </g>
        </StageClip>
        {/* the sign: in front of your car once it has passed it */}
        <Sign kind={sign} x={114} y={170} />
      </IsoStage>
      {flag ? (
        <span
          key={`flash-${runKey}`}
          className="jc-flash absolute top-3 left-3 rounded-soft bg-danger px-2.5 py-1 text-[14px] font-bold text-danger-foreground"
          style={
            {
              "--jc-flash-delay": `${Math.round(flag.at * 1000)}ms`,
            } as React.CSSProperties
          }
        >
          {flag.text}
        </span>
      ) : null}
    </div>
  );
}

/** The flat: grass, the two roads, raised pavements, the lines. */
function Ground({ sign }: { sign: JunctionSign }) {
  return (
    <g>
      <rect width="360" height="250" fill={GRASS} />
      {/* main road */}
      <rect y="70" width="360" height="80" fill={TAR} />
      {/* side road */}
      <rect x="130" y="150" width="80" height="100" fill={TAR} />
      {/* pavements, a kerb high */}
      <Block x={0} y={56} w={360} h={14} z={2.2} fill={PAVEMENT} side={KERB} />
      <Block x={0} y={150} w={118} h={12} z={2.2} fill={PAVEMENT} side={KERB} />
      <Block
        x={118}
        y={150}
        w={12}
        h={100}
        z={2.2}
        fill={PAVEMENT}
        side={KERB}
      />
      <Block
        x={210}
        y={150}
        w={12}
        h={100}
        z={2.2}
        fill={PAVEMENT}
        side={KERB}
      />
      <Block
        x={222}
        y={150}
        w={138}
        h={12}
        z={2.2}
        fill={PAVEMENT}
        side={KERB}
      />
      {/* the main road's centre line */}
      <line
        x1="0"
        y1="110"
        x2="360"
        y2="110"
        stroke={WHITE}
        strokeWidth="2"
        strokeDasharray="14 10"
      />
      {/* the side road's centre line */}
      <line
        x1="170"
        y1="168"
        x2="170"
        y2="250"
        stroke={WHITE}
        strokeWidth="2"
        strokeDasharray="12 10"
      />
      {/* the line you stop or give way at */}
      {sign === "stop" ? (
        <line
          x1="130"
          y1="154"
          x2="170"
          y2="154"
          stroke={WHITE}
          strokeWidth="4"
        />
      ) : (
        <g stroke={WHITE} strokeWidth="2.4" strokeDasharray="6 4">
          <line x1="130" y1="153" x2="170" y2="153" />
          <line x1="130" y1="158" x2="170" y2="158" />
        </g>
      )}
      {sign === "give-way" ? (
        // The triangle painted on the road before the line.
        <polygon
          points="150,176 140,196 160,196"
          fill="none"
          stroke={WHITE}
          strokeWidth="2.2"
          strokeLinejoin="round"
        />
      ) : (
        <text
          x="150"
          y="184"
          textAnchor="middle"
          fontSize="11"
          fontWeight="800"
          fill={WHITE}
          fontFamily="system-ui, sans-serif"
          letterSpacing="1"
        >
          STOP
        </text>
      )}
    </g>
  );
}

/**
 * One of the main road's vehicles, placed by its top-left corner as the
 * convoy's numbers are (`junction-gap.ts`): heading left, or right if
 * flipped.
 */
function MainRoadVehicle({
  kind,
  x,
  y,
  flip,
}: {
  kind: "car" | "matatu" | "boda";
  x: number;
  y: number;
  flip?: boolean;
}) {
  const w = kind === "matatu" ? 54 : kind === "boda" ? 20 : 34;
  const h = kind === "boda" ? 7 : 22;
  const heading = flip ? 0 : 180;
  return (
    <g transform={`translate(${x + w / 2} ${y + h / 2})`}>
      {kind === "boda" ? (
        <Boda heading={heading} />
      ) : (
        <Vehicle
          name={kind === "matatu" ? "matatu" : flip ? "car-blue" : "car-silver"}
          heading={heading}
        />
      )}
    </g>
  );
}
