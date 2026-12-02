/**
 * The learner's car in a course picture (`course-cover.tsx`): the board's
 * own saloon, photographed by the scenes' camera from every side
 * (`scripts/build-lesson-iso.mjs`), in the colour of the driving school on
 * the board this visit, with the school's name board on its roof.
 */

import { ISO } from "~/components/lesson/custom/iso-sprites.gen";
import { useCamera } from "~/components/lesson/custom/iso-stage";
import type { Sponsor } from "~/lib/board/school-catalog";
import { frameOf, round } from "~/lib/lesson/iso";

/** How big the car is drawn, in the picture's units. */
export const CAR = { length: 46, width: 24 } as const;

/** The pictures are of a 39-unit saloon; this car is drawn bigger. */
const SIZE = CAR.length / 39;

const PAINT = "livery-car-paint";

type Frame = { src: string; w: number; h: number; ax: number; ay: number };

const framesOf = (painted: boolean) =>
  (painted ? ISO["saloon-white"] : ISO.you) as readonly Frame[];

function picture(frame: Frame) {
  return {
    href: frame.src,
    x: String(round(-frame.ax * SIZE, 2)),
    y: String(round(-frame.ay * SIZE, 2)),
    width: String(round(frame.w * SIZE, 2)),
    height: String(round(frame.h * SIZE, 2)),
  };
}

export function LiveryCar({
  sponsor,
  heading,
  paintId = PAINT,
}: {
  sponsor: Sponsor | null;
  /** Which way it faces on the flat, in degrees (0 = right). */
  heading: number;
  /**
   * The paint's name in the page: two cars in different schools' paint on
   * one page need a name each.
   */
  paintId?: string;
}) {
  const cam = useCamera();
  const board = sponsor?.topBoard;
  const base = sponsor?.livery?.base;
  const painted = Boolean(base);
  const frame = frameOf(heading, cam.yaw);
  const shot = framesOf(painted)[frame]!;
  const roof = 13 * SIZE * cam.rise;
  return (
    <g transform={cam.upright}>
      {base ? (
        <defs>
          {/* The white car times the school's colour: the paint takes the
              colour and keeps the model's own light and shade. */}
          <filter
            id={paintId}
            x="0"
            y="0"
            width="1"
            height="1"
            colorInterpolationFilters="sRGB"
          >
            <feFlood floodColor={base} result="paint" />
            <feBlend in="SourceGraphic" in2="paint" mode="multiply" />
            <feComposite in2="SourceGraphic" operator="in" />
          </filter>
        </defs>
      ) : null}
      <image
        data-car={frame}
        data-painted={painted}
        {...picture(shot)}
        preserveAspectRatio="none"
        filter={base ? `url(#${paintId})` : undefined}
      />
      {/* The name board on the roof, as the school's own. */}
      <g transform={`translate(0 ${round(-roof - 4, 2)})`}>
        <rect x={-1} y={3} width={2} height={3} fill="#2a2d33" />
        <rect
          x={-11}
          y={-4}
          width={22}
          height={8}
          rx={1.4}
          fill={board?.edge ?? "#141414"}
        />
        {board ? (
          <image
            href={board.src}
            x={-10.4}
            y={-3.4}
            width={20.8}
            height={6.8}
            preserveAspectRatio="xMidYMid slice"
          />
        ) : (
          <>
            <rect
              x={-10.4}
              y={-3.4}
              width={20.8}
              height={6.8}
              rx={1}
              fill="#fbd91f"
            />
            <path
              d="M -1.5 -2.2 V 2 H 2"
              stroke="#d7263d"
              strokeWidth={1.4}
              fill="none"
            />
          </>
        )}
      </g>
    </g>
  );
}
