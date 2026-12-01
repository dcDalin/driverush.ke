/**
 * The car on the theory road, from above: a small hatchback in a driving
 * school's livery (its body colour, its brand colour as stripes, its name
 * board on the roof, L plates front and back), or DriveRush's own red when
 * no school is on the board. Drawn in the road's units, nose down the page,
 * centred on the origin; the road moves and turns it (`theory-road.tsx`).
 */
import type { Sponsor } from "~/lib/board/school-catalog";

/** The car's size in road units. */
export const CAR = { length: 46, width: 24 } as const;

export function LiveryCar({ sponsor }: { sponsor: Sponsor | null }) {
  const body = sponsor?.livery?.base ?? "#d7263d";
  const stripe = sponsor?.colors.paint ?? "#ffffff";
  const board = sponsor?.topBoard;
  const w = CAR.width;
  const l = CAR.length;
  return (
    <g>
      {/* The shadow it casts on the road. */}
      <rect
        x={-w / 2 + 2}
        y={-l / 2 + 3}
        width={w}
        height={l}
        rx={9}
        fill="#000"
        opacity={0.28}
      />
      {/* Wheels, just showing past the body. */}
      {[-1, 1].flatMap((sx) =>
        [-13, 13].map((y) => (
          <rect
            key={`${sx}${y}`}
            x={sx * (w / 2) - 2}
            y={y - 5}
            width={4}
            height={10}
            rx={1.5}
            fill="#15171b"
          />
        )),
      )}
      {/* Body. */}
      <rect x={-w / 2} y={-l / 2} width={w} height={l} rx={8.5} fill={body} />
      {/* The school's colour down each side. */}
      <rect
        x={-w / 2 + 1.2}
        y={-l / 2 + 9}
        width={2.6}
        height={l - 18}
        rx={1.3}
        fill={stripe}
      />
      <rect
        x={w / 2 - 3.8}
        y={-l / 2 + 9}
        width={2.6}
        height={l - 18}
        rx={1.3}
        fill={stripe}
      />
      {/* A soft light along the bonnet and boot, so it reads as a shape. */}
      <rect
        x={-w / 2 + 4}
        y={l / 2 - 9}
        width={w - 8}
        height={6}
        rx={3}
        fill="#fff"
        opacity={0.14}
      />
      <rect
        x={-w / 2 + 4}
        y={-l / 2 + 3}
        width={w - 8}
        height={4}
        rx={2}
        fill="#fff"
        opacity={0.1}
      />
      {/* Glass: windscreen (front, down the page) and rear window. */}
      <path
        d={`M ${-w / 2 + 3.5} 6 L ${w / 2 - 3.5} 6 L ${w / 2 - 5} 12.5 L ${-w / 2 + 5} 12.5 Z`}
        fill="#17212b"
      />
      <path
        d={`M ${-w / 2 + 4.5} -14.5 L ${w / 2 - 4.5} -14.5 L ${w / 2 - 3.5} -9.5 L ${-w / 2 + 3.5} -9.5 Z`}
        fill="#17212b"
      />
      <path
        d={`M ${-w / 2 + 4.5} 6.8 L ${-w / 2 + 9} 6.8 L ${-w / 2 + 9.6} 9 L ${-w / 2 + 5} 9 Z`}
        fill="#fff"
        opacity={0.22}
      />
      {/* Roof. */}
      <rect
        x={-w / 2 + 3.5}
        y={-9.5}
        width={w - 7}
        height={15.5}
        rx={3}
        fill="#fff"
        opacity={0.12}
      />
      {/* Headlights and tail lights. */}
      <rect
        x={-w / 2 + 2}
        y={l / 2 - 3.2}
        width={5}
        height={2.2}
        rx={1.1}
        fill="#fff6d8"
      />
      <rect
        x={w / 2 - 7}
        y={l / 2 - 3.2}
        width={5}
        height={2.2}
        rx={1.1}
        fill="#fff6d8"
      />
      <rect
        x={-w / 2 + 2}
        y={-l / 2 + 1}
        width={5}
        height={2}
        rx={1}
        fill="#ff4d4f"
      />
      <rect
        x={w / 2 - 7}
        y={-l / 2 + 1}
        width={5}
        height={2}
        rx={1}
        fill="#ff4d4f"
      />
      {/* L plates. */}
      {[l / 2 - 8.6, -l / 2 + 4].map((y) => (
        <g key={y} transform={`translate(-2.6 ${y})`}>
          <rect width={5.2} height={4.6} rx={0.8} fill="#fff" />
          <path
            d="M 1.6 0.9 V 3.6 H 3.7"
            stroke="#d7263d"
            strokeWidth={1.1}
            fill="none"
          />
        </g>
      ))}
      {/* The name board on the roof, as the school's own. */}
      <g transform="translate(0 -1.8)">
        <rect
          x={-13}
          y={-4.6}
          width={26}
          height={9.2}
          rx={1.4}
          fill={board?.edge ?? "#141414"}
        />
        {board ? (
          <image
            href={board.src}
            x={-12.4}
            y={-4}
            width={24.8}
            height={8}
            preserveAspectRatio="xMidYMid slice"
          />
        ) : (
          <>
            <rect
              x={-12.4}
              y={-4}
              width={24.8}
              height={8}
              rx={1}
              fill="#fbd91f"
            />
            <path
              d="M -1.6 -2.4 V 2.2 H 2"
              stroke="#d7263d"
              strokeWidth={1.5}
              fill="none"
            />
          </>
        )}
      </g>
    </g>
  );
}
