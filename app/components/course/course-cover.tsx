/**
 * The pictures of the three courses, drawn as one family: the lesson
 * scenes' stage (`lesson/custom/iso-stage.tsx`: the Model Town Board's
 * paint seen from above and to one side, the board's own vehicles and
 * little models standing on it), and signs facing you on short poles, as
 * a lesson draws them. One camera, one palette, one scale, so the three
 * read as parts of one thing and each shows what you do in it:
 *
 * - `theory`: a decision on a real road (a crossing, someone on it);
 * - `board`: the game's own 3D table, a still (`lib/stills.ts`);
 * - `signs`: the trainer's 3D signs on a roadside, a still too.
 *
 * `view` is how it is framed: `tile` for a card's picture, `banner` for a
 * wide strip across the top of one (`course-start.tsx`).
 *
 * Theory is a drawing, not a file: nothing to keep in step with a script,
 * and sharp at any size.
 */
import {
  GRASS,
  KERB,
  PAVEMENT,
  TAR,
  WHITE,
  Zebra,
} from "~/components/course/cover/paint";
import {
  Block,
  IsoStage,
  picturesOf,
  Thing,
  Vehicle,
} from "~/components/course/cover/stage";
import { camera } from "~/lib/lesson/iso";
import { stillBlur, STILLS } from "~/lib/stills";
import { cn } from "~/lib/utils";

export type CourseId = "theory" | "board" | "signs";

/** Every cover is drawn on this, the lesson scenes' own scale. */
const W = 360;
const H = 225;

export type CoverView = "tile" | "banner";

/** The stage's turn, as the lesson scenes are seen. */
const YAW = -22.5;
const CAM = camera(YAW);

/**
 * How much of the stage each cover shows, round the middle of its flat
 * (in the picture's units): a tile is 16 by 10, a banner 2 by 1. The
 * crossing is framed close, so the people on it read at a tile's size.
 */
const FRAME: Record<CoverView, number> = { tile: 250, banner: 300 };

function cropOf(view: CoverView) {
  const w = FRAME[view];
  const h = view === "tile" ? (w * 10) / 16 : w / 2;
  const [x, y] = CAM.project(W / 2, H / 2);
  return { x: x - w / 2, y: y - h / 2 - 10, w, h };
}

/** Where a still is held in its frame (`object-position`). */
const FOCUS: Record<"board" | "signs", Record<CoverView, string>> = {
  board: { banner: "50% 75%", tile: "50% 65%" },
  signs: { banner: "50% 40%", tile: "50% 35%" },
};

const LABEL: Record<CourseId, string> = {
  theory:
    "A car waits at a pedestrian crossing while someone walks across, on a little model street.",
  board:
    "A car on the Model Town Board's roundabout, the green island behind it.",
  signs: "Three road signs in 3D on a roadside: STOP, give way and a 50 limit.",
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
  // The board and the signs are real 3D stills, one for everyone
  // (`lib/stills.ts`): the board's table (owner, 2026-12-04: the drawing
  // "doesn't make users want to play") and the signs trainer's own models
  // (owner, 2026-12-05: "the 3d signs here as a thumbnail").
  if (course === "board" || course === "signs") {
    const still = STILLS[course];
    // The car sits low in the middle; the signs' faces high.
    const at = FOCUS[course][view];
    return (
      <img
        src={still.src}
        srcSet={still.srcSet}
        sizes="(min-width: 40rem) 36rem, 100vw"
        alt={LABEL[course]}
        width={1200}
        height={630}
        decoding="async"
        // its blur until it arrives, placed as the picture is
        style={{ ...stillBlur(still, at), objectPosition: at }}
        className={cn("block h-full w-full object-cover", className)}
      />
    );
  }
  return (
    <IsoStage
      width={W}
      height={H}
      yaw={YAW}
      crop={cropOf(view)}
      slice
      label={LABEL.theory}
      className={cn("h-full", className)}
    >
      <rect x={-200} y={-200} width={W + 400} height={H + 400} fill={GRASS} />
      <Crossing />
    </IsoStage>
  );
}

/** Every picture the covers stand up, for saving offline with the course. */
export const COVER_PICTURES = picturesOf(YAW, {
  you: [0],
  "saloon-white": [-180],
  "car-blue": [180],
  matatu: [180],
  "child-stand": [90],
  "woman-walk": [90],
  "tree-large": undefined,
  "tree-palm": undefined,
  "tree-oak": undefined,
  bush: undefined,
  shop: undefined,
  lamp: undefined,
  "house-b": undefined,
});

/** A vehicle at a spot on the flat, heading its way. */
function At({
  x,
  y,
  children,
}: {
  x: number;
  y: number;
  children: React.ReactNode;
}) {
  return <g transform={`translate(${x} ${y})`}>{children}</g>;
}

// ---- theory: a decision on a real road ------------------------------------

function Crossing() {
  const top = 68;
  const road = 88;
  const mid = top + road / 2;
  return (
    <>
      <rect x={-200} y={top} width={W + 400} height={road} fill={TAR} />
      <Block
        x={-200}
        y={top - 13}
        w={W + 400}
        h={13}
        z={2.2}
        fill={PAVEMENT}
        side={KERB}
      />
      <Block
        x={-200}
        y={top + road}
        w={W + 400}
        h={13}
        z={2.2}
        fill={PAVEMENT}
        side={KERB}
      />
      <line
        x1="-200"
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
        x2={W + 200}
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
      {/* far side: a shop and trees */}
      <Thing name="tree-large" x={40} y={30} />
      <Thing name="shop" x={110} y={26} size={0.7} />
      <Thing name="lamp" x={236} y={56} />
      <Thing name="house-b" x={300} y={24} size={0.75} />
      <Thing name="child-stand" x={198} y={top - 5} heading={90} />
      {/* Kenya keeps left: going right is the far lane, going left the near. */}
      <At x={128} y={top + 22}>
        <Vehicle name="you" heading={0} braking />
      </At>
      <Thing name="woman-walk" x={186} y={mid + 10} heading={90} />
      <At x={252} y={top + 66}>
        <Vehicle name="car-blue" heading={180} braking />
      </At>
      <At x={44} y={top + 66}>
        <Vehicle name="matatu" heading={180} />
      </At>
      {/* near side */}
      <Thing name="tree-palm" x={74} y={200} />
      <Thing name="bush" x={150} y={186} />
      <Thing name="tree-oak" x={300} y={196} />
    </>
  );
}
