/**
 * The whole board small, at the top of the instructor's sidebar, as a
 * strategy game's radar: the roads, every piece (teal if picked), the
 * school car, the finish, and a frame where the instructor is looking.
 * Click or drag on it and the view goes there.
 */
import { BOUNDS, fullBoardSvg } from "@workspace/board-core/full-board";
import type { PieceKind } from "@workspace/live-protocol/board";
import { pieceSize } from "@workspace/live-protocol/footprint";
import { cn } from "@workspace/ui/lib/utils";
import { type PointerEvent, useMemo, useRef } from "react";

import { parkedCar, ROUNDABOUT } from "~/lib/class/board-view";
import { useClass, useClassStore } from "~/lib/class/store";

const W = BOUNDS.x1 - BOUNDS.x0;
const H = BOUNDS.z1 - BOUNDS.z0;
const VIEW_BOX = `${BOUNDS.x0} ${BOUNDS.z0} ${W} ${H}`;

let picture: string | null = null;
/** The board as a picture, made once (it never changes). */
function boardPicture() {
  picture ??= `data:image/svg+xml;charset=utf-8,${encodeURIComponent(
    fullBoardSvg({ numbers: false }),
  )}`;
  return picture;
}

const DOT: Record<PieceKind, string> = {
  car: "var(--ink-2)",
  "flipped-car": "var(--hazard)",
  "broken-down": "var(--amber)",
  cone: "var(--hazard)",
  triangle: "var(--rush)",
  pedestrian: "var(--plate-blue)",
};

const deg = (rad: number) => (rad * 180) / Math.PI;

export function Minimap({ className }: { className?: string }) {
  const store = useClassStore();
  const pieces = useClass((s) => s.room.board.pieces);
  const selected = useClass((s) => s.selected);
  const group = useClass((s) => s.group);
  const finish = useClass((s) => s.room.board.finish);
  const roomCar = useClass((s) => s.room.car);
  const start = useClass((s) => s.room.board.start);
  const localCar = useClass((s) => s.localCar);
  const camera = useClass((s) => s.looking);
  const car = localCar ?? parkedCar({ car: roomCar, board: { start } });
  const svg = useRef<SVGSVGElement>(null);
  const held = useRef(false);
  const src = useMemo(boardPicture, []);

  /** The view goes to the board point under the pointer. */
  const go = (e: PointerEvent<SVGSVGElement>) => {
    const el = svg.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const x = BOUNDS.x0 + ((e.clientX - rect.left) / rect.width) * W;
    const z = BOUNDS.z0 + ((e.clientY - rect.top) / rect.height) * H;
    const s = store.getState();
    const now = s.looking ?? ROUNDABOUT;
    s.requestView({ kind: "go", camera: { ...now, x, z } });
  };

  const view = camera ?? ROUNDABOUT;
  return (
    <div
      className={cn(
        "relative overflow-hidden rounded-sm bg-kenya-green/40 ring-1 ring-black/60",
        className,
      )}
      style={{ aspectRatio: `${W} / ${H}` }}
    >
      <img
        src={src}
        alt=""
        draggable={false}
        className="absolute inset-0 size-full opacity-80 saturate-50"
      />
      <svg
        ref={svg}
        viewBox={VIEW_BOX}
        role="img"
        aria-label="Map of the board. Click to look there."
        className="absolute inset-0 size-full cursor-pointer touch-none"
        onPointerDown={(e) => {
          held.current = true;
          e.currentTarget.setPointerCapture(e.pointerId);
          go(e);
        }}
        onPointerMove={(e) => held.current && go(e)}
        onPointerUp={() => {
          held.current = false;
        }}
        onPointerCancel={() => {
          held.current = false;
        }}
      >
        {pieces.map((p) => {
          const size = pieceSize(p);
          const picked = p.id === selected || group.includes(p.id);
          // At least 3.5 m, or a cone is smaller than a pixel.
          const w = Math.max(3.5, size.width * 1.4);
          const l = Math.max(3.5, size.length * 1.2);
          return (
            <rect
              key={p.id}
              x={-w / 2}
              y={-l / 2}
              width={w}
              height={l}
              rx={0.4}
              transform={`translate(${p.pose.x} ${p.pose.z}) rotate(${deg(p.pose.heading)})`}
              fill={picked ? "var(--route-cyan)" : DOT[p.kind]}
              stroke="#000"
              strokeWidth={0.4}
            />
          );
        })}
        {finish ? (
          <g transform={`translate(${finish.x} ${finish.z})`}>
            <circle r={2.6} fill="#fff" stroke="#000" strokeWidth={0.6} />
            <circle r={1.1} fill="#000" />
          </g>
        ) : null}
        <rect
          x={-1.4}
          y={-2.6}
          width={2.8}
          height={5.2}
          rx={0.6}
          transform={`translate(${car.x} ${car.z}) rotate(${deg(car.heading)})`}
          fill="var(--rush)"
          stroke="var(--surface)"
          strokeWidth={0.6}
        />
        <rect
          x={view.x - view.w / 2}
          y={view.z - view.h / 2}
          width={view.w}
          height={view.h}
          fill="none"
          stroke="var(--route-cyan)"
          strokeWidth={1.4}
          vectorEffect="non-scaling-stroke"
          pointerEvents="none"
        />
      </svg>
    </div>
  );
}
