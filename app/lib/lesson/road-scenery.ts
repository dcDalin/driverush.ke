/**
 * What stands beside the course road (`road/theory-road.tsx`): trees,
 * bushes, a street lamp at each stop, a house past it, and the road works
 * where the written chapters end. One list, in the road's own units, so the
 * road's drawing and its 3D picture (`scene3d/road-3d.tsx`) put each thing
 * in the same place. Placed by whole-number hashing, so the server and the
 * phone agree to the digit.
 */
import { ROAD, type Road } from "./road";

export type Scenery = {
  /** A thing's name (`scene3d/models.gen.ts`, `iso-sprites.gen.ts`). */
  name: string;
  x: number;
  y: number;
  /** Which way its front faces on the flat: 90 is towards you. */
  heading: number;
  size?: number;
};

const TREES = [
  "tree-oak",
  "tree-round",
  "tree-palm",
  "tree-large",
  "tree-small",
] as const;
const HOUSES = ["house-a", "house-c", "house-b", "shop"] as const;
const LOW = ["bush", "bush", "planter"] as const;

function hash(seed: number, k: number) {
  let h = Math.imul(seed * 31 + k + 1, 2654435761) >>> 0;
  h = Math.imul(h ^ (h >>> 15), 2246822519) >>> 0;
  return ((h ^ (h >>> 13)) >>> 0) / 4294967296;
}

const r1 = (n: number) => Math.round(n);
const r2 = (n: number) => Math.round(n * 100) / 100;

export function roadScenery(road: Road, compact: boolean): Scenery[] {
  const out: Scenery[] = [];
  const half = ROAD.roadWidth / 2;
  road.stops.forEach((stop, i) => {
    const r = (k: number) => hash(i, k);
    // The far edge on the stop's road side: two trees.
    const edge = stop.side === "left" ? 34 : 326;
    for (let k = 0; k < 2; k += 1) {
      out.push({
        name: TREES[Math.floor(r(k + 9) * TREES.length) % TREES.length]!,
        x: r1(edge + (r(k) - 0.5) * 22),
        y: r1(stop.y - 120 + k * 120 + (r(k + 5) - 0.5) * 40),
        heading: 90,
        size: r2(0.85 + r(k + 3) * 0.25),
      });
    }
    // Low bushes along that edge, between the trees.
    for (let k = 0; k < 3; k += 1) {
      out.push({
        name: LOW[Math.floor(r(k + 20) * LOW.length) % LOW.length]!,
        x: r1((stop.side === "left" ? 14 : 346) + (r(k + 30) - 0.5) * 10),
        y: r1(stop.y - 150 + k * 70 + (r(k + 40) - 0.5) * 20),
        heading: 90,
      });
    }
    // A street lamp at the stop, on the road's own edge.
    out.push({
      name: "lamp",
      x: stop.x - half - 12,
      y: stop.y - 18,
      heading: 0,
    });
    // A house past the stop, on the other side, its front to the road.
    out.push({
      name: HOUSES[i % HOUSES.length]!,
      x: stop.side === "left" ? 306 : 54,
      y: stop.y + 104,
      heading: stop.side === "left" ? 180 : 0,
      size: 0.7,
    });
    // A tree behind the label's side, clear of the label.
    out.push({
      name: TREES[(i + 2) % TREES.length]!,
      x: stop.side === "left" ? 336 : 24,
      y: r1(stop.y - 70 + (r(50) - 0.5) * 20),
      heading: 90,
      size: r2(0.8 + r(51) * 0.2),
    });
  });
  const last = road.stops.at(-1);
  if (!compact && last) {
    const y = road.height - 96;
    out.push(
      { name: "cone", x: last.x - half + 4, y: y - 14, heading: 90 },
      { name: "cone", x: last.x + half - 4, y: y - 16, heading: 90 },
      { name: "barrier", x: last.x - 15, y, heading: 90 },
      { name: "barrier", x: last.x + 15, y, heading: 90 },
      { name: "cone", x: last.x, y: y + 18, heading: 90 },
    );
  }
  // Far to near, as they are drawn.
  return out.sort((p, q) => p.y - q.y);
}
