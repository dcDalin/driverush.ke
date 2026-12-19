/**
 * What is drawn over the board, one layer per part of the class, each
 * reading only its own slice of the store: a pose redraws the car, a stroke
 * the ink. Sizes that should stay the same on screen whatever the zoom
 * (names, labels, the pointer) are in `--u`, the board's metres per CSS
 * pixel, set by the board as the camera moves.
 */
import { faultName } from "@workspace/board-core/fault-names";
import { fullBoardSvg } from "@workspace/board-core/full-board";
import type {
  Piece,
  Point,
  Pose2,
  Stroke,
} from "@workspace/live-protocol/board";
import { memo, useEffect, useMemo, useState } from "react";

import { arrowHead, degrees, INK, strokePath } from "~/lib/class/board-view";
import { useClass } from "~/lib/class/store";

import { CarArt, PieceArt } from "./piece-art";

/** Screen pixels as board metres, for CSS. */
const px = (n: number) => `calc(var(--u) * ${n}px)`;

const BOARD = (() => {
  const svg = fullBoardSvg();
  const box = svg.match(/viewBox="([^"]+)"/)?.[1]?.split(" ") ?? [];
  const [x, y, w, h] = box;
  return svg.replace(
    "<svg ",
    `<svg x="${x}" y="${y}" width="${w}" height="${h}" `,
  );
})();

/** The board itself: drawn once, never redrawn. */
export const BoardArt = memo(function BoardArt() {
  return <g dangerouslySetInnerHTML={{ __html: BOARD }} />;
});

export const InkLayer = memo(function InkLayer() {
  const ink = useClass((s) => s.room.board.ink);
  return (
    <g>
      {ink.map((stroke) => (
        <StrokeView key={stroke.id} stroke={stroke} />
      ))}
    </g>
  );
});

const StrokeView = memo(function StrokeView({
  stroke,
  live = false,
}: {
  stroke: Pick<Stroke, "points" | "width" | "colour" | "arrow"> & {
    id?: string;
  };
  live?: boolean;
}) {
  const d = useMemo(
    () => strokePath(stroke.points, stroke.width, live),
    [stroke.points, stroke.width, live],
  );
  const head = useMemo(
    () => (stroke.arrow ? arrowHead(stroke.points, stroke.width) : ""),
    [stroke.arrow, stroke.points, stroke.width],
  );
  const fill = INK[stroke.colour].css;
  return (
    <g data-stroke={stroke.id} className={live ? "opacity-80" : undefined}>
      <path d={d} fill={fill} />
      {head ? <path d={head} fill={fill} /> : null}
    </g>
  );
});

/** The stroke being drawn on this screen, before it is sent. */
export function LiveStroke({
  points,
  arrow,
}: {
  points: Point[] | null;
  arrow: boolean;
}) {
  const colour = useClass((s) => s.ink);
  if (!points || points.length < 1) return null;
  return (
    <StrokeView
      live
      stroke={{
        points: points.flatMap((p) => [p.x, p.z]),
        width: 2,
        colour,
        arrow: arrow && points.length > 3,
      }}
    />
  );
}

export const LabelsLayer = memo(function LabelsLayer() {
  const labels = useClass((s) => s.room.board.labels);
  return (
    <g>
      {labels.map((label) => (
        <g
          key={label.id}
          data-label={label.id}
          transform={`translate(${label.x} ${label.z})`}
        >
          <text
            textAnchor="middle"
            dominantBaseline="central"
            className="font-sans font-bold"
            style={{
              fontSize: px(14),
              strokeWidth: px(4),
              paintOrder: "stroke",
            }}
            fill="var(--color-ink)"
            stroke="var(--color-paper)"
            strokeLinejoin="round"
          >
            {label.text}
          </text>
        </g>
      ))}
    </g>
  );
});

export const PiecesLayer = memo(function PiecesLayer({
  ghost,
}: {
  /** A piece being dragged here, drawn where the finger is. */
  ghost: { id: string; pose: Pose2 } | null;
}) {
  const pieces = useClass((s) => s.room.board.pieces);
  const selected = useClass((s) => s.selected);
  return (
    <g>
      {pieces.map((piece) => (
        <PieceView
          key={piece.id}
          piece={piece}
          pose={ghost?.id === piece.id ? ghost.pose : piece.pose}
          selected={selected === piece.id}
        />
      ))}
    </g>
  );
});

const PieceView = memo(function PieceView({
  piece,
  pose,
  selected,
}: {
  piece: Piece;
  pose: Pose2;
  selected: boolean;
}) {
  return (
    <g
      data-piece={piece.id}
      transform={`translate(${pose.x} ${pose.z}) rotate(${degrees(pose.heading)})`}
      className="cursor-grab"
    >
      {/* a larger, unseen target, so a small piece is easy to pick up */}
      <circle r={3} fill="transparent" />
      {selected ? (
        <circle
          r={3.1}
          fill="none"
          stroke="var(--color-route-cyan)"
          style={{ strokeWidth: px(2.5) }}
          strokeDasharray="1 0.6"
        />
      ) : null}
      <PieceArt kind={piece.kind} colour={piece.colour} />
      {piece.locked ? (
        <circle
          r={0.45}
          cy={0}
          fill="var(--color-ink)"
          stroke="var(--color-paper)"
          strokeWidth={0.12}
        />
      ) : null}
    </g>
  );
});

