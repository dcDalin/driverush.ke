/**
 * The junction scene's picture (lesson 1.1): a side road joining a two-way
 * main road, from above, with your car at the line and the main road's
 * traffic, and the play of one outcome. It knows nothing of the lesson
 * around it, so the lesson's block (`junction-scene.tsx`) and the home
 * page's opening question (`home-landing.tsx`) both draw it.
 */
import "./junction-scene.css";

import type * as React from "react";

import { CONVOY, ENTRY_X, PERIOD, STRIP } from "~/lib/lesson/junction-gap";
import { cn } from "~/lib/utils";

import {
  GRASS,
  GroundDefs,
  TAR,
  Vehicle as ArtVehicle,
  WHITE,
} from "./street-art";

export type JunctionOutcome = "roll" | "stop" | "slow";

export type JunctionSign = "stop" | "give-way";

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
  const carClass =
    outcome === "roll"
      ? "jc-move jc-car-roll"
      : outcome === "stop"
        ? "jc-move jc-car-stop-go"
        : outcome === "slow"
          ? "jc-move jc-car-slow-go"
          : outcome === "join"
            ? "jc-move jc-car-join"
            : outcome === "wait"
              ? "jc-car-at-line"
              : "";
  const nearMiss = outcome === "roll" && (boda || convoy);

  return (
    <div className="scene-frame relative overflow-hidden rounded-soft border border-line">
      <svg
        viewBox="0 0 360 250"
        className="block h-auto w-full"
        role="img"
        aria-label={`A side road with a ${sign === "stop" ? "STOP" : "GIVE WAY"} sign joins a two-way main road. Traffic in the near lane comes from the right.`}
      >
        <GroundDefs />
        <rect width="360" height="250" fill={GRASS} />
        {/* main road */}
        <rect y="70" width="360" height="80" fill={TAR} />
        <line
          x1="0"
          y1="110"
          x2="360"
          y2="110"
          stroke={WHITE}
          strokeWidth="2"
          strokeDasharray="14 10"
        />
        {/* side road */}
        <rect x="130" y="150" width="80" height="100" fill={TAR} />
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
        <line
          x1="130"
          y1="154"
          x2="170"
          y2="154"
          stroke={WHITE}
          strokeWidth={sign === "stop" ? 4 : 3}
          strokeDasharray={sign === "stop" ? undefined : "6 4"}
        />
        {/* the sign */}
        <g transform="translate(108 178)">
          <rect x="-1.5" y="0" width="3" height="34" fill="#cfd3d6" />
          {sign === "stop" ? (
            <g>
              <polygon
                points="-6,-15 6,-15 15,-6 15,6 6,15 -6,15 -15,6 -15,-6"
                fill="#c8102e"
                stroke="#fff"
                strokeWidth="1.5"
              />
              <text
                x="0"
                y="3"
                textAnchor="middle"
                fontSize="8"
                fontWeight="800"
                fill="#fff"
                fontFamily="system-ui, sans-serif"
              >
                STOP
              </text>
            </g>
          ) : (
            <polygon
              points="-15,-12 15,-12 0,14"
              fill="#fff"
              stroke="#c8102e"
              strokeWidth="4"
              strokeLinejoin="round"
            />
          )}
        </g>

        {/* far lane: traffic going right, for life */}
        <g
          className="jc-move jc-matatu"
          key={`far-${runKey}`}
          style={{ animationDuration: "9s", animationDirection: "reverse" }}
        >
          <Vehicle kind="car" x={40} y={80} flip />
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
                <Vehicle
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
              <Vehicle kind="matatu" x={300} y={118} />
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
                <Vehicle kind="boda" x={322} y={124} />
              </g>
            ) : null}
          </>
        )}

        {/* your car */}
        <g key={`car-${runKey}`} className={carClass}>
          <g transform="translate(151 215) rotate(-90)">
            <ArtVehicle kind="you" />
          </g>
        </g>
      </svg>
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

/**
 * One of the main road's vehicles, placed by its top-left corner as the
 * convoy's numbers are (`junction-gap.ts`): heading left, or right if
 * flipped.
 */
function Vehicle({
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
  return (
    <g
      transform={`translate(${x + w / 2} ${y + h / 2}) rotate(${flip ? 0 : 180})`}
    >
      <ArtVehicle kind={kind} look={flip ? "blue" : "silver"} />
    </g>
  );
}
