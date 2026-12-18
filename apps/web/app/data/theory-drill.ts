/**
 * The theory drill's questions (`/theory/drill`, owner 2026-12-13): asked
 * the way a driving school drills theory out loud. The question is read,
 * the learner answers in their head before the timer runs out, then the
 * answer is shown and read, and they mark whether they knew it.
 *
 * The first 22 (`SAMPLE`) came from our two banks
 * (`ntsa-practice-questions.ts`, `board-questions.ts`), reworded to be said
 * aloud; the rest (`theory-drill-bank.ts`) from research into the
 * questions schools and examiners ask (2026-12-13,
 * `reports/theory-drill-question-research.md`). Every answer traces to the
 * source named on it (the Traffic Act and its Rules, the Highway Code, the
 * Kenya Learner Driver Handbook, NTSA's pages). Don't add a question
 * without one.
 *
 * `id` is the question's name for ever: progress is kept under it and its
 * voice clips are `<id>-q.mp3` and `<id>-a.mp3` (`npm run drill:voices`).
 * Rewording a question keeps its id; a new question gets a new one.
 */
import { DRILL_BANK } from "./theory-drill-bank";

export type DrillTopicId =
  | "licence"
  | "rules"
  | "signs"
  | "safety"
  | "control"
  | "emergencies"
  | "board"
  | "words"
  | "car";

export const DRILL_TOPICS: readonly { id: DrillTopicId; title: string }[] = [
  { id: "licence", title: "Your licence" },
  { id: "rules", title: "Rules of the road" },
  { id: "signs", title: "Signs and signals" },
  { id: "safety", title: "Safety" },
  { id: "control", title: "Controlling the car" },
  { id: "emergencies", title: "Emergencies" },
  { id: "board", title: "Model Town Board" },
  { id: "words", title: "Words the examiner asks" },
  { id: "car", title: "Your car" },
];

/** The arm signals of the handbook (pp. 39 to 42), one picture each. */
export type DrillArm =
  | "officer-stop-front"
  | "officer-stop-behind"
  | "officer-stop-both"
  | "officer-come-on"
  | "marshal-ready"
  | "marshal-all-stop"
  | "driver-slowing"
  | "driver-right"
  | "driver-left";

export type DrillSound = "siren" | "horn" | "train-horn";

/**
 * What a question shows before it is read (or an answer beside its
 * points): a sign from our chart (its page slug), a traffic light's lamps
 * (`"red amber"`, `""` for all dark), a painted line, a sound, an arm
 * signal or a still of the board.
 */
export type DrillShow =
  | { kind: "sign"; slug: string }
  | { kind: "light"; lamps: string }
  | {
      kind: "line";
      line:
        | "white-broken"
        | "white-continuous"
        | "yellow-broken"
        | "yellow-continuous";
    }
  | { kind: "sound"; clip: DrillSound }
  | { kind: "arm"; picture: DrillArm }
  | { kind: "board"; still: string };

export type DrillQuestion = {
  id: string;
  topic: DrillTopicId;
  /** The question, as shown (the instructor asks it in their own words: `theory-drill-instructor.ts`). */
  q: string;
  /** The answer, one point per line: a list answer is several. */
  answers: readonly string[];
  /** Where the answer comes from. */
  source: string;
  /** Shown (or played) with the question, before it is read. */
  show?: readonly DrillShow[];
  /** Shown beside the answer once it is revealed. */
  showAnswer?: readonly DrillShow[];
};

const PDL = "NTSA, Provisional Driving Licence page";
const HANDBOOK = "Learner Driver Handbook";

