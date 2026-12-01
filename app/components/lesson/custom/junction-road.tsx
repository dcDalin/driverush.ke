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
import { cn } from "~/lib/utils";

import {
  Block,
  Boda,
  IsoStage,
  picturesOf,
  Sign,
  Thing,
  Vehicle,
} from "./iso-stage";
import { GRASS, KERB, PAVEMENT, TAR, WHITE } from "./street-art";
import { type Track, useTracks } from "./use-tracks";

export type JunctionOutcome = "roll" | "stop" | "slow";

export type JunctionSign = "stop" | "give-way";

/** The camera's turn: the side road comes at you from the front left. */
const YAW = -22.5;

/** Everything the scene draws, to fetch before it shows. */
export const PICTURES = picturesOf(YAW, {
  you: [-90, -112.5, -135, -157.5, 180],
  "car-blue": [0],
  "car-silver": [180],
  matatu: [180],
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

/** Your car, nose up the side road, and where it goes for each outcome. */
const HOME = { x: 151, y: 215 };
const LINE = { x: 151, y: 175 };
const N = -90;
const W = -180;
const at = (t: number, x: number, y: number, r: number, ease?: string) => ({
  t,
  x,
  y,
  r,
  ease,
});
const YOU: Record<
  "roll" | "stop" | "slow" | "join" | "wait" | "still",
  { seconds: number; track: Track }
> = {
  roll: {
    seconds: 1.1,
    track: [
      at(0, HOME.x, HOME.y, N),
      at(0.77, 151, 155, N),
      at(1.1, 151, 151, N),
    ],
  },
  stop: {
    seconds: 3,
    track: [
      at(0, HOME.x, HOME.y, N, "ease-out"),
      at(0.66, LINE.x, LINE.y, N),
      at(1.86, LINE.x, LINE.y, N, "ease-in"),
      at(2.4, 137, 145, -140, "ease-out"),
      at(3, 81, 131, W),
    ],
  },
  slow: {
    seconds: 2.2,
    track: [
      at(0, HOME.x, HOME.y, N, "ease-out"),
      at(0.88, LINE.x, LINE.y, N, "ease-in"),
      at(1.43, 137, 145, -140, "ease-out"),
      at(2.2, 81, 131, W),
    ],
  },
  join: {
    seconds: 3,
    track: [
      at(0, LINE.x, LINE.y, N, "ease-in"),
      at(0.75, 137, 145, -140),
      at(1.35, 81, 131, W, "ease-in"),
      at(3, -129, 131, W),
    ],
  },
  wait: {
    seconds: 1,
    track: [at(0, LINE.x, LINE.y, N), at(1, LINE.x, LINE.y, N)],
  },
  still: {
    seconds: 1,
    track: [at(0, HOME.x, HOME.y, N), at(1, HOME.x, HOME.y, N)],
  },
};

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
  const nearMiss = outcome === "roll" && (boda || convoy);
  const play = YOU[outcome ?? "still"];
  const tracks = useTracks(
    { you: play.track },
    { duration: play.seconds, run: `${outcome}-${runKey}` },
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
            <g
              key={`matatu-${runKey}`}
              className={outcome ? "jc-move jc-matatu" : undefined}
            >
              <MainRoadVehicle kind="matatu" x={300} y={118} />
            </g>
            {boda ? (
              <g
                key={`boda-${runKey}`}
                className={
                  outcome
                    ? `jc-move ${outcome === "roll" ? "jc-boda-swerve" : "jc-boda"}`
                    : undefined
                }
              >
                <MainRoadVehicle kind="boda" x={322} y={124} />
              </g>
            ) : null}
          </>
        )}

        {/* near side: the sign, the verge */}
        <Sign kind={sign} x={114} y={170} />
        <Thing name="tree-oak" x={40} y={206} />
        <Thing name="bush" x={92} y={236} />
        <Thing name="tree-round" x={300} y={214} />
        <Thing name="lamp" x={226} y={176} heading={180} />

        {/* your car */}
        <g ref={tracks.bind("you")} style={tracks.rest("you")}>
          <Vehicle name="you" {...tracks.facing("you")} />
        </g>
      </IsoStage>
      {nearMiss ? (
        <span
          key={`flash-${runKey}`}
          className="jc-flash absolute top-3 left-3 rounded-soft bg-danger px-2.5 py-1 text-[14px] font-bold text-danger-foreground"
          style={
            {
              "--jc-flash-delay": convoy ? "0ms" : "650ms",
            } as React.CSSProperties
          }
        >
          Near miss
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
