/**
 * The offer banner's Christmas dress (owner, 2026-12-11: the KES 10 month
 * ends on 31 Dec, so it should feel like Christmas). Behind the words: a
 * string of lights along the top that twinkle, snow drifting down, and now
 * and then Santa's sleigh crossing; a Santa hat sits on the price. All
 * drawn here, decorative only (hidden from screen readers), moved by CSS
 * (`offer-christmas.css`, transform and opacity only) and still for
 * reduced motion. `isChristmasOffer` says when it shows.
 */

import type * as React from "react";

/** The bulbs' colours, in turn (red would vanish on the red card). */
const BULBS = ["#ffc53d", "#3ddc84", "#ffffff", "#7cc7ff"] as const;
const BULB_COUNT = 14;

/** Each flake: across (%), size (px), seconds to fall, start, drift (px). */
const FLAKES = [
  [4, 3, 9, -1, 8],
  [11, 2, 7, -5, -6],
  [19, 4, 11, -8, 10],
  [27, 2, 8, -3, -8],
  [36, 3, 10, -6, 6],
  [45, 2, 7.5, -2, -10],
  [53, 3, 9.5, -7, 8],
  [61, 2, 8, -4, -6],
  [69, 4, 12, -9, 10],
  [77, 2, 7, -1, -8],
  [85, 3, 10, -5, 6],
  [93, 2, 8.5, -3, -6],
] as const;

/** The wire's scallops, one between each pair of hooks. */
const WIRE = Array.from({ length: BULB_COUNT }, (_, i) => {
  const w = 100 / BULB_COUNT;
  const x = i * w;
  return `${i === 0 ? "M0 1 " : ""}Q${(x + w / 2).toFixed(2)} 9 ${(x + w).toFixed(2)} 1`;
}).join(" ");

export function ChristmasLights() {
  return (
    <span aria-hidden className="dr-xmas-lights">
      <svg
        className="absolute inset-x-0 top-0 h-2.5 w-full"
        viewBox="0 0 100 10"
        preserveAspectRatio="none"
      >
        <path
          d={WIRE}
          fill="none"
          stroke="rgb(40 8 12 / 0.55)"
          strokeWidth="1.2"
          vectorEffect="non-scaling-stroke"
        />
      </svg>
      {Array.from({ length: BULB_COUNT }, (_, i) => (
        <span
          key={i}
          className="dr-xmas-bulb"
          style={
            {
              left: `${((i + 0.5) * 100) / BULB_COUNT}%`,
              "--dr-bulb": BULBS[i % BULBS.length],
              "--dr-bulb-at": `${(i % 5) * -0.55 - (i % 2) * 0.9}s`,
            } as React.CSSProperties
          }
        />
      ))}
    </span>
  );
}

export function ChristmasSnow() {
  return (
    <span aria-hidden className="dr-xmas-snow">
      {FLAKES.map(([x, size, secs, start, drift], i) => (
        <span
          key={i}
          className="dr-xmas-flake"
          style={
            {
              left: `${x}%`,
              width: size,
              height: size,
              "--dr-fall": `${secs}s`,
              "--dr-fall-at": `${start}s`,
              "--dr-drift": `${drift}px`,
            } as React.CSSProperties
          }
        />
      ))}
    </span>
  );
}

/** Santa's sleigh and two reindeer, flying right, now and then. */
export function ChristmasSleigh() {
  return (
    <span aria-hidden className="dr-xmas-sky">
      <span className="dr-xmas-sleigh">
        <svg viewBox="-4 -10 112 44" className="h-8 w-[5.5rem]">
          <g fill="currentColor" stroke="currentColor" strokeLinecap="round">
            {/* The trail of sparkles behind. */}
            <circle cx="-2" cy="20" r="0.9" stroke="none" opacity="0.5" />
            <circle cx="-8" cy="23" r="0.7" stroke="none" opacity="0.35" />
            {/* Sack, Santa, his hat. */}
            <circle cx="9" cy="10" r="5.5" stroke="none" />
            <circle cx="20" cy="10" r="6" stroke="none" />
            <circle cx="24" cy="3" r="3" stroke="none" />
            <path d="M20.5 1.5 L27 1 L18 -5 Z" stroke="none" />
            <circle cx="17.5" cy="-5" r="1.4" stroke="none" />
            {/* The sleigh, its scroll and runner. */}
            <path
              d="M6 27 L4 15 Q4 13 6 13 L30 13 Q36 13 38 7 Q40 4 42 6 Q40 14 36 22 Q34 27 28 27 Z"
              stroke="none"
            />
            <path
              d="M2 31 H38 Q46 31 46 25 M10 27 V31 M30 27 V31"
              fill="none"
              strokeWidth="1.6"
            />
            {/* Reins to the reindeer. */}
            <path
              d="M40 9 Q58 16 70 14 Q82 12 94 13"
              fill="none"
              strokeWidth="0.8"
            />
            <Reindeer x={66} />
            <Reindeer x={91} />
          </g>
        </svg>
      </span>
    </span>
  );
}

function Reindeer({ x }: { x: number }) {
  return (
    <g transform={`translate(${x} 18)`}>
      <ellipse cx="0" cy="0" rx="8" ry="3.6" stroke="none" />
      <path d="M5 -1 L10 -7" fill="none" strokeWidth="2.4" />
      <ellipse
        cx="12"
        cy="-8"
        rx="3"
        ry="1.8"
        transform="rotate(15 12 -8)"
        stroke="none"
      />
      <path
        d="M10 -9.5 L8 -14 M9 -12 L6.5 -13 M11.5 -9.5 L11 -14.5 M11.2 -12.5 L13.5 -14"
        fill="none"
        strokeWidth="1"
      />
      <path
        d="M5 2 L10 7 M4 2.5 L7 8.5 M-5 2 L-10 6 M-4 2.5 L-7.5 8"
        fill="none"
        strokeWidth="1.4"
      />
      <path d="M-8 -1 L-10.5 -2.5" fill="none" strokeWidth="1.2" />
    </g>
  );
}

/** A Santa hat, tipped onto the price. */
export function SantaHat({ className }: { className?: string }) {
  return (
    <svg aria-hidden viewBox="0 0 24 20" className={className}>
      <path d="M3 15 Q6 4 14 3 Q20 3 21 9 Q17 7 15 9 L19 15 Z" fill="#7d0c1a" />
      <path
        d="M3 15 Q6 4 14 3 Q20 3 21 9"
        fill="none"
        stroke="rgb(255 255 255 / 0.25)"
        strokeWidth="0.8"
      />
      <rect x="1.5" y="13.5" width="19" height="4.5" rx="2.25" fill="#fff" />
      <circle cx="21" cy="10" r="2.6" fill="#fff" />
    </svg>
  );
}
