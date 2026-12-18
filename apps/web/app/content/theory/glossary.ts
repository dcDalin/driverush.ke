/**
 * The course's words a learner can tap for more (`<Term id>` in a lesson):
 * what each means in plain words, a picture where one helps, and where it
 * comes from. Short says it in a line; more adds what a learner gets wrong.
 * `lessons:check` fails on a lesson naming a term not here.
 */
import { TERMS as BOARD } from "../board/glossary";
import { TERMS as BOARD_AND_JUNCTIONS } from "./glossary/board-and-junctions";
import { TERMS as CAR_AND_TEST } from "./glossary/car-and-test";
import { TERMS as ROAD_USERS } from "./glossary/road-users";
import { TERMS as SIGNS_AND_ROADS } from "./glossary/signs-and-roads";
import { TERMS as SPEED_AND_CONDITIONS } from "./glossary/speed-and-conditions";

export type GlossaryArt =
  | { sign: string }
  | { light: string }
  /** A still of the 3D board on this painted part (`features.ts` id). */
  | { board: string }
  | {
      line:
        | "white-broken"
        | "white-continuous"
        | "yellow-broken"
        | "yellow-continuous";
    };

export type GlossaryTerm = {
  term: string;
  /** One line: what it means. */
  short: string;
  /** A little more: why it matters, the usual mistake. */
  more?: string;
  art?: GlossaryArt;
  source?: string;
};

