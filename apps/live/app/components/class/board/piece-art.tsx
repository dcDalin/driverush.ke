import type { PieceKind } from "@workspace/live-protocol/board";
import { footprint } from "@workspace/live-protocol/footprint";
import { memo } from "react";

import { CAR_COLOURS } from "~/lib/class/board-view";

const INK = "var(--color-ink)";

/**
 * A piece seen from above, drawn at the origin facing up the board (-z),
 * in metres. The board places and turns it.
 */
export const PieceArt = memo(function PieceArt({
  kind,
  colour,
}: {
  kind: PieceKind;
  colour: string;
}) {
  const { length: l, width: w } = footprint(kind);
  const paint = CAR_COLOURS[colour] ?? colour;
  switch (kind) {
    case "car":
      return <CarArt fill={paint} />;
    case "broken-down":
      return (
        <g>
          <CarArt fill={paint} />
          {/* hazard lights at the four corners */}
          {[
            [-w / 2 + 0.15, -l / 2 + 0.2],
            [w / 2 - 0.15, -l / 2 + 0.2],
            [-w / 2 + 0.15, l / 2 - 0.2],
            [w / 2 - 0.15, l / 2 - 0.2],
          ].map(([x, z]) => (
            <circle
              key={`${x}${z}`}
              cx={x}
              cy={z}
              r={0.28}
              fill="var(--color-amber)"
              className="animate-hazard"
            />
          ))}
        </g>
      );
    case "flipped-car":
      return (
        <g>
          <rect
            x={-w / 2}
            y={-l / 2}
            width={w}
            height={l}
            rx={0.4}
            fill="var(--color-ink-600)"
            // Its paint shows round the edge: the same car, wheels up.
            stroke={paint}
            strokeWidth={0.32}
          />
          {[
            [-w / 2 - 0.1, -l / 2 + 0.55],
            [w / 2 - 0.3, -l / 2 + 0.55],
            [-w / 2 - 0.1, l / 2 - 1.25],
            [w / 2 - 0.3, l / 2 - 1.25],
          ].map(([x, z]) => (
            <rect
              key={`${x}${z}`}
              x={x}
              y={z}
              width={0.4}
              height={0.7}
              rx={0.1}
              fill={INK}
            />
          ))}
          <path
            d={`M${-w / 2 + 0.4} ${-l / 2 + 0.6}L${w / 2 - 0.4} ${l / 2 - 0.6}M${w / 2 - 0.4} ${-l / 2 + 0.6}L${-w / 2 + 0.4} ${l / 2 - 0.6}`}
            stroke="var(--color-paper-3)"
            strokeWidth={0.14}
          />
        </g>
      );
    case "triangle":
      return (
        <path
          d={`M0 ${-l / 2}L${w / 2} ${l / 2}L${-w / 2} ${l / 2}Z`}
          fill="var(--color-paper)"
          stroke="var(--color-rush)"
          strokeWidth={0.18}
          strokeLinejoin="round"
        />
      );
    case "cone":
      return (
        <g>
          <circle r={w / 2} fill="var(--color-rush-500)" />
          <circle
            r={w / 3.2}
            fill="none"
            stroke="var(--color-paper)"
            strokeWidth={0.08}
          />
          <circle r={0.07} fill="var(--color-paper)" />
        </g>
      );
    case "pedestrian":
      return (
        <g>
          <ellipse rx={w / 2} ry={w / 3.6} fill="var(--color-plate-blue)" />
          <circle r={w / 4.2} fill="var(--color-ink)" />
        </g>
      );
  }
});

/** A saloon from above: body, windscreen and rear window. */
export function CarArt({
  fill,
  stroke = INK,
}: {
  fill: string;
  stroke?: string;
}) {
  const { length: l, width: w } = footprint("car");
  return (
    <g>
      <rect
        x={-w / 2}
        y={-l / 2}
        width={w}
        height={l}
        rx={0.5}
        fill={fill}
        stroke={stroke}
        strokeWidth={0.12}
      />
      <rect
        x={-w / 2 + 0.22}
        y={-l / 2 + 0.95}
        width={w - 0.44}
        height={0.75}
        rx={0.18}
        fill={INK}
        opacity={0.72}
      />
      <rect
        x={-w / 2 + 0.28}
        y={l / 2 - 1.05}
        width={w - 0.56}
        height={0.5}
        rx={0.15}
        fill={INK}
        opacity={0.6}
      />
      {/* headlights, so its front is plain at a glance */}
      <rect
        x={-w / 2 + 0.2}
        y={-l / 2 + 0.05}
        width={0.4}
        height={0.18}
        rx={0.06}
        fill="var(--color-cream)"
      />
      <rect
        x={w / 2 - 0.6}
        y={-l / 2 + 0.05}
        width={0.4}
        height={0.18}
        rx={0.06}
        fill="var(--color-cream)"
      />
    </g>
  );
}
