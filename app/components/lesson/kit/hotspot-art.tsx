/**
 * The drawings behind `<Hotspot>`: one per scene in
 * `app/lib/lesson/hotspot-scenes.ts`, on the scenes' stage
 * (`../custom/iso-stage.tsx`), laid out on the flat in that scene's own
 * units, so the places that can be tapped sit where the data says
 * (`hotspot.tsx` lays its buttons on the same flat).
 *
 * Each scene has the camera's turn it is seen from (`yaw`), how much room
 * above its far edge its tall things need (`top`), and the pictures it
 * draws (`uses`, for `PICTURES` in `hotspot.tsx`).
 */
import type * as React from "react";

import type { IsoName } from "~/components/lesson/custom/iso-sprites.gen";
import type { HotspotSceneName } from "~/lib/lesson/hotspot-scenes";

import {
  Block,
  OnTop,
  Stand,
  Thing,
  useCamera,
  Vehicle,
} from "../custom/iso-stage";
import {
  GRASS,
  KERB,
  PAVEMENT,
  TAR,
  WHITE,
  YELLOW,
  Zebra,
} from "../custom/street-art";

/** A kerb's height, on the flat's units. */
const KERB_Z = 2.2;

/** A board on two legs, its face to you. */
function Board({
  x,
  y,
  w,
  h,
  legs,
  children,
}: {
  x: number;
  y: number;
  w: number;
  h: number;
  /** How tall the legs stand (the flat's units). */
  legs: number;
  children: React.ReactNode;
}) {
  const cam = useCamera();
  const up = legs * cam.rise;
  return (
    <Stand x={x} y={y}>
      <ellipse
        cx="3"
        cy="0.6"
        rx={w / 2 + 2}
        ry="2.2"
        fill="#050608"
        opacity="0.25"
      />
      <rect x={-w / 2 + 3} y={-up} width="2.4" height={up} fill="#8a9097" />
      <rect x={w / 2 - 5.4} y={-up} width="2.4" height={up} fill="#8a9097" />
      <g transform={`translate(${-w / 2} ${-up - h})`}>{children}</g>
    </Stand>
  );
}

function ShopStreet() {
  return (
    <>
      <rect width="400" height="230" fill={GRASS} />
      {/* the far pavement, the land the yellow kerb protects, the bay */}
      <Block
        x={0}
        y={0}
        w={400}
        h={92}
        z={KERB_Z}
        fill={PAVEMENT}
        side={KERB}
      />
      <OnTop z={KERB_Z}>
        <rect x="60" y="58" width="142" height="31" fill={GRASS} />
        <rect x="60" y="88" width="142" height="4" fill={YELLOW} />
        {/* the parking bay, cut into the pavement */}
        <rect x="294" y="60" width="92" height="32" fill={TAR} />
        <g stroke={WHITE} strokeWidth="2" fill="none">
          <path d="M298 92 V64 H382 V92" />
          <line x1="340" y1="64" x2="340" y2="92" />
        </g>
        <text
          x="319"
          y="84"
          textAnchor="middle"
          fontSize="11"
          fontWeight="800"
          fill={WHITE}
          fontFamily="system-ui, sans-serif"
        >
          P
        </text>
      </OnTop>
      {/* the road */}
      <rect y="92" width="400" height="90" fill={TAR} />
      <g stroke={YELLOW} strokeWidth="2.5" strokeDasharray="14 10">
        <line x1="0" y1="137" x2="206" y2="137" />
        <line x1="270" y1="137" x2="400" y2="137" />
      </g>
      <Zebra x={216} y={92} width={44} height={90} />
      {/* the near pavement */}
      <Block
        x={0}
        y={182}
        w={400}
        h={14}
        z={KERB_Z}
        fill={PAVEMENT}
        side={KERB}
      />

      {/* the row of buildings, their fronts to the street */}
      <Thing name="block-b" x={28} y={30} size={0.62} />
      <Thing name="shop" x={130} y={30} size={0.62} />
      <Board x={131} y={46} w={44} h={14} legs={6}>
        <rect width="44" height="14" rx="2" fill="#d2452f" />
        <text
          x="22"
          y="10.4"
          textAnchor="middle"
          fontSize="10"
          fontWeight="800"
          fill="#fff"
          fontFamily="system-ui, sans-serif"
          letterSpacing="1.5"
        >
          SHOP
        </text>
      </Board>
      <Thing name="block-a" x={248} y={28} size={0.62} />
      <Thing name="lamp" x={208} y={86} heading={90} />
      <Thing name="block-b" x={352} y={28} size={0.58} />
      <Thing name="woman-stand" x={210} y={76} heading={90} />

      <g transform="translate(34 114)">
        <Vehicle name="you" heading={0} />
      </g>

      <Thing name="tree-round" x={64} y={214} size={0.8} />
      <Thing name="man-walk" x={150} y={190} heading={0} />
      <Thing name="tree-small" x={330} y={216} />
    </>
  );
}

