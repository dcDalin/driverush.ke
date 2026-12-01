/**
 * The car on the course road: the board's own saloon, photographed by the
 * scenes' camera from every side (`scripts/build-lesson-iso.mjs`), in the
 * colour of the driving school on the board this visit, with the school's
 * name board on its roof.
 *
 * It stands at 0,0 on the road's flat, inside the road's `<IsoStage>`-like
 * ground; `placeCar` moves it and turns it (it swaps the picture for the
 * one that heads the right way), straight on the elements, so a drive does
 * not render React each frame.
 */
import * as React from "react";

import { ISO } from "~/components/lesson/custom/iso-sprites.gen";
import { useCamera } from "~/components/lesson/custom/iso-stage";
import type { Sponsor } from "~/lib/board/school-catalog";
import { frameOf, round } from "~/lib/lesson/iso";
import type { Pose } from "~/lib/lesson/road";

/** How big the car is on the road, in the road's units. */
export const CAR = { length: 46, width: 24 } as const;

/** The pictures are of a 39-unit saloon; the road's car is bigger. */
const SIZE = CAR.length / 39;

const PAINT = "road-car-paint";

type Frame = { src: string; w: number; h: number; ax: number; ay: number };

const framesOf = (painted: boolean) =>
  (painted ? ISO["saloon-white"] : ISO.you) as readonly Frame[];

/** The road's pose (0 = down the page) as a heading on the flat. */
const headingOf = (pose: Pose) => 90 + pose.angle;

function picture(frame: Frame) {
  return {
    href: frame.src,
    x: String(round(-frame.ax * SIZE, 2)),
    y: String(round(-frame.ay * SIZE, 2)),
    width: String(round(frame.w * SIZE, 2)),
    height: String(round(frame.h * SIZE, 2)),
  };
}

/** Where each road car is now, for its 3D picture (`scene3d/road-car-3d.tsx`). */
export const carPoses = new WeakMap<SVGGElement, Pose>();

/** Moves the car's group to a pose, and shows the picture for its heading. */
export function placeCar(group: SVGGElement | null, pose: Pose, yaw = 0) {
  if (!group) return;
  carPoses.set(group, pose);
  group.setAttribute(
    "transform",
    `translate(${pose.x.toFixed(2)} ${pose.y.toFixed(2)})`,
  );
  const image = group.querySelector<SVGImageElement>("image[data-car]");
  if (!image) return;
  const frame = frameOf(headingOf(pose), yaw);
  if (image.dataset.car === String(frame)) return;
  const frames = framesOf(image.dataset.painted === "true");
  const shot = frames[frame];
  if (!shot) return;
  image.dataset.car = String(frame);
  for (const [name, value] of Object.entries(picture(shot))) {
    image.setAttribute(name, value);
  }
}

/** Fetches every side of the car, before a drive turns it. */
export function preloadCar(painted: boolean) {
  if (typeof Image === "undefined") return;
  for (const frame of framesOf(painted)) {
    const image = new Image();
    image.src = frame.src;
  }
}

export function LiveryCar({
  sponsor,
  pose,
  paintId = PAINT,
}: {
  sponsor: Sponsor | null;
  /** Where it stands when first drawn. */
  pose: Pose;
  /**
   * The paint's name in the page. Two cars in different schools' paint on
   * one page (the road's, a course picture's) need a name each.
   */
  paintId?: string;
}) {
  const cam = useCamera();
  const board = sponsor?.topBoard;
  const base = sponsor?.livery?.base;
  const painted = Boolean(base);
  const frame = frameOf(headingOf(pose), cam.yaw);
  const shot = framesOf(painted)[frame]!;
  React.useEffect(() => preloadCar(painted), [painted]);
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
