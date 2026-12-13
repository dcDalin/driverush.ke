/**
 * Every block a lesson may use, as plain data: the MDX build
 * (`remark-lesson-blocks.ts`), `npm run lessons:check` and the player all read
 * this list, so it holds no React. The components themselves are mapped in
 * `app/components/lesson/lesson-components.tsx`.
 *
 * - `kit` blocks are the templated ones (Gonasi's interaction model, one look
 *   per kind); `custom` blocks are free React written for a lesson.
 * - `scored` blocks ask a question and report 0 to 100; the rest complete
 *   when the learner has done what they ask (read, flipped, explored).
 * - `weight` sizes the block's segment in the progress bar (1 to 10).
 * - `parts` are the child tags the block reads (an option, a card); the MDX
 *   build lifts them out of the paragraph Markdown would put them in.
 * - `required` are the attributes the block cannot work without.
 * - `selfRated` blocks are marked by the learner ("I had it"): a miss still
 *   goes to review and Mistakes, but they never count toward stars, and a
 *   road test may not ask one.
 */
export type BlockKind = "kit" | "custom";

export type BlockType = {
  kind: BlockKind;
  scored: boolean;
  weight: number;
  parts?: readonly string[];
  required?: readonly string[];
  selfRated?: boolean;
};

export const BLOCK_TYPES = {
  Read: { kind: "kit", scored: false, weight: 1 },
  Teach: {
    kind: "kit",
    scored: false,
    weight: 2,
    parts: ["Key"],
    required: ["title"],
  },
  WorkedExample: {
    kind: "custom",
    scored: false,
    weight: 3,
    parts: ["Step"],
  },
  Reveal: { kind: "kit", scored: false, weight: 2, parts: ["Card"] },
  Choice: {
    kind: "kit",
    scored: true,
    weight: 3,
    parts: ["Option"],
    required: ["why"],
  },
  TrueFalse: {
    kind: "kit",
    scored: true,
    weight: 2,
    required: ["answer", "why"],
  },
  FillBlank: {
    kind: "kit",
    scored: true,
    weight: 3,
    parts: ["Chip"],
    required: ["why"],
  },
  Sort: {
    kind: "kit",
    scored: true,
    weight: 4,
    parts: ["Item"],
    required: ["bins", "why"],
  },
  Order: {
    kind: "kit",
    scored: true,
    weight: 4,
    parts: ["Step"],
    required: ["why"],
  },
  JunctionScene: {
    kind: "custom",
    scored: true,
    weight: 5,
    parts: ["Option"],
    required: ["sign"],
  },
  StoppingDistanceLab: { kind: "custom", scored: true, weight: 5 },
  SetLights: {
    kind: "kit",
    scored: true,
    weight: 3,
    required: ["answer", "why"],
  },
  TrafficLights: { kind: "custom", scored: true, weight: 5 },
  FollowingGapLab: { kind: "custom", scored: true, weight: 5 },
  Hotspot: {
    kind: "kit",
    scored: true,
    weight: 3,
    parts: ["Spot"],
    required: ["scene", "why"],
  },
  DeadLights: { kind: "custom", scored: true, weight: 5, parts: ["Option"] },
  OvertakeScene: {
    kind: "custom",
    scored: true,
    weight: 5,
    parts: ["Option"],
  },
  CrossingScene: {
    kind: "custom",
    scored: true,
    weight: 4,
    parts: ["Option"],
  },
  BoardLanes: {
    kind: "kit",
    scored: true,
    weight: 4,
    required: ["lanes", "lane", "why"],
  },
  ExaminerAsks: {
    kind: "kit",
    scored: true,
    selfRated: true,
    weight: 2,
    required: ["answer", "why"],
  },
  PredictScene: {
    kind: "custom",
    scored: true,
    weight: 5,
    parts: ["Option"],
    required: ["scene"],
  },
  HazardTap: {
    kind: "custom",
    scored: true,
    weight: 5,
    required: ["scene", "why"],
  },
  TriangleLab: {
    kind: "custom",
    scored: true,
    weight: 4,
    required: ["why"],
  },
  CprRhythm: {
    kind: "custom",
    scored: true,
    weight: 4,
    required: ["why"],
  },
  MirrorView: {
    kind: "custom",
    scored: true,
    weight: 3,
    required: ["at", "why"],
  },
  HeadlightReach: {
    kind: "custom",
    scored: true,
    weight: 4,
  },
  Swipe: {
    kind: "kit",
    scored: true,
    weight: 4,
    parts: ["Item"],
    required: ["left", "right", "why"],
  },
  TypeIn: {
    kind: "kit",
    scored: true,
    weight: 3,
    required: ["answer", "why"],
  },
  Match: {
    kind: "kit",
    scored: true,
    weight: 4,
    parts: ["Pair"],
    required: ["why"],
  },
  FocusQuiz: {
    kind: "kit",
    scored: false,
    weight: 3,
    parts: ["Region"],
    required: ["image"],
  },
  Estimate: {
    kind: "kit",
    scored: true,
    weight: 3,
    required: ["min", "max", "answer", "tolerance", "why"],
  },
  /** `<BoardLanes>` animated; the same block, by either name. */
  LaneRoutes: {
    kind: "kit",
    scored: true,
    weight: 4,
    required: ["lanes", "lane", "why"],
  },
  KeepLeft: { kind: "kit", scored: false, weight: 2 },
  // The Model Town Board, flat (owner, 2026-12-04: the board course's
  // lessons; `app/components/lesson/board/`).
  /** Tap one painted thing on the board among numbered pins. */
  BoardFind: {
    kind: "custom",
    scored: true,
    weight: 3,
    required: ["feature", "among", "why"],
  },
  /** Plan a route move by move; judged as a drive is (`board-plan.ts`). */
  RoutePlan: {
    kind: "custom",
    scored: true,
    weight: 5,
    required: ["demo", "why"],
  },
  /** A route driven a step at a time, each step's why: a worked example. */
  RouteWatch: {
    kind: "custom",
    scored: false,
    weight: 3,
    required: ["demo"],
  },
  // The car's cabin in 3D (chapter 5, `app/components/lesson/cabin/`).
  /** Tap each part of the cabin to see it work and read its job. */
  CabinTour: {
    kind: "custom",
    scored: false,
    weight: 3,
    required: ["parts"],
  },
  /** Tap one part of the cabin among numbered pins. */
  CabinFind: {
    kind: "custom",
    scored: true,
    weight: 3,
    required: ["part", "among", "why"],
  },
  // Signs that talk (owner, 2026-12-12): every chart sign has its name as
  // a clip (`npm run signs:voices`), played through `kit/sign-voice.ts`.
  /** Hear a sign's name, pick its picture among three or four. */
  ListenPick: {
    kind: "kit",
    scored: true,
    weight: 3,
    required: ["sign", "from", "why"],
  },
  /** A deck of signs: name each in your head, then it turns and is said. */
  NameIt: { kind: "kit", scored: false, weight: 3, required: ["signs"] },
  /** A lesson's closer: names against the clock, a streak, a best. */
  SignSprint: { kind: "kit", scored: false, weight: 3 },
  /** The real sign in 3D (the 3D trainer's model), turned with a finger. */
  TurnSign: { kind: "kit", scored: false, weight: 2, required: ["slug"] },
} as const satisfies Record<string, BlockType>;

