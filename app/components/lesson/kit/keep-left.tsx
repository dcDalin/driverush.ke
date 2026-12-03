/**
 * `<KeepLeft>`: a short looping film of a two-way road from above, north
 * up. Kenya keeps left: everything going up keeps to the left half, a boda
 * close to the left edge, and what comes down keeps to its own left. A car
 * pulls out past a slow lorry once the road ahead is clear and comes back
 * to the left once past it. Not scored (`mode="watch"`, the only mode):
 * done after one loop.
 *
 *     <KeepLeft id="keep-left" mode="watch">
 *       Watch where each vehicle drives.
 *     </KeepLeft>
 *
 * The motion is CSS only (`keep-left.css`); with less motion it shows one
 * still moment, the car on its way back to the left.
 */
import "./keep-left.css";

import * as React from "react";

import { cn } from "~/lib/utils";

import { useBlock } from "../lesson-runtime";
import { Prompt } from "./parts";

const LOOP_MS = 8000;

export function KeepLeft({
  children,
}: {
  id: string;
  mode?: "watch";
  children?: React.ReactNode;
}) {
  const block = useBlock();
  const { active, result, complete, setFooter, preview } = block;
  const [watched, setWatched] = React.useState(
    () => block.settled || preview || Boolean(block.savedState),
  );

  React.useEffect(() => {
    if (watched || !active) return;
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const timer = window.setTimeout(
      () => {
        setWatched(true);
        block.save(true);
      },
      still ? 600 : LOOP_MS,
    );
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [watched, active]);

  React.useEffect(() => {
    if (!active || result) return;
    if (watched) {
      complete({ score: 100, tries: 0, revealed: false });
    } else {
      setFooter({ tone: "neutral", message: "Watch the traffic keep left." });
    }
  }, [active, result, watched, complete, setFooter]);

  return (
    <div className="flex flex-col gap-4">
      <Prompt>{children}</Prompt>
      <figure className="relative m-0 overflow-hidden rounded-soft border border-line">
        <Road still={block.settled && !active} />
        <figcaption className="pointer-events-none absolute inset-0">
          <span className="kl-say-left lt-small absolute top-2 left-1/2 -translate-x-1/2 rounded-full bg-ink px-3 py-1 font-bold whitespace-nowrap text-paper">
            Keep left
          </span>
          <span className="kl-say-back lt-small absolute bottom-2 left-1/2 -translate-x-1/2 rounded-full bg-state-next px-3 py-1 font-bold whitespace-nowrap text-state-next-foreground">
            Back to the left once past
          </span>
        </figcaption>
      </figure>
    </div>
  );
}

/** A car seen from above, pointing up the page (0, 0 is its middle). */
function Car({ paint, long = 34 }: { paint: string; long?: number }) {
  const w = 18;
  return (
    <>
      <rect
        x={-w / 2}
        y={-long / 2}
        width={w}
        height={long}
        rx="5"
        fill={paint}
        stroke="#16181d"
        strokeWidth="1.2"
      />
      <rect
        x={-w / 2 + 3}
        y={-long / 2 + 6}
        width={w - 6}
        height="7"
        rx="2"
        fill="#bcd6e6"
      />
      <rect
        x={-w / 2 + 3}
        y={long / 2 - 9}
        width={w - 6}
        height="5"
        rx="2"
        fill="#9cb8c9"
      />
    </>
  );
}

function Road({ still }: { still: boolean }) {
  return (
    <svg
      viewBox="10 10 300 260"
      role="img"
      aria-label="A two-way road seen from above. Traffic going up keeps to the left half, a boda close to the left edge; traffic coming down keeps to the other half. A car overtakes a slow lorry and comes back to the left once past it."
      className={cn(
        "kl-road block h-auto w-full bg-[#2f8a3c]",
        still && "kl-still",
      )}
    >
      {/* verges, kerbs and the road */}
      <rect x="100" y="0" width="120" height="300" fill="#2b2d31" />
      <rect x="96" y="0" width="4" height="300" fill="#d9d2b8" />
      <rect x="220" y="0" width="4" height="300" fill="#d9d2b8" />
      {/* A two-way road: its centre line is yellow (white divides lanes
          going the same way), broken where overtaking is allowed. */}
      <line
        x1="160"
        x2="160"
        y1="-20"
        y2="320"
        stroke="#f2c230"
        strokeWidth="2.5"
        strokeDasharray="16 14"
      />
      <line
        x1="106"
        x2="106"
        y1="0"
        y2="300"
        stroke="#f4f4ee"
        strokeWidth="1.5"
      />
      <line
        x1="214"
        x2="214"
        y1="0"
        y2="300"
        stroke="#f4f4ee"
        strokeWidth="1.5"
      />
      {/* which way each half goes */}
      {[230, 120].map((y) => (
        <path
          key={y}
          d={`M130 ${y + 14} v-22 m-6 6 l6 -6 l6 6`}
          fill="none"
          stroke="#f4f4ee"
          strokeWidth="2"
          opacity="0.35"
        />
      ))}
      {[70, 190].map((y) => (
        <path
          key={y}
          d={`M190 ${y - 14} v22 m-6 -6 l6 6 l6 -6`}
          fill="none"
          stroke="#f4f4ee"
          strokeWidth="2"
          opacity="0.35"
        />
      ))}
      {/* a few trees on the verges */}
      {[
        [40, 40],
        [64, 150],
        [30, 250],
        [272, 90],
        [292, 210],
      ].map(([x, y]) => (
        <g key={`${x}-${y}`}>
          <circle cx={x} cy={y} r="17" fill="#22702f" />
          <circle cx={(x ?? 0) - 5} cy={(y ?? 0) - 5} r="9" fill="#3a9c49" />
        </g>
      ))}

      <g className="kl-lorry">
        <rect
          x="-11"
          y="-30"
          width="22"
          height="60"
          rx="3"
          fill="#e6b01c"
          stroke="#16181d"
          strokeWidth="1.2"
        />
        <rect
          x="-11"
          y="-30"
          width="22"
          height="16"
          rx="3"
          fill="#c94a2c"
          stroke="#16181d"
          strokeWidth="1.2"
        />
        <rect x="-8" y="-27" width="16" height="6" rx="1.5" fill="#bcd6e6" />
      </g>
      <g className="kl-boda">
        <rect x="-3" y="-11" width="6" height="22" rx="3" fill="#16181d" />
        <circle cx="0" cy="1" r="5" fill="#2f6fd6" />
        <circle cx="0" cy="-1" r="3.2" fill="#f4f4ee" />
      </g>
      <g className="kl-oncoming">
        <Car paint="#f4f4ee" />
      </g>
      <g className="kl-oncoming-2">
        <Car paint="#4a8fd6" />
      </g>
      <g className="kl-car">
        <Car paint="#e5243b" />
      </g>
    </svg>
  );
}
