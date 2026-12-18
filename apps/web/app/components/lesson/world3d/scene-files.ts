/**
 * What a theory scene block draws with, for fetching ahead (`warm.ts`):
 * while the learner reads one step, the next scene's models and pictures
 * come into the same cache the scene reads. Plain data, no three.js, so
 * the lesson player can ask without loading the 3D.
 */
import { BOARD_CARS } from "@workspace/board-core/cars";

import { VEHICLES } from "./catalog";
import { LAB_SIGNS } from "./lab-signs.gen";
import { PEOPLE_FILES, TEXTURES } from "./world-assets.gen";

/** The lesson blocks that draw a 3D scene. */
export const SCENE_TAGS: ReadonlySet<string> = new Set([
  "JunctionScene",
  "TrafficLights",
  "FollowingGapLab",
  "StoppingDistanceLab",
  "DeadLights",
  "OvertakeScene",
  "CrossingScene",
  "PredictScene",
  "HazardTap",
  "WorkedExample",
  "TriangleLab",
  "MirrorView",
  "HeadlightReach",
]);

const carSrc = (id: string) => BOARD_CARS.find((c) => c.id === id)?.src;

let files: { models: string[]; pictures: string[] } | null = null;

/**
 * The files nearly every scene draws: your car and the usual traffic, the
 * people, and the roadside buildings' surfaces. A scene's own extras come
 * with it; these are most of the wait.
 */
export function sceneFiles(): { models: string[]; pictures: string[] } {
  if (files) return files;
  const cars = [
    VEHICLES.you.car,
    VEHICLES.matatu.car,
    VEHICLES.lorry.car,
    VEHICLES["car-silver"].car,
  ].flatMap((id) => carSrc(id) ?? []);
  const people = (["man", "woman", "child"] as const).map(
    (p) => PEOPLE_FILES[p].src,
  );
  const pictures = (["tar", "plaster", "mabati", "shutter"] as const).flatMap(
    (t) => {
      const tex: { colour: string; normal: string | null } = TEXTURES[t];
      return tex.normal ? [tex.colour, tex.normal] : [tex.colour];
    },
  );
  // The chart signs on the labs' roads: a few kB each.
  const signs = Object.values(LAB_SIGNS).map((sign) => sign.src);
  files = { models: [...cars, ...people], pictures: [...pictures, ...signs] };
  return files;
}
