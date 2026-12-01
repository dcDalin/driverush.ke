/**
 * The car on the course road: the board's own saloon (a real model,
 * photographed from straight above for the lessons,
 * `scripts/build-lesson-sprites.mjs`), in the colour of the driving school
 * on the board this visit, with the school's name board on its roof and L
 * plates. From above a school's car shows its paint and its roof board,
 * which is what this carries; the sides' lettering is on the billboards.
 *
 * Drawn around 0,0 with its nose down the page, as the road's car is
 * placed (`road.ts`: heading 0 is down).
 */
import { SPRITES } from "~/components/lesson/custom/sprites.gen";
import type { Sponsor } from "~/lib/board/school-catalog";

/** How big the car is on the road, in the road's units. */
export const CAR = { length: 46, width: 24 } as const;

const PAINT = "road-car-paint";

export function LiveryCar({
  sponsor,
  paintId = PAINT,
}: {
  sponsor: Sponsor | null;
  /**
   * The paint's name in the page. Two cars in different schools' paint on
   * one page (the road's, a course picture's) need a name each.
   */
  paintId?: string;
}) {
  const board = sponsor?.topBoard;
  const base = sponsor?.livery?.base;
  // A school's colour is laid over the white car; with no school it is the
  // board's own learner car.
  const sprite = base ? SPRITES["saloon-white"] : SPRITES.you;
  const size = CAR.length / sprite.length;
  return (
    <g>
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
      {/* The picture's nose points right; the road's car points down. */}
      <g transform={`rotate(90) scale(${size})`}>
        <image
          href={sprite.src}
          x={-sprite.w / 2}
          y={-sprite.h / 2}
          width={sprite.w}
          height={sprite.h}
          preserveAspectRatio="none"
          filter={base ? `url(#${paintId})` : undefined}
        />
        {/* The school's own colour along each side, as its cars carry it. */}
        {sponsor
          ? [-1, 1].map((side) => (
              <rect
                key={side}
                x={-sprite.length * 0.3}
                y={side * (sprite.breadth / 2 - 1.5) - 0.9}
                width={sprite.length * 0.58}
                height={1.8}
                rx={0.9}
                fill={sponsor.colors.paint}
              />
            ))
          : null}
      </g>
      {/* L plates, front and back. */}
      {[CAR.length / 2 - 7.6, -CAR.length / 2 + 3].map((y) => (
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
          x={-9.6}
          y={-3.6}
          width={19.2}
          height={7.2}
          rx={1.2}
          fill={board?.edge ?? "#141414"}
        />
        {board ? (
          <image
            href={board.src}
            x={-9.1}
            y={-3.1}
            width={18.2}
            height={6.2}
            preserveAspectRatio="xMidYMid slice"
          />
        ) : (
          <>
            <rect
              x={-9.1}
              y={-3.1}
              width={18.2}
              height={6.2}
              rx={0.9}
              fill="#fbd91f"
            />
            <path
              d="M -1.4 -2 V 1.9 H 1.8"
              stroke="#d7263d"
              strokeWidth={1.3}
              fill="none"
            />
          </>
        )}
      </g>
    </g>
  );
}
