/**
 * The drawings behind `<Hotspot>`: one per scene in
 * `app/lib/lesson/hotspot-scenes.ts`, in that scene's own units, so the
 * places that can be tapped sit where the data says. All SVG: nothing is
 * downloaded for a picture.
 */
import type * as React from "react";

import type { HotspotSceneName } from "~/lib/lesson/hotspot-scenes";

import { CrossingRoad } from "../custom/crossing-scene";
import {
  GRASS,
  KERB,
  PAVEMENT,
  Prop,
  TAR,
  Vehicle,
  WHITE,
  YELLOW,
  Zebra,
} from "../custom/street-art";

function At({
  x,
  y,
  r = 0,
  children,
}: {
  x: number;
  y: number;
  r?: number;
  children: React.ReactNode;
}) {
  return <g transform={`translate(${x} ${y}) rotate(${r})`}>{children}</g>;
}

function ShopStreet() {
  return (
    <>
      <rect width="400" height="230" fill={PAVEMENT} />
      {/* the row of buildings, their fronts to the street */}
      <rect width="400" height="58" fill={PAVEMENT} />
      <At x={30} y={55}>
        <Prop name="block-b" size={0.86} />
      </At>
      <At x={246} y={55}>
        <Prop name="block-a" size={0.86} />
      </At>
      <At x={345} y={52}>
        <Prop name="block-c" size={0.78} />
      </At>
      {/* the shop, with its sign over the door */}
      <At x={133} y={56}>
        <Prop name="shop" size={0.9} />
      </At>
      <g transform="translate(133 43)">
        <rect x="-21" y="-6.5" width="42" height="13" rx="2" fill="#d2452f" />
        <text
          y="4"
          textAnchor="middle"
          fontSize="10"
          fontWeight="800"
          fill="#fff"
          fontFamily="system-ui, sans-serif"
          letterSpacing="1.5"
        >
          SHOP
        </text>
      </g>
      {/* the land the yellow kerb protects */}
      <rect x="60" y="58" width="142" height="33" fill={GRASS} />
      {/* the road */}
      <rect y="92" width="400" height="90" fill={TAR} />
      <line x1="0" y1="92" x2="400" y2="92" stroke={KERB} strokeWidth="2" />
      <line x1="0" y1="182" x2="400" y2="182" stroke={KERB} strokeWidth="2" />
      <rect x="60" y="89" width="142" height="5" fill={YELLOW} />
      <rect y="196" width="400" height="34" fill={GRASS} />
      <g stroke={YELLOW} strokeWidth="2.5" strokeDasharray="14 10">
        <line x1="0" y1="137" x2="206" y2="137" />
        <line x1="270" y1="137" x2="400" y2="137" />
      </g>
      <Zebra x={216} y={92} width={44} height={90} />
      {/* the parking bay, cut into the pavement */}
      <rect x="294" y="60" width="92" height="33" fill={TAR} />
      <g stroke={WHITE} strokeWidth="2" fill="none">
        <path d="M298 92 V64 H382 V92" />
        <line x1="340" y1="64" x2="340" y2="92" />
      </g>
      <text
        x="340"
        y="84"
        textAnchor="middle"
        fontSize="9"
        fontWeight="800"
        fill="#3a3d44"
        fontFamily="system-ui, sans-serif"
      >
        P
      </text>
      <At x={34} y={114}>
        <Vehicle kind="you" />
      </At>
    </>
  );
}

function KeepLeft() {
  return (
    <>
      <rect width="400" height="250" fill={GRASS} />
      <rect y="40" width="400" height="140" fill={TAR} />
      <line
        x1="0"
        y1="110"
        x2="400"
        y2="110"
        stroke={YELLOW}
        strokeWidth="3"
        strokeDasharray="16 12"
      />
      {/* the way to town */}
      <g transform="translate(14 8)">
        <rect width="92" height="26" rx="3" fill="#1f6f4a" />
        <path d="M10 13 l10 -7 v4 h12 v6 h-12 v4 z" fill="#fff" />
        <text
          x="40"
          y="18"
          fontSize="13"
          fontWeight="800"
          fill="#fff"
          fontFamily="system-ui, sans-serif"
        >
          TOWN
        </text>
      </g>
      {/* the petrol station's way out */}
      <rect x="296" y="180" width="72" height="70" fill="#4a4d55" />
      <rect x="376" y="196" width="18" height="46" rx="2" fill="#d2452f" />
      <rect x="270" y="204" width="18" height="38" rx="2" fill="#e9dfc8" />
      <At x={332} y={212} r={-90}>
        <Vehicle kind="you" />
      </At>
    </>
  );
}

function CrossingQueue() {
  return (
    <>
      <CrossingRoad />
      <At x={300} y={62}>
        <Vehicle kind="car" braking />
      </At>
      <At x={343} y={62}>
        <Vehicle kind="car" look="white" braking />
      </At>
      <At x={390} y={62}>
        <Vehicle kind="matatu" braking />
      </At>
      <At x={96} y={62}>
        <Vehicle kind="you" />
      </At>
    </>
  );
}

export const HOTSPOT_ART: Record<HotspotSceneName, () => React.ReactNode> = {
  "shop-street": ShopStreet,
  "keep-left": KeepLeft,
  "crossing-queue": CrossingQueue,
};
