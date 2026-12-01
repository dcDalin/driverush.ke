/**
 * What the lesson scenes are drawn with. The road is the Model Town
 * Board's own paint (the same tar, green, white and yellow as
 * `app/lib/board/full-board.ts`), and the vehicles are the board's own
 * models, photographed from straight above
 * (`scripts/build-lesson-sprites.mjs`): a lesson's road carries the cars a
 * learner drives on the board.
 *
 * Every vehicle sits around 0,0 heading right, so a scene places it with a
 * `translate` and turns it with a `rotate` (`use-tracks.ts` does both).
 */
import type * as React from "react";

import { GROUND } from "./ground.gen";
import { type PropName, PROPS } from "./props.gen";
import { type SpriteName, SPRITES } from "./sprites.gen";

/**
 * The ground: the board's paint (`C` in `full-board.ts`) with the grain of
 * the real thing. Each is a tile of a photographed surface, tinted to the
 * board's colour (`scripts/build-lesson-ground.mjs`), used as a fill or a
 * stroke; the plain colour after it is what shows in a drawing that has not
 * got `<GroundDefs />`, or before the tile arrives.
 */
export const TAR = `url(#ls-tar) ${GROUND.tar.flat}`;
export const GRASS = `url(#ls-grass) ${GROUND.grass.flat}`;
/** A footpath beside the road: the board has none. */
export const PAVEMENT = `url(#ls-paving) ${GROUND.paving.flat}`;
export const KERB = "#77756d";
/** Painted lines stay plain paint. */
export const WHITE = "#f4f4ee";
export const YELLOW = "#e6b01c";

/** The ground's tiles, for the drawing they are in: once per `<svg>`. */
export function GroundDefs() {
  return (
    <defs>
      {(Object.keys(GROUND) as (keyof typeof GROUND)[]).map((name) => {
        const tile = GROUND[name];
        return (
          <pattern
            key={name}
            id={`ls-${name}`}
            patternUnits="userSpaceOnUse"
            width={tile.units}
            height={tile.units}
          >
            <rect width={tile.units} height={tile.units} fill={tile.flat} />
            <image
              href={tile.src}
              width={tile.units}
              height={tile.units}
              preserveAspectRatio="none"
            />
          </pattern>
        );
      })}
    </defs>
  );
}

type Kind = "you" | "car" | "matatu" | "lorry" | "boda" | "walker";

/** Who is on foot, and which way they are walking in the picture. */
export type Walker = "woman" | "man" | "child";
export type Facing = "right" | "down" | "waiting";

function walkerProp(who: Walker, facing: Facing): PropName {
  if (who === "child") {
    return facing === "waiting" ? "child-waiting" : `child-${facing}`;
  }
  return `${who}-${facing === "right" ? "right" : "down"}`;
}

/** The other cars on the road: each a different model of the board's. */
export type CarLook = "silver" | "white" | "blue" | "grey" | "red";

function spriteOf(kind: Kind, look: CarLook): SpriteName | null {
  if (kind === "you") return "you";
  if (kind === "car") return `car-${look}`;
  if (kind === "matatu") return "matatu";
  if (kind === "lorry") return "lorry";
  return null;
}

/**
 * Everything on the road is drawn this much bigger than its picture's own
 * size: a car then fills about half its lane, as a real one does, and
 * reads on a small phone.
 */
const SIZE = 1.15;

/** How long each one is, nose to tail (for where a scene stops it). */
export const LENGTH: Record<Kind, number> = {
  you: SPRITES.you.length * SIZE,
  car: SPRITES["car-silver"].length * SIZE,
  matatu: SPRITES.matatu.length * SIZE,
  lorry: SPRITES.lorry.length * SIZE,
  boda: 20 * SIZE,
  walker: 10 * SIZE,
};

/**
 * Fetches the scenes' pictures, so a scene's cars and people are there when it is
 * drawn (`lazy-blocks.tsx` waits on this with the scene's code). A picture
 * that fails to come is simply drawn late.
 */
export function preloadSprites(): Promise<void> {
  if (typeof Image === "undefined") return Promise.resolve();
  return Promise.all(
    [
      ...Object.values(SPRITES),
      ...Object.values(PROPS),
      ...Object.values(GROUND),
    ].map(
      (sprite) =>
        new Promise<void>((resolve) => {
          const image = new Image();
          image.onload = image.onerror = () => resolve();
          image.src = sprite.src;
        }),
    ),
  ).then(() => undefined);
}

/** A soft patch of shade under something drawn (the pictures bring their own). */
function Shade({ rx, ry }: { rx: number; ry: number }) {
  return <ellipse rx={rx} ry={ry} fill="#050608" opacity="0.38" />;
}

