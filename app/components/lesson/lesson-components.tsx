/**
 * What a lesson's MDX tags render as: the frame, every block in
 * `BLOCK_TYPES` (templated kit and custom), their parts, the inline pieces,
 * and the Markdown inside blocks in the lesson's type. A tag a lesson uses
 * must be here; `lessons-check.test.ts` holds the two lists together.
 */
import type * as React from "react";

import { BoardLanes } from "./kit/board-lanes";
import { Choice, Option } from "./kit/choice";
import { ExaminerAsks } from "./kit/examiner-asks";
import { Blank, Chip, FillBlank } from "./kit/fill-blank";
import { Order, Step } from "./kit/order";
import { Read } from "./kit/read";
import { Card, Reveal } from "./kit/reveal";
import { Item, Sort } from "./kit/sort";
import { Spot } from "./kit/spot";
import { Key, Teach } from "./kit/teach";
import { TrueFalse } from "./kit/true-false";
import { LAZY_PIECES } from "./lazy-blocks";
import { LessonBlock } from "./lesson-block";

/**
 * Each block tag, by its name in `BLOCK_TYPES`. The plain question blocks
 * are part of the player; the scenes, labs and the tap-a-picture block are
 * fetched by the lessons that use them (`lazy-blocks.tsx`).
 */
export const BLOCK_COMPONENTS = {
  Read,
  Reveal,
  Choice,
  TrueFalse,
  FillBlank,
  Sort,
  Order,
  ExaminerAsks,
  BoardLanes,
  Teach,
  WorkedExample: LAZY_PIECES.WorkedExample,
  JunctionScene: LAZY_PIECES.JunctionScene,
  StoppingDistanceLab: LAZY_PIECES.StoppingDistanceLab,
  SetLights: LAZY_PIECES.SetLights,
  TrafficLights: LAZY_PIECES.TrafficLights,
  FollowingGapLab: LAZY_PIECES.FollowingGapLab,
  Hotspot: LAZY_PIECES.Hotspot,
  DeadLights: LAZY_PIECES.DeadLights,
  OvertakeScene: LAZY_PIECES.OvertakeScene,
  CrossingScene: LAZY_PIECES.CrossingScene,
  PredictScene: LAZY_PIECES.PredictScene,
  HazardTap: LAZY_PIECES.HazardTap,
  TriangleLab: LAZY_PIECES.TriangleLab,
  CprRhythm: LAZY_PIECES.CprRhythm,
  MirrorView: LAZY_PIECES.MirrorView,
  HeadlightReach: LAZY_PIECES.HeadlightReach,
} as const;

const markdown = {
  p: (props: React.ComponentProps<"p">) => (
    <p className="m-0 [&+p]:mt-3" {...props} />
  ),
  strong: (props: React.ComponentProps<"strong">) => (
    <strong className="font-bold text-ink" {...props} />
  ),
  em: (props: React.ComponentProps<"em">) => <em {...props} />,
  ul: (props: React.ComponentProps<"ul">) => (
    <ul className="my-3 flex list-disc flex-col gap-1.5 pl-5" {...props} />
  ),
  ol: (props: React.ComponentProps<"ol">) => (
    <ol className="my-3 flex list-decimal flex-col gap-1.5 pl-5" {...props} />
  ),
  li: (props: React.ComponentProps<"li">) => <li {...props} />,
  h2: ({ children, ...props }: React.ComponentProps<"h2">) => (
    <h2
      className="m-0 mb-2 font-display text-[24px] leading-tight font-semibold"
      {...props}
    >
      {children}
    </h2>
  ),
};

export const LESSON_COMPONENTS = {
  ...markdown,
  ...BLOCK_COMPONENTS,
  LessonBlock,
  Option,
  Card,
  Chip,
  Blank,
  Item,
  Step,
  Spot,
  Key,
  SignArt: LAZY_PIECES.SignArt,
  LightArt: LAZY_PIECES.LightArt,
  LineArt: LAZY_PIECES.LineArt,
};
