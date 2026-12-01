/**
 * The pictures of the three courses, drawn as one family: the lesson
 * scenes' ground (the Model Town Board's paint with the grain of the real
 * thing), the board's own vehicles from above, and signs facing you on
 * short poles, as a lesson draws them (`lesson/custom/street-art.tsx`).
 * One camera, one palette, one scale, so the three read as parts of one
 * thing and each shows what you do in it:
 *
 * - `theory`: a decision on a real road (a crossing, someone on it);
 * - `board`: the board's roundabout, with cars going round it. The car
 *   coming up to it is the learner's, in the paint of the driving school
 *   on the board today, as the board's own cars are;
 * - `signs`: the signs themselves.
 *
 * `view` is how it is framed: `tile` for a card's picture, `banner` for a
 * wide strip across the top of one (`course-start.tsx`).
 *
 * They are drawings, not files: nothing to keep in step with a script, and
 * sharp at any size.
 */
import {
  GRASS,
  GroundDefs,
  PAVEMENT,
  Prop,
  TAR,
  Vehicle,
  WHITE,
  YELLOW,
  Zebra,
} from "~/components/lesson/custom/street-art";
import { CAR, LiveryCar } from "~/components/lesson/road/livery-car";
import { posterSchool } from "~/lib/board/poster";
import { cn } from "~/lib/utils";

export type CourseId = "theory" | "board" | "signs";

/** Every cover is drawn on this, the lesson scenes' own scale. */
const W = 360;
const H = 225;

export type CoverView = "tile" | "banner";

/**
 * The part of the drawing each cover shows. A tile is 16 by 10 and a
 * banner 2 by 1; the crossing is framed close, so the people on it read at
 * a tile's size.
 */
const VIEW: Record<CoverView, Record<CourseId, string>> = {
  tile: {
    theory: "66 34 240 150",
    board: "24 15 312 195",
    signs: `0 0 ${W} ${H}`,
  },
  banner: {
    theory: "50 49 252 126",
    board: "0 22 360 180",
    signs: "0 12 360 180",
  },
};

const LABEL: Record<CourseId, string> = {
  theory:
    "A car waits at a pedestrian crossing while someone walks across, seen from above.",
  board:
    "The Model Town Board's roundabout from above, with cars going round it.",
  signs: "Three road signs beside a road: STOP, GIVE WAY and a 50 limit.",
};

export function CourseCover({
  course,
  view = "tile",
  className,
}: {
  course: CourseId;
  view?: CoverView;
  className?: string;
}) {
  return (
    <svg
      viewBox={VIEW[view][course]}
      preserveAspectRatio="xMidYMid slice"
      role="img"
      aria-label={LABEL[course]}
      className={cn("block h-full w-full", className)}
    >
      <GroundDefs />
      <rect width={W} height={H} fill={GRASS} />
      {course === "theory" ? <Crossing /> : null}
      {course === "board" ? <Roundabout /> : null}
      {course === "signs" ? <Signs /> : null}
    </svg>
  );
}

/** A thing placed on the picture, turned to face its way. */
function At({
  x,
  y,
  turn = 0,
  children,
}: {
  x: number;
  y: number;
  turn?: number;
  children: React.ReactNode;
}) {
  return (
    <g transform={`translate(${x} ${y})${turn ? ` rotate(${turn})` : ""}`}>
      {children}
    </g>
  );
}

// ---- theory: a decision on a real road ------------------------------------

function Crossing() {
  const top = 68;
  const road = 88;
  const mid = top + road / 2;
  return (
    <>
      <rect y={top - 13} width={W} height={13} fill={PAVEMENT} />
      <rect y={top + road} width={W} height={13} fill={PAVEMENT} />
      <rect y={top} width={W} height={road} fill={TAR} />
      <line
        x1="0"
        y1={mid}
        x2="150"
        y2={mid}
        stroke={WHITE}
        strokeWidth="2"
        strokeDasharray="14 10"
      />
      <line
        x1="226"
        y1={mid}
        x2={W}
        y2={mid}
        stroke={WHITE}
        strokeWidth="2"
        strokeDasharray="14 10"
      />
      <Zebra x={168} y={top} width={40} height={road} />
      {/* where each lane stops for the crossing */}
      <line
        x1="158"
        y1={top + 3}
        x2="158"
        y2={mid - 3}
        stroke={WHITE}
        strokeWidth="3"
      />
      <line
        x1="218"
        y1={mid + 3}
        x2="218"
        y2={top + road - 3}
        stroke={WHITE}
        strokeWidth="3"
      />
      <At x={318} y={40}>
        <Prop name="tree-round" size={1.5} />
      </At>
      <At x={40} y={42}>
        <Prop name="tree-oak" size={1.4} />
      </At>
      <At x={74} y={222}>
        <Prop name="tree-palm" size={1.5} />
      </At>
      <At x={300} y={220}>
        <Prop name="tree-oak" size={1.3} />
      </At>
      {/* Kenya keeps left: going right is the far lane, going left the near. */}
      <At x={128} y={top + 22}>
        <Vehicle kind="you" braking />
      </At>
      <At x={252} y={top + 66} turn={180}>
        <Vehicle kind="car" look="blue" braking />
      </At>
      <At x={44} y={top + 66} turn={180}>
        <Vehicle kind="matatu" />
      </At>
      <At x={188} y={mid + 12}>
        <Vehicle kind="walker" who="woman" facing="down" />
      </At>
      <At x={196} y={top - 2}>
        <Vehicle kind="walker" who="child" facing="waiting" />
      </At>
    </>
  );
}