function KeepLeft() {
  return (
    <>
      <rect width="400" height="250" fill={GRASS} />
      <Block
        x={0}
        y={28}
        w={400}
        h={12}
        z={KERB_Z}
        fill={PAVEMENT}
        side={KERB}
      />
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
      <Block
        x={0}
        y={180}
        w={296}
        h={12}
        z={KERB_Z}
        fill={PAVEMENT}
        side={KERB}
      />
      <Block
        x={368}
        y={180}
        w={32}
        h={12}
        z={KERB_Z}
        fill={PAVEMENT}
        side={KERB}
      />
      {/* the petrol station's forecourt and its way out */}
      <rect x="296" y="180" width="72" height="70" fill="#4a4d55" />
      <rect x="300" y="186" width="2" height="60" fill={WHITE} opacity="0.7" />
      {/* the canopy over the pumps, behind your car, and its pump island */}
      <Block x={306} y={186} w={52} h={6} z={3} fill="#d9dce1" side="#9ca3ad" />
      <Board x={332} y={190} w={70} h={10} legs={22}>
        <rect width="70" height="10" rx="1.5" fill="#f4f4f1" />
        <rect y="7" width="70" height="3" fill="#d2452f" />
        <text
          x="35"
          y="6.6"
          textAnchor="middle"
          fontSize="6.4"
          fontWeight="800"
          fill="#d2452f"
          fontFamily="system-ui, sans-serif"
          letterSpacing="1.2"
        >
          PETROL
        </text>
      </Board>
      {/* the price sign at the road */}
      <Board x={385} y={238} w={16} h={26} legs={6}>
        <rect width="16" height="26" rx="2" fill="#d2452f" />
        <path
          d="M4 6 h5 v9 h-5 z M9 8 l2.5 1.5 v6 a1 1 0 0 0 2 0 v-5"
          fill="#fff"
          stroke="#fff"
          strokeWidth="0.8"
          strokeLinejoin="round"
        />
        <text
          x="8"
          y="23"
          textAnchor="middle"
          fontSize="5.2"
          fontWeight="800"
          fill="#fff"
          fontFamily="system-ui, sans-serif"
        >
          FUEL
        </text>
      </Board>
      <Block
        x={270}
        y={204}
        w={18}
        h={38}
        z={18}
        fill="#efe6d0"
        side="#c9bea5"
      />

      {/* the far side */}
      <Thing name="tree-large" x={190} y={14} size={0.8} />
      <Thing name="house-a" x={250} y={6} size={0.55} />
      <Thing name="tree-oak" x={360} y={16} size={0.75} />
      {/* the way to town */}
      <Board x={118} y={24} w={92} h={26} legs={10}>
        <rect
          width="92"
          height="26"
          rx="3"
          fill="#1f6f4a"
          stroke="#fff"
          strokeWidth="1.2"
        />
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
      </Board>

      <g transform="translate(332 212)">
        <Vehicle name="you" heading={-90} />
      </g>
      <Thing name="tree-round" x={60} y={222} size={0.85} />
      <Thing name="bush" x={150} y={232} />
      <Thing name="lamp" x={240} y={188} heading={270} />
    </>
  );
}

/** The crossing scene's road (`crossing-scene.tsx`), drawn here on its own. */
const CQ = { w: 400, h: 170, top: 40, bottom: 130, middle: 85 } as const;
const ZEBRA = { x: 232, width: 40 } as const;
const LINE = ZEBRA.x - 8;

