/**
 * The skills the theory course teaches: small, testable pieces of knowledge
 * a scored block names (`skills="stop-sign give-way-sign"`). Each learner
 * has a strength per skill (a review box, as the sign trainers have per
 * sign), which brings weak ones back in review and tells a school which
 * parts of the theory a class finds hard.
 *
 * A skill's id is what its strength is saved under: never change one once
 * shipped (retire it instead, by removing it; the catalog keeps it).
 * `npm run lessons:check` fails on a block naming an unknown skill, and on a
 * scored block naming none.
 *
 * Each chapter lists its own in its folder's `skills.ts`.
 */

import { skills as readingTheRoad } from "./01-reading-the-road/skills";
import { skills as signsAndSignals } from "./02-signs-and-signals/skills";
import { skills as modelTownBoard } from "./03-model-town-board/skills";
import { skills as whatHappensNext } from "./04-what-happens-next/skills";
import { skills as driversSeat } from "./05-drivers-seat/skills";
import { skills as talkingToTheRoad } from "./06-talking-to-the-road/skills";
import { skills as junctionsAndOvertaking } from "./07-junctions-and-overtaking/skills";
import { skills as speedAndSpace } from "./08-speed-and-space/skills";
import { skills as youTheDriver } from "./09-you-the-driver/skills";
import { skills as badConditions } from "./10-bad-conditions/skills";
import { skills as yourCar } from "./11-your-car/skills";
import { skills as atACrash } from "./12-at-a-crash/skills";
import { skills as licenceAndTest } from "./13-licence-and-test/skills";

export type TheorySkill = {
  id: string;
  title: string;
  /** The chapter that teaches it (`course.ts`). */
  chapter: string;
};

export const THEORY_SKILLS: readonly TheorySkill[] = [
  ...readingTheRoad,
  ...signsAndSignals,
  ...modelTownBoard,
  ...whatHappensNext,
  ...driversSeat,
  ...talkingToTheRoad,
  ...junctionsAndOvertaking,
  ...speedAndSpace,
  ...youTheDriver,
  ...badConditions,
  ...yourCar,
  ...atACrash,
  ...licenceAndTest,
];

const BY_ID = new Map(THEORY_SKILLS.map((s) => [s.id, s]));

export function skillById(id: string): TheorySkill | undefined {
  return BY_ID.get(id);
}