export function Vehicle({
  kind,
  look = "silver",
  who = "woman",
  facing = "right",
  braking,
}: {
  kind: Kind;
  /** Which of the other cars this one is. */
  look?: CarLook;
  /** Who a walker is, and which way they walk in the picture. */
  who?: Walker;
  facing?: Facing;
  /** Brake lights on. */
  braking?: boolean;
}) {
  if (kind === "walker") {
    // A little model of a person, standing where their feet are.
    return (
      // Larger than life beside the cars: a person has to read on a phone.
      <g transform={`scale(${SIZE * 1.25})`}>
        <Prop name={walkerProp(who, facing)} shade={5} />
      </g>
    );
  }
  if (kind === "boda") {
    // A motorbike and its rider from above: wheels, tank, bars, a helmet.
    return (
      <g transform={`scale(${SIZE})`}>
        <Shade rx={13} ry={6} />
        <rect
          x="-11.5"
          y="-1.6"
          width="6"
          height="3.2"
          rx="1.4"
          fill="#0c0d10"
        />
        <rect x="6" y="-1.5" width="6" height="3" rx="1.4" fill="#0c0d10" />
        <rect x="-7" y="-2.6" width="14" height="5.2" rx="2.4" fill="#b8141b" />
        <rect x="5.2" y="-6" width="1.6" height="12" rx="0.8" fill="#2a2d33" />
        <ellipse cx="-1.5" rx="4.6" ry="5.4" fill="#1f6feb" />
        <ellipse cx="2" cy="-4.6" rx="3" ry="1.3" fill="#1f6feb" />
        <ellipse cx="2" cy="4.6" rx="3" ry="1.3" fill="#1f6feb" />
        <circle cx="0.5" r="3.3" fill="#f4f4ee" />
        <path d="M2.4 -2.2 a3.3 3.3 0 0 1 0 4.4" fill="#16181d" />
        {braking ? <BrakeLights x={-11.5} half={2} /> : null}
      </g>
    );
  }
  const name = spriteOf(kind, look) ?? "you";
  const sprite = SPRITES[name];
  return (
    <g transform={`scale(${SIZE})`}>
      <image
        href={sprite.src}
        x={-sprite.w / 2}
        y={-sprite.h / 2}
        width={sprite.w}
        height={sprite.h}
        preserveAspectRatio="none"
      />
      {braking ? (
        <BrakeLights x={-sprite.length / 2} half={sprite.breadth / 2 - 2} />
      ) : null}
    </g>
  );
}

/**
 * A person, a tree or a building: a picture of a model, standing on the
 * middle of its bottom edge at 0,0, with a patch of shade on the ground
 * under it. None of them turns: each was photographed the way it is used
 * (`scripts/build-lesson-props.mjs`).
 */
export function Prop({
  name,
  size = 1,
  shade,
}: {
  name: PropName;
  /** Drawn this much bigger or smaller than its own size. */
  size?: number;
  /** How wide the shade under it is; left out, as wide as the picture. */
  shade?: number;
}) {
  const prop = PROPS[name];
  const w = prop.w * size;
  const h = prop.h * size;
  const reach = shade ?? w * 0.42;
  return (
    <g>
      <ellipse
        cy={-1}
        rx={reach}
        ry={Math.max(2, reach * 0.34)}
        fill="#050608"
        opacity="0.32"
      />
      <image
        href={prop.src}
        x={-w / 2}
        y={-h}
        width={w}
        height={h}
        preserveAspectRatio="none"
      />
    </g>
  );
}

function BrakeLights({ x, half }: { x: number; half: number }) {
  return (
    <g fill="#ff3b30">
      <rect x={x - 0.4} y={-half} width="2.6" height="4" rx="1" />
      <rect x={x - 0.4} y={half - 4} width="2.6" height="4" rx="1" />
      <circle cx={x} cy={-half + 2} r="4" opacity="0.22" />
      <circle cx={x} cy={half - 2} r="4" opacity="0.22" />
    </g>
  );
}

/** A zebra crossing over a road that runs left to right. */
export function Zebra({
  x,
  y,
  width,
  height,
}: {
  x: number;
  y: number;
  width: number;
  height: number;
}) {
  const bars = Math.floor(height / 12);
  const gap = (height - bars * 7) / (bars + 1);
  return (
    <g>
      {Array.from({ length: bars }, (_, i) => (
        <rect
          key={i}
          x={x}
          y={Math.round((y + gap + i * (7 + gap)) * 10) / 10}
          width={width}
          height="7"
          fill={WHITE}
        />
      ))}
    </g>
  );
}

/** A badge over a scene: what just went wrong, in two words. */
export function SceneFlag({
  children,
  delay = 0,
}: {
  children: React.ReactNode;
  /** Milliseconds to wait, so it lands as the thing happens. */
  delay?: number;
}) {
  return (
    <span
      className="scene-flag absolute top-3 left-3 rounded-soft bg-danger px-2.5 py-1 text-[14px] font-bold text-danger-foreground"
      style={{ animationDelay: `${delay}ms` }}
    >
      {children}
    </span>
  );
}

/** The frame every scene sits in. */
export function SceneFrame({ children }: { children: React.ReactNode }) {
  return (
    <div className="scene-frame iso-backdrop relative overflow-hidden rounded-soft border border-line">
      {children}
    </div>
  );
}
