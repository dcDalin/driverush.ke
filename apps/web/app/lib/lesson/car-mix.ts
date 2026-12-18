/**
 * Which car model each car in a theory scene is (owner, 2026-12-04: "mix
 * up the cars … such that we don't always have the same one"). Every scene
 * picks its own from the board's cars: your car (in the school's livery,
 * fitted to whichever model it is, as the board fits it per vehicle) and
 * the traffic's cars, each keeping its paint. The pick follows the scene
 * and the car (`seed`, `who`), so a scene is the same every time it plays,
 * its still included, and the next scene is likely another car.
 *
 * Phones on the low tier keep the one model each look always had: every
 * extra model is a download, and assets stay light for normal phones
 * (owner, 2026-12-03).
 */
import type { BoardCarId } from "@workspace/board-core/cars";

/** The cars a car can be: the board's, no van, lorry or pickup. */
export const CAR_MODELS = [
  "saloon",
  "hatchback",
  "wagon",
  "crossover",
  "suv",
] as const satisfies readonly BoardCarId[];

/** FNV-1a: a small, stable hash of a string. */
export function hashOf(text: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i += 1) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h >>> 0;
}

/**
 * The model for one car of a scene. `usual`: the model its look always
 * had; `mixable`: whether the look is a car (not a matatu, a lorry);
 * `mixed`: whether this phone mixes at all.
 */
export function carModel({
  usual,
  mixable,
  mixed,
  seed,
  who,
}: {
  usual: BoardCarId;
  mixable: boolean;
  mixed: boolean;
  seed: string;
  who: string;
}): BoardCarId {
  if (!mixed || !mixable || !seed) return usual;
  return CAR_MODELS[hashOf(`${seed}|${who}`) % CAR_MODELS.length]!;
}