export const CORE = {
  "keep-left": {
    term: "Keep left",
    short: "In Kenya you drive on the left side of the road.",
    more: "Stay in the left lane unless you are overtaking or turning right, and come back to the left as soon as it is safe. Examiners ask about it often.",
    art: { sign: "pass-to-the-left" },
  },
  amber: {
    term: "Amber",
    short: "Stop at the line, unless you are too close to stop safely.",
    more: "Amber ends the green. It is not a signal to hurry: if you can stop before the line, you must.",
    art: { light: "amber" },
    source: "Traffic Signs Rules, r. 11",
  },
  "red-and-amber": {
    term: "Red and amber",
    short: "Still stop. Green is coming next.",
    more: "Get ready, but do not move until green shows and the junction is clear.",
    art: { light: "red amber" },
    source: "Traffic Signs Rules, r. 10",
  },
  "stop-line": {
    term: "Stop line",
    short:
      "The white line across your lane where you stop at a junction or a light.",
    more: "Stop with your front bumper behind it, not on it or past it.",
  },
  "give-way": {
    term: "Give way",
    short:
      "Let traffic on the road you are joining go first. Stop if you need to.",
    more: "Unlike a STOP sign, you need not stop if the road is clear, but you must be ready to.",
    art: { sign: "give-way" },
  },
  stop: {
    term: "STOP sign",
    short: "Stop completely at the line, every time, then go when it is clear.",
    more: "Even with nobody coming, the wheels must stop turning.",
    art: { sign: "stop" },
  },
  zebra: {
    term: "Zebra crossing",
    short:
      "Black and white stripes where people on foot cross. Give way to anyone on it or about to step on.",
    more: "Slow as you come up to one, and never overtake near it.",
    art: { sign: "pedestrian-crossing" },
  },
  roundabout: {
    term: "Roundabout",
    short:
      "A junction around an island. In Kenya you go round it clockwise and give way to traffic already on it, coming from your right.",
    more: "Pick your lane before you enter, by where you will leave.",
    art: { sign: "roundabout-ahead" },
  },
  "model-town-board": {
    term: "Model town board",
    short:
      "The table of streets, junctions and roundabouts the driving test examiner questions you on.",
    more: "You move a toy car along it and say what you would do. It is part of the NTSA test.",
  },
  "blind-spot": {
    term: "Blind spot",
    short:
      "The area beside and just behind your car that your mirrors do not show.",
    more: "Turn your head and look over your shoulder before you move off or change lanes. A boda is easily hidden there.",
  },
  "following-gap": {
    term: "Following gap",
    short:
      "The time between the car in front passing a point and you passing it.",
    more: "Keep about four seconds, and never less in rain or fog. Count it: when the car ahead passes a mark, count until you reach it.",
  },
  "stopping-distance": {
    term: "Stopping distance",
    short:
      "How far you travel from seeing a danger to standing still: thinking distance plus braking distance.",
    more: "At 50 km/h it is about 24 m on a dry road, and much longer in the wet.",
  },
  "thinking-distance": {
    term: "Thinking distance",
    short:
      "How far the car goes while you notice a danger and move your foot to the brake.",
    more: "Tiredness, alcohol and a phone all make it longer.",
  },
  hazard: {
    term: "Hazard",
    short: "Anything that may make you slow down, stop or steer.",
    more: "A good driver sees the clue first: a ball before the child, a stopped matatu before the passenger.",
  },
  overtaking: {
    term: "Overtaking",
    short:
      "Passing a slower vehicle by using the lane for oncoming traffic, then coming back to the left.",
    more: "Only where you can see far enough ahead, never across a continuous line, near a junction, a bend or a crossing.",
    art: { line: "yellow-continuous" },
  },
  "continuous-line": {
    term: "Continuous line",
    short:
      "A solid line on the road may not be crossed: no overtaking, no changing lanes across it.",
    art: { line: "yellow-continuous" },
  },
  "broken-line": {
    term: "Broken line",
    short:
      "A dashed line may be crossed to overtake or change lanes, when the road is clear.",
    art: { line: "yellow-broken" },
  },
  "yellow-line": {
    term: "Yellow centre line",
    short:
      "A yellow line down the middle divides a two-way road: beyond it, traffic comes towards you.",
    more: "White lines divide lanes going the same way.",
    art: { line: "yellow-broken" },
  },
  indicator: {
    term: "Indicator",
    short:
      "The blinking light that tells others you are about to turn or pull out.",
    more: "Signal in good time, and only for what you are about to do: a signal too early can mislead the driver waiting at a side road.",
  },
  msm: {
    term: "Mirror, signal, manoeuvre",
    short:
      "Before you slow, turn or pull out: check your mirrors, signal, then move.",
    more: "The driver behind only knows what you show them.",
  },
  "hazard-lights": {
    term: "Hazard lights",
    short:
      "All four indicators blinking together: your car is stopped and in the way.",
    more: "Use them when you have broken down or must warn of danger ahead, never as an excuse to park badly.",
  },
  "warning-triangle": {
    term: "Warning triangle",
    short:
      "The red reflecting triangle you place behind your stopped car to warn traffic.",
    more: "Put it well back, far enough for others to slow down in time.",
  },
  aquaplaning: {
    term: "Aquaplaning",
    short:
      "Your tyres ride on a film of water and lose grip: steering goes light.",
    more: "Ease off the accelerator, hold the wheel straight, and do not brake hard until grip returns.",
  },
  coasting: {
    term: "Coasting",
    short:
      "Driving in neutral or with the clutch down, so the engine is not driving the wheels.",
    more: "It gives you less control, above all downhill.",
  },
  "dipped-beam": {
    term: "Dipped beam",
    short:
      "Headlights angled down, for when others are coming towards you or ahead of you.",
    more: "Full beam dazzles: dip it for oncoming traffic and when following another car.",
  },
  matatu: {
    term: "Matatu",
    short:
      "A public minibus. It stops where passengers wave, often without warning.",
    more: "Leave more room behind one, and watch for people stepping out around it.",
  },
  boda: {
    term: "Boda boda",
    short: "A motorbike taxi. Small, quick and easy to miss in a mirror.",
    more: "Check your blind spot for one before you turn or pull out.",
  },
} as const satisfies Record<string, GlossaryTerm>;

/** Every word, the core above and each part of the course's own. */
export const GLOSSARY = {
  ...CORE,
  ...SIGNS_AND_ROADS,
  ...BOARD_AND_JUNCTIONS,
  ...ROAD_USERS,
  ...SPEED_AND_CONDITIONS,
  ...CAR_AND_TEST,
  ...BOARD,
} as const;

export type GlossaryId = keyof typeof GLOSSARY;

export function isGlossaryId(id: string): id is GlossaryId {
  return Object.hasOwn(GLOSSARY, id);
}
