/**
 * What the course covers' ground is painted with: the Model Town Board's
 * own paint (the same tar, green, white and yellow as
 * `packages/board-core/src/full-board.ts`), with the grain of the real thing, and a
 * zebra. Everything that stands up is in `stage.tsx`.
 */
import { GROUND } from "./ground";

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

/**
 * How long each kind is on the flat, nose to tail, in scene units: where a
 * scene stops one, and what some timed tasks are judged on. Kept as the
 * numbers they have always been (the old top-down pictures' lengths, drawn
 * 1.15 times), so no judged distance moved when the pictures changed.
 */
export const LENGTH = {
  you: 39.1,
  car: 39.56,
  matatu: 49.105,
  lorry: 66.125,
  boda: 23,
  walker: 11.5,
} as const;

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
