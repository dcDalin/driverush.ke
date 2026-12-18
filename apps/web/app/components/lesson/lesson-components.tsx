/**
 * What a lesson's MDX tags render as: the frame, every block in
 * `BLOCK_TYPES` (templated kit and custom), their parts, the inline pieces,
 * and the Markdown inside blocks in the lesson's type. A tag a lesson uses
 * must be here; `lessons-check.test.ts` holds the two lists together.
 */
import type * as React from "react";

import { Careful, Rule, Tip } from "./kit/callouts";
import { Choice, Option } from "./kit/choice";
import { Estimate } from "./kit/estimate";
import { ExaminerAsks } from "./kit/examiner-asks";
import { Blank, Chip } from "./kit/fill-blank-parts";
import { KeepLeft } from "./kit/keep-left";
import { Pair, Region } from "./kit/pair";
import { Read } from "./kit/read";
import { Card, Reveal } from "./kit/reveal";
import { Btn, Mark, No, Num, Plain, Stress } from "./kit/rich";
import { Item, Sort } from "./kit/sort";
import { Spot } from "./kit/spot";
import { Step } from "./kit/step";
import { Key, Teach } from "./kit/teach";
import { Peek, Term } from "./kit/term";
import { TrueFalse } from "./kit/true-false";
import { TypeIn } from "./kit/type-in";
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
  FillBlank: LAZY_PIECES.FillBlank,
  Sort,
  Order: LAZY_PIECES.Order,
  ExaminerAsks,
  TypeIn,
  Estimate,
  KeepLeft,
  Teach,
  // One block, two names: the board's lanes, drawn and driven.
  BoardLanes: LAZY_PIECES.LaneRoutes,
  LaneRoutes: LAZY_PIECES.LaneRoutes,
  Swipe: LAZY_PIECES.Swipe,
  Match: LAZY_PIECES.Match,
  FocusQuiz: LAZY_PIECES.FocusQuiz,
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
  BoardFind: LAZY_PIECES.BoardFind,
  RoutePlan: LAZY_PIECES.RoutePlan,
  RouteWatch: LAZY_PIECES.RouteWatch,
  CabinTour: LAZY_PIECES.CabinTour,
  CabinFind: LAZY_PIECES.CabinFind,
  ListenPick: LAZY_PIECES.ListenPick,
  NameIt: LAZY_PIECES.NameIt,
  SignSprint: LAZY_PIECES.SignSprint,
  TurnSign: LAZY_PIECES.TurnSign,
} as const;

// The Markdown's own look is `.lesson-prose` (`lesson-type.css`): spacing,
// list markers, strong and em. Headings take the lesson's serif. Its
// paragraphs, lists and bold are the lesson's own, with no size or colour
// of their own: they take the block's (`.lt-prompt`, `.lt-body`), never the
// blog's (`brand/mdx-components.tsx`, 17px and grey, which hid the lesson
// scale until 2026-12-04). Bold is a highlighter stroke (`.lt-mark`).
const markdown = {
  p: (props: React.ComponentProps<"p">) => <p {...props} />,
  ul: (props: React.ComponentProps<"ul">) => <ul {...props} />,
  ol: (props: React.ComponentProps<"ol">) => <ol {...props} />,
  li: (props: React.ComponentProps<"li">) => <li {...props} />,
  em: (props: React.ComponentProps<"em">) => <em {...props} />,
  strong: ({ children }: React.ComponentProps<"strong">) => (
    <Mark>{children}</Mark>
  ),
  h1: ({ children, ...props }: React.ComponentProps<"h1">) => (
    <h2 className="lt-heading m-0 mb-1" {...props}>
      {children}
    </h2>
  ),
  h2: ({ children, ...props }: React.ComponentProps<"h2">) => (
    <h2 className="lt-heading m-0 mb-1" {...props}>
      {children}
    </h2>
  ),
  h3: ({ children, ...props }: React.ComponentProps<"h3">) => (
    <h3 {...props}>{children}</h3>
  ),
  a: ({ children, ...props }: React.ComponentProps<"a">) => (
    <a target="_blank" rel="noreferrer" {...props}>
      {children}
    </a>
  ),
  blockquote: ({ children }: React.ComponentProps<"blockquote">) => (
    <Rule>{children}</Rule>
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
  Pair,
  Region,
  Key,
  SignArt: LAZY_PIECES.SignArt,
  LightArt: LAZY_PIECES.LightArt,
  LineArt: LAZY_PIECES.LineArt,
  Rule,
  Tip,
  Careful,
  Term,
  Peek,
  No,
  Stress,
  Num,
  Plain,
  Btn,
  BoardLook: LAZY_PIECES.BoardLook,
};