export const MarksLayer = memo(function MarksLayer() {
  const start = useClass((s) => s.room.board.start);
  const finish = useClass((s) => s.room.board.finish);
  return (
    <g>
      <defs>
        <pattern
          id="chequer"
          width={2}
          height={2}
          patternUnits="userSpaceOnUse"
        >
          <rect width={2} height={2} fill="var(--color-paper)" />
          <rect width={1} height={1} fill="var(--color-ink)" />
          <rect x={1} y={1} width={1} height={1} fill="var(--color-ink)" />
        </pattern>
      </defs>
      {start ? (
        <g
          transform={`translate(${start.x} ${start.z}) rotate(${degrees(start.heading)})`}
          opacity={0.9}
        >
          <rect
            x={-1.3}
            y={-2.6}
            width={2.6}
            height={5.2}
            rx={0.4}
            fill="none"
            stroke="var(--color-kenya-green)"
            strokeWidth={0.3}
            strokeDasharray="0.8 0.5"
          />
          <path
            d="M0 -1.6L1 -0.2H0.35V1.4H-0.35V-0.2H-1Z"
            fill="var(--color-kenya-green)"
          />
        </g>
      ) : null}
      {finish ? (
        <g transform={`translate(${finish.x} ${finish.z})`}>
          <rect
            x={-2}
            y={-2}
            width={4}
            height={4}
            fill="url(#chequer)"
            stroke="var(--color-ink)"
            strokeWidth={0.15}
            opacity={0.9}
          />
        </g>
      ) : null}
    </g>
  );
});

/** The driven car and who drives it. */
export const CarLayer = memo(function CarLayer() {
  const mine = useClass(
    (s) =>
      s.room.control.holder === s.me ||
      (s.hostDriving && s.room.control.holder === null),
  );
  const pose = useClass((s) => (mine ? s.localCar : s.room.car));
  const name = useClass((s) => {
    const holder = s.room.control.holder;
    if (holder === s.me) return "You";
    if (holder) return s.room.people[holder]?.name ?? null;
    return null;
  });
  if (!pose) return null;
  return (
    <g
      // A CSS transform (in SVG a px is a metre here), so it can ease:
      // others' cars arrive 20 times a second.
      style={{ transform: `translate(${pose.x}px, ${pose.z}px)` }}
      className={
        mine ? undefined : "transition-transform duration-75 ease-linear"
      }
    >
      <g transform={`rotate(${degrees(pose.heading)})`}>
        <circle r={4.2} fill="var(--color-rush)" opacity={0.14} />
        <CarArt fill="var(--color-rush)" stroke="var(--color-rush-deep)" />
      </g>
      {name ? <NameTag text={name} tone="rush" /> : null}
    </g>
  );
});

function NameTag({ text, tone }: { text: string; tone: "rush" | "ink" }) {
  return (
    <g style={{ transform: `translateY(${px(-30)})` }}>
      <text
        textAnchor="middle"
        dominantBaseline="central"
        className="font-sans font-semibold"
        style={{
          fontSize: px(12),
          strokeWidth: px(5),
          paintOrder: "stroke",
        }}
        fill={tone === "rush" ? "var(--color-paper)" : "var(--color-paper)"}
        stroke={tone === "rush" ? "var(--color-rush-deep)" : "var(--color-ink)"}
        strokeLinejoin="round"
      >
        {text}
      </text>
    </g>
  );
}

/** The instructor's pointer, while they hold it on the board. */
export const PointerLayer = memo(function PointerLayer() {
  const at = useClass((s) => s.room.pointer);
  if (!at) return null;
  return (
    <g transform={`translate(${at.x} ${at.z})`} pointerEvents="none">
      <circle
        className="animate-ping-soft"
        style={{ r: px(18) } as React.CSSProperties}
        fill="var(--color-rush)"
        opacity={0.25}
      />
      <circle
        style={{ r: px(7), strokeWidth: px(2.5) } as React.CSSProperties}
        fill="var(--color-rush)"
        stroke="var(--color-paper)"
      />
    </g>
  );
});

const FAULT_SHOWN_MS = 5000;

/** The referee's calls, where they happened, for a few seconds. */
export const FaultsLayer = memo(function FaultsLayer() {
  const faults = useClass((s) => s.room.faults);
  const [now, setNow] = useState(() => Date.now());
  const recent = faults.filter((f) => now - f.at < FAULT_SHOWN_MS);
  useEffect(() => {
    setNow(Date.now());
  }, [faults]);
  useEffect(() => {
    if (!recent.length) return;
    const timer = setTimeout(() => setNow(Date.now()), 1000);
    return () => clearTimeout(timer);
  }, [recent.length, now]);
  return (
    <g pointerEvents="none">
      {recent.map((f) => (
        <g key={f.id} transform={`translate(${f.x} ${f.z})`}>
          <circle
            style={{ r: px(16), strokeWidth: px(3) } as React.CSSProperties}
            fill="none"
            stroke={f.serious ? "var(--color-rush)" : "var(--color-amber)"}
          />
          <g style={{ transform: `translateY(${px(30)})` }}>
            <text
              textAnchor="middle"
              dominantBaseline="central"
              className="font-sans font-semibold"
              style={{
                fontSize: px(12),
                strokeWidth: px(5),
                paintOrder: "stroke",
              }}
              fill="var(--color-paper)"
              stroke={f.serious ? "var(--color-rush-deep)" : "var(--color-ink)"}
              strokeLinejoin="round"
            >
              {faultName(f.kind)}
            </text>
          </g>
        </g>
      ))}
    </g>
  );
});
