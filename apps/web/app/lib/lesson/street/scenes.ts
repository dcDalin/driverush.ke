/**
 * Every street scene, by name (`<PredictScene scene>`, `<HazardTap scene>`):
 * each chapter's are a file in `scenes/` (written with `helpers.ts`), named
 * so no two clash. How a scene is written: `street.ts`. Each is checked by
 * `street.test.ts`: the runs agree up to the freeze, a story with no crash
 * in it has none, and a hazard window holds the moment the hazard shows.
 */
import { scenes as badConditions } from "./scenes/bad-conditions";
import { scenes as driversSeat } from "./scenes/drivers-seat";
import { scenes as junctionsAndOvertaking } from "./scenes/junctions-and-overtaking";
import { scenes as signsAndSignals } from "./scenes/signs-and-signals";
import { scenes as talkingToTheRoad } from "./scenes/talking-to-the-road";
import { scenes as whatHappensNext } from "./scenes/what-happens-next";
import { scenes as youTheDriver } from "./scenes/you-the-driver";
import type { StreetScene } from "./street";

export const STREET_SCENES = {
  ...signsAndSignals,
  ...whatHappensNext,
  ...driversSeat,
  ...talkingToTheRoad,
  ...junctionsAndOvertaking,
  ...youTheDriver,
  ...badConditions,
} satisfies Record<string, StreetScene>;

export type StreetSceneName = keyof typeof STREET_SCENES;

export function isStreetScene(name: string): name is StreetSceneName {
  return Object.hasOwn(STREET_SCENES, name);
}

export const sceneByName = (name: string): StreetScene | null =>
  isStreetScene(name) ? STREET_SCENES[name] : null;