const SAMPLE: readonly DrillQuestion[] = [
  {
    id: "pdl-age",
    topic: "licence",
    q: "How old must you be to get a provisional driving licence for a car?",
    answers: ["18 years old"],
    source: `${PDL}; Traffic Act, section 33`,
  },
  {
    id: "pdl-valid",
    topic: "licence",
    q: "How long is a provisional driving licence valid?",
    answers: ["3 months"],
    source: PDL,
  },
  {
    id: "l-plates",
    topic: "licence",
    q: "Where must your L plates be shown, and from how far must they be seen?",
    answers: ["At the front and the rear", "Seen from at least 20 metres"],
    source: PDL,
  },
  {
    id: "town-speed",
    topic: "rules",
    q: "What is the speed limit in a town or city, unless a lower one is set?",
    answers: ["50 km/h"],
    source: "Traffic Act, section 42(3)",
  },
  {
    id: "horn-never",
    topic: "rules",
    q: "Where must you never use your horn?",
    answers: [
      "Near hospitals and schools",
      "Where a No Hooting sign stands",
      "When you are standing still, unless it avoids danger",
      "Never in anger",
      "Never to frighten animals",
    ],
    showAnswer: [
      { kind: "sign", slug: "sounding-of-horns-or-sirens-prohibited" },
    ],
    source: `${HANDBOOK}, Unit 2, p. 7; Traffic Rules, rule 34(3); Highway Code (NTSA, 2016), rule 166, p. 47`,
  },
  {
    id: "ambulance",
    topic: "rules",
    q: "You hear this siren behind you. What must you do?",
    answers: [
      "Give way at once",
      "Pull to the left and stop if you need to, until it has passed",
    ],
    show: [{ kind: "sound", clip: "siren" }],
    source: `Traffic Rules, rule 83; ${HANDBOOK}, Unit 2, p. 8`,
  },
  {
    id: "sign-shapes",
    topic: "signs",
    q: "What do a triangle, a circle and a rectangle tell you on a road sign?",
    answers: [
      "A triangle warns",
      "A circle gives an order",
      "A rectangle informs",
    ],
    source: `${HANDBOOK}, Unit 2, p. 8`,
  },
  {
    id: "signal-types",
    topic: "signs",
    q: "What are the two types of traffic signals?",
    answers: ["Hand signals", "Light signals"],
    source: `${HANDBOOK}, Unit 2, p. 8`,
  },
  {
    id: "stop-sign",
    topic: "signs",
    q: "What does a Stop sign look like?",
    answers: ["A red octagon, with eight sides", "With white letters"],
    source: `${HANDBOOK}, Unit 3, p. 12`,
  },
  {
    id: "yellow-kerb",
    topic: "signs",
    q: "What does the yellow kerb mean?",
    answers: [
      "No stopping, waiting or parking",
      "Except to obey traffic, let people on or off, or load",
    ],
    source: `Traffic Signs Rules, rule 19; ${HANDBOOK}, Unit 3, p. 10`,
  },
  {
    id: "msm",
    topic: "control",
    q: "What does MSM stand for?",
    answers: ["Mirror", "Signal", "Manoeuvre"],
    source: `${HANDBOOK}, Unit 9, p. 38`,
  },
  {
    id: "stopping-distance",
    topic: "control",
    q: "What is stopping distance?",
    answers: ["The thinking distance plus the braking distance"],
    source: `${HANDBOOK}, Unit 10, p. 44`,
  },
  {
    id: "seat-belt",
    topic: "safety",
    q: "Who must wear a seat belt?",
    answers: ["Everyone in the car", "However short the trip"],
    source: `${HANDBOOK}, Unit 4, p. 17`,
  },
  {
    id: "tired",
    topic: "safety",
    q: "You start to feel tired while driving. What should you do?",
    answers: ["Stop at a safe place", "Rest before you drive on"],
    source: `${HANDBOOK}, Unit 4, p. 15`,
  },
  {
    id: "alcohol",
    topic: "safety",
    q: "Name two effects of alcohol on a driver.",
    answers: ["Slower reactions", "False confidence"],
    source: `${HANDBOOK}, Unit 4, p. 16`,
  },
  {
    id: "triangles",
    topic: "emergencies",
    q: "Your car breaks down on the road. Where do you put the reflective triangles?",
    answers: ["At least 50 metres ahead", "At least 50 metres behind"],
    source: `Traffic Act, section 53(3); ${HANDBOOK}, Unit 18, p. 61`,
  },
  {
    id: "brake-failure",
    topic: "emergencies",
    q: "Your brakes fail. What do you do?",
    answers: [
      "Pump the brake pedal",
      "Then use the handbrake, gently but firmly",
    ],
    source: `${HANDBOOK}, Unit 12, p. 48`,
  },
  {
    id: "roundabout-way",
    topic: "board",
    q: "Which way do you go round a roundabout?",
    answers: ["Clockwise, keeping left"],
    source: `${HANDBOOK}, Unit 3: Model Town, p. 11`,
  },
  {
    id: "roundabout-parts",
    topic: "board",
    q: "Name the three parts of the roundabout.",
    answers: [
      "The traffic island",
      "The innermost lane, lane 4",
      "The space: lanes 1, 2 and 3",
    ],
    source: `${HANDBOOK}, Unit 3: Model Town, p. 11`,
  },
  {
    id: "roundabout-donts",
    topic: "board",
    q: "Name the five things you must not do on the roundabout.",
    answers: [
      "No stopping",
      "No changing lanes",
      "No parking",
      "No overtaking",
      "No waiting",
    ],
    source: `${HANDBOOK}, Unit 3: Model Town, p. 11`,
  },
  {
    id: "route-rules",
    topic: "board",
    q: "What are the three route rules on the Model Town Board?",
    answers: [
      "Use the shortest correct route without parking",
      "Use the longest correct route if you need to",
      "Parking is only a last option",
    ],
    source: `${HANDBOOK}, Unit 3: Model Town, p. 12`,
  },
  {
    id: "parking-kinds",
    topic: "board",
    q: "What are the two kinds of parking on the Model Town Board?",
    answers: [
      "Angle parking, also called controlled parking",
      "Flush parking, also called parallel or uncontrolled parking",
    ],
    source: `${HANDBOOK}, Unit 3: Model Town, p. 12`,
  },
];