function CrossingQueue() {
  return (
    <>
      <rect width={CQ.w} height={CQ.h} fill={GRASS} />
      <Block
        x={0}
        y={CQ.top - 14}
        w={CQ.w}
        h={14}
        z={KERB_Z}
        fill={PAVEMENT}
        side={KERB}
      />
      <rect y={CQ.top} width={CQ.w} height={CQ.bottom - CQ.top} fill={TAR} />
      <Block
        x={0}
        y={CQ.bottom}
        w={CQ.w}
        h={14}
        z={KERB_Z}
        fill={PAVEMENT}
        side={KERB}
      />
      <g stroke={YELLOW} strokeWidth="2.5" strokeDasharray="14 10">
        <line x1="0" y1={CQ.middle} x2={LINE - 6} y2={CQ.middle} />
        <line
          x1={ZEBRA.x + ZEBRA.width + 14}
          y1={CQ.middle}
          x2={CQ.w}
          y2={CQ.middle}
        />
      </g>
      <Zebra
        x={ZEBRA.x}
        y={CQ.top}
        width={ZEBRA.width}
        height={CQ.bottom - CQ.top}
      />
      <g stroke={WHITE} strokeWidth="3">
        <line x1={LINE} y1={CQ.top + 3} x2={LINE} y2={CQ.middle - 3} />
        <line
          x1={ZEBRA.x + ZEBRA.width + 8}
          y1={CQ.middle + 3}
          x2={ZEBRA.x + ZEBRA.width + 8}
          y2={CQ.bottom - 3}
        />
      </g>

      {/* the far verge */}
      <Thing name="tree-oak" x={40} y={14} size={0.7} />
      <Thing name="house-b" x={150} y={8} size={0.5} />
      <Thing name="woman-stand" x={244} y={32} heading={90} />
      <Thing name="tree-small" x={330} y={16} />

      {/* the queue past the crossing, braking, and you coming up to it */}
      {[
        { x: 300, name: "car-silver" as const },
        { x: 343, name: "car-white" as const },
        { x: 390, name: "matatu" as const },
      ].map((v) => (
        <g key={v.x} transform={`translate(${v.x} 62)`}>
          <Vehicle name={v.name} heading={0} braking />
        </g>
      ))}
      <g transform="translate(96 62)">
        <Vehicle name="you" heading={0} />
      </g>

      {/* the near verge */}
      <Thing name="lamp" x={200} y={138} heading={270} />
      <Thing name="tree-round" x={92} y={160} size={0.7} />
      <Thing name="bush" x={330} y={160} />
    </>
  );
}

export type HotspotArt = {
  draw: () => React.ReactNode;
  /** The camera's turn for this scene. */
  yaw: number;
  /** Room above the far edge for its tall things. */
  top: number;
  /** What it draws, with headings: for fetching before it shows. */
  uses: Partial<Record<IsoName, readonly number[]>>;
};

export const HOTSPOT_ART: Record<HotspotSceneName, HotspotArt> = {
  "shop-street": {
    draw: ShopStreet,
    yaw: -22.5,
    top: 44,
    uses: {
      you: [0],
      "block-a": undefined,
      "block-b": undefined,
      shop: undefined,
      lamp: undefined,
      "woman-stand": undefined,
      "man-walk": [0],
      "tree-round": undefined,
      "tree-small": undefined,
    },
  },
  "keep-left": {
    draw: KeepLeft,
    yaw: -22.5,
    top: 40,
    uses: {
      you: [-90],
      "tree-large": undefined,
      "house-a": undefined,
      "tree-oak": undefined,
      "tree-round": undefined,
      bush: undefined,
      lamp: [270],
    },
  },
  "crossing-queue": {
    draw: CrossingQueue,
    yaw: -22.5,
    top: 36,
    uses: {
      you: [0],
      "car-silver": [0],
      "car-white": [0],
      matatu: [0],
      "tree-oak": undefined,
      "house-b": undefined,
      "woman-stand": undefined,
      "tree-small": undefined,
      lamp: [270],
      "tree-round": undefined,
      bush: undefined,
    },
  },
};