export type BlockName = keyof typeof BLOCK_TYPES;

/** Whether the learner marks this block themselves (`selfRated`). */
export function isSelfRated(name: BlockName | undefined): boolean {
  // An older lesson chunk (a cached build) may not name its type.
  const type: BlockType | undefined = name ? BLOCK_TYPES[name] : undefined;
  return type?.selfRated === true;
}

export function isBlockName(name: string): name is BlockName {
  return Object.hasOwn(BLOCK_TYPES, name);
}

/** Every child tag some block reads, so the build knows what to lift. */
export const BLOCK_PARTS: ReadonlySet<string> = new Set(
  Object.values(BLOCK_TYPES).flatMap((t: BlockType) => t.parts ?? []),
);

/** Inline pieces a lesson may use anywhere inside a block (not blocks). */
export const INLINE_TAGS: ReadonlySet<string> = new Set([
  "SignArt",
  "LightArt",
  "LineArt",
  "Rule",
  "Tip",
  "Careful",
  // Emphasis an author can set by hand (`kit/rich.tsx`).
  "No",
  "Stress",
  "Num",
  "Plain",
  "Btn",
  "Term",
  "Peek",
  /** A part of the Model Town Board, drawn flat with its features lit. */
  "BoardLook",
]);

/** Every tag a lesson may write: blocks, their parts, inline pieces. */
export const KNOWN_TAGS: ReadonlySet<string> = new Set([
  ...Object.keys(BLOCK_TYPES),
  ...BLOCK_PARTS,
  ...INLINE_TAGS,
  "Blank",
]);

/** One block of a lesson, as the build writes it into the lesson module. */
export type BlockInfo = {
  id: string;
  type: BlockName;
  scored: boolean;
  weight: number;
  /** The hash of the block's own source: a change makes a new revision. */
  hash: string;
  /** The skills a scored block tests (`app/content/theory/skills.ts`). */
  skills: string[];
};