/**
 * Pictures and sounds on disk. A picture not made yet is left off its
 * question, and a question whose every picture is missing waits (the arm
 * signals and the board's overview, for now). A sound not on disk shows
 * its caption instead (`DRILL_SOUND_CAPTION`), so its question still plays.
 */
/** Every arm signal is posed live in 3D (`arm-signal-poses.ts`). */
export const DRILL_ARMS_READY: ReadonlySet<DrillArm> = new Set<DrillArm>([
  "officer-stop-front",
  "officer-stop-behind",
  "officer-stop-both",
  "officer-come-on",
  "marshal-ready",
  "marshal-all-stop",
  "driver-slowing",
  "driver-right",
  "driver-left",
]);
export const DRILL_STILLS_READY: ReadonlySet<string> = new Set<string>([
  "board-overview",
]);
export const DRILL_SOUNDS_READY: ReadonlySet<DrillSound> = new Set<DrillSound>([
  "horn",
  "siren",
  "train-horn",
]);

export const DRILL_SOUND_CAPTION: Record<DrillSound, string> = {
  siren: "A siren, behind you",
  horn: "A car horn",
  "train-horn": "A train's horn",
};

/** Whether a picture or sound can be shown now. */
export function showReady(item: DrillShow): boolean {
  if (item.kind === "arm") return DRILL_ARMS_READY.has(item.picture);
  if (item.kind === "board") return DRILL_STILLS_READY.has(item.still);
  return true;
}

/** A question as it can be asked today: unready pictures left off, or null to wait. */
function asReady(question: DrillQuestion): DrillQuestion | null {
  if (!question.show?.length) return question;
  const show = question.show.filter(showReady);
  if (show.length === 0) return null;
  return show.length === question.show.length
    ? question
    : { ...question, show };
}

/** Every question written, ready or not. */
export const ALL_DRILL_QUESTIONS: readonly DrillQuestion[] = [
  ...SAMPLE,
  ...DRILL_BANK,
];

/** The questions the drill asks today. */
export const DRILL_QUESTIONS: readonly DrillQuestion[] =
  ALL_DRILL_QUESTIONS.map(asReady).filter(
    (q): q is DrillQuestion => q !== null,
  );

export const DRILL_QUESTION_COUNT = DRILL_QUESTIONS.length;

/**
 * The sound effects' version: raise it when one is cut again. Every sound
 * here is kept a year under its address (`netlify.toml`), so a changed file
 * needs a new one.
 */
const FX_VERSION = 1;

/** A sound a question plays before it is read. */
export function drillSoundSrc(clip: DrillSound): string | undefined {
  return DRILL_SOUNDS_READY.has(clip)
    ? `/assets/theory-drill/sounds/fx-${clip}.mp3?v=${FX_VERSION}`
    : undefined;
}

/** The voice clips: the question's and the answer's, with the version the voices file gives. */
export function drillAudio(
  id: string,
  part: "q" | "a",
  version: number | undefined,
): string {
  return `/assets/theory-drill/sounds/${id}-${part}.mp3${version ? `?v=${version}` : ""}`;
}