/** The road's car is drawn bigger than a scene's: bring it to scale. */
const LEARNER = (34 * 1.15) / CAR.length;

// ---- board: the roundabout ---------------------------------------------------

function Roundabout() {
  const cx = W / 2;
  const cy = H / 2;
  const outer = 84;
  const island = 34;
  const lane = (outer + island) / 2;
  const arm = 60;
  /** A car on the ring, `a` degrees round from the right, going clockwise. */
  const onRing = (a: number, r: number) => {
    const rad = (a * Math.PI) / 180;
    return {
      x: Math.round((cx + Math.cos(rad) * r) * 10) / 10,
      y: Math.round((cy + Math.sin(rad) * r) * 10) / 10,
      turn: a + 90,
    };
  };
  const dash = { stroke: WHITE, strokeWidth: 2, strokeDasharray: "12 9" };
  return (
    <>
      {/* the four arms, edged in the board's yellow */}
      <rect y={cy - arm / 2 - 2} width={W} height={arm + 4} fill={YELLOW} />
      <rect x={cx - arm / 2 - 2} width={arm + 4} height={H} fill={YELLOW} />
      <circle cx={cx} cy={cy} r={outer + 2} fill={YELLOW} />
      <rect y={cy - arm / 2} width={W} height={arm} fill={TAR} />
      <rect x={cx - arm / 2} width={arm} height={H} fill={TAR} />
      <circle cx={cx} cy={cy} r={outer} fill={TAR} />
      <line x1="0" y1={cy} x2={cx - outer - 6} y2={cy} {...dash} />
      <line x1={cx + outer + 6} y1={cy} x2={W} y2={cy} {...dash} />
      <line x1={cx} y1="0" x2={cx} y2={cy - outer - 6} {...dash} />
      <line x1={cx} y1={cy + outer + 6} x2={cx} y2={H} {...dash} />
      <circle cx={cx} cy={cy} r={lane} fill="none" {...dash} />
      <circle cx={cx} cy={cy} r={island + 2} fill={YELLOW} />
      <circle cx={cx} cy={cy} r={island} fill={GRASS} />
      <At x={cx} y={cy + 20}>
        <Prop name="tree-round" size={1.5} />
      </At>
      <At {...onRing(-58, lane + 12)}>
        <Vehicle kind="car" look="red" />
      </At>
      <At {...onRing(150, lane - 12)}>
        <Vehicle kind="car" look="white" />
      </At>
      <At {...onRing(38, lane + 12)}>
        <Vehicle kind="car" look="silver" />
      </At>
      {/* You, coming up to it on the left of your road, in the paint of
          the school on the board today (the same school on the server and
          in the browser: it goes by the day). On the side road, so a
          banner's crop never cuts it. */}
      <At x={56} y={cy - arm / 4} turn={-90}>
        <g transform={`scale(${LEARNER})`}>
          <LiveryCar sponsor={posterSchool()} paintId="cover-car-paint" />
        </g>
      </At>
      <At x={W - 34} y={cy + arm / 4} turn={180}>
        <Vehicle kind="matatu" />
      </At>
    </>
  );
}

// ---- signs: the signs themselves -----------------------------------------------

function Signs() {
  const kerb = 150;
  const xs = [78, 180, 282];
  return (
    <>
      <rect y={kerb} width={W} height={14} fill={PAVEMENT} />
      <rect y={kerb + 14} width={W} height={H - kerb - 14} fill={TAR} />
      <line
        x1="0"
        y1={kerb + 44}
        x2={W}
        y2={kerb + 44}
        stroke={WHITE}
        strokeWidth="2"
        strokeDasharray="14 10"
      />
      {xs.map((x) => (
        <g key={x}>
          <ellipse
            cx={x + 5}
            cy={kerb + 7}
            rx="15"
            ry="4.5"
            fill="#050608"
            opacity="0.3"
          />
          <rect
            x={x - 2.5}
            y="96"
            width="5"
            height={kerb + 8 - 96}
            rx="1"
            fill="#cfd3d6"
          />
        </g>
      ))}
      {/* STOP */}
      <g transform={`translate(${xs[0]} 66)`}>
        <polygon
          points="-17,-41 17,-41 41,-17 41,17 17,41 -17,41 -41,17 -41,-17"
          fill="#fff"
        />
        <polygon
          points="-15.4,-37 15.4,-37 37,-15.4 37,15.4 15.4,37 -15.4,37 -37,15.4 -37,-15.4"
          fill="#c8102e"
        />
        <text
          y="8"
          textAnchor="middle"
          fontSize="23"
          fontWeight="800"
          fill="#fff"
          fontFamily="system-ui, sans-serif"
          letterSpacing="0.5"
        >
          STOP
        </text>
      </g>
      {/* GIVE WAY */}
      <g transform={`translate(${xs[1]} 62)`}>
        <polygon
          points="-44,-36 44,-36 0,42"
          fill="#c8102e"
          stroke="#c8102e"
          strokeWidth="6"
          strokeLinejoin="round"
        />
        <polygon
          points="-27,-25 27,-25 0,23"
          fill="#fff"
          stroke="#fff"
          strokeWidth="3"
          strokeLinejoin="round"
        />
      </g>
      {/* 50 */}
      <g transform={`translate(${xs[2]} 66)`}>
        <circle r="41" fill="#c8102e" />
        <circle r="30" fill="#fff" />
        <text
          y="11"
          textAnchor="middle"
          fontSize="31"
          fontWeight="800"
          fill="#111317"
          fontFamily="system-ui, sans-serif"
        >
          50
        </text>
      </g>
    </>
  );
}
