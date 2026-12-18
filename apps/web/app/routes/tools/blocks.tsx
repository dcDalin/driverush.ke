/**
 * `/tools/blocks`: every newer lesson block, each with sample content,
 * played in the lesson's own runtime (its frame, its buttons and feedback
 * under it), one small lesson per block so each can be played at once.
 * For looking at a block on a phone before a lesson uses it, and for
 * photographing it. Open wherever the tools are (not in production).
 *
 *   ?only=<Tag>   just that block (Swipe, Sort, Order, FillBlank, TrueFalse, TypeIn, Match, FocusQuiz,
 *                 Estimate, LaneRoutes, KeepLeft, CabinTour, CabinFind, ListenPick, NameIt, TurnSign,
 *                 SignSprint), or one sample by its id (cabin-drill, cabin-dashboard)
 *   &answered=1   the block shown answered (as the authoring preview does)
 *   &sound=1      the lesson's sound on (the talking sign blocks speak)
 */
import "~/components/lesson/lesson-type.css";

import { Button } from "@workspace/ui/components/ui/button";
import * as React from "react";
import { useSearchParams } from "react-router";

import { LESSON_COMPONENTS } from "~/components/lesson/lesson-components";
import {
  ActionsContext,
  type BlockActionsState,
  type Footer,
  LessonContext,
  type LessonRuntime,
} from "~/components/lesson/lesson-runtime";
import { BLOCK_TYPES, type BlockName } from "~/lib/lesson/block-types";
import type { SavedLesson } from "~/lib/lesson/theory-store";

import type { Route } from "./+types/blocks";

export function meta(_: Route.MetaArgs) {
  return [
    { title: "Lesson blocks | Tools" },
    { name: "robots", content: "noindex,nofollow" },
  ];
}

const {
  LessonBlock,
  Swipe,
  Sort,
  Order,
  Step,
  FillBlank,
  Blank,
  Chip,
  TrueFalse,
  Item,
  TypeIn,
  Match,
  Pair,
  FocusQuiz,
  Region,
  Estimate,
  LaneRoutes,
  BoardLanes,
  KeepLeft,
  CabinTour,
  CabinFind,
  SignArt,
  ListenPick,
  NameIt,
  TurnSign,
  SignSprint,
} = LESSON_COMPONENTS;

type Sample = { tag: BlockName; id: string; body: React.ReactNode };

const SAMPLES: Sample[] = [
  {
    tag: "Swipe",
    id: "swipe",
    body: (
      <Swipe
        id="swipe"
        left="Legal"
        right="Not legal"
        why="Kenya keeps left: you overtake on the right, and never where a sign or a solid line says no (handbook, p. 52)."
      >
        Is it legal? Swipe each one.
        <Item
          side="left"
          because="Overtaking is done on the right, once the road ahead is clear."
        >
          Overtaking a slow lorry on its right
        </Item>
        <Item
          side="right"
          because="This sign means no overtaking until the end of its zone."
        >
          <SignArt
            slug="overtaking-of-four-wheeled-vehicles-prohibited"
            size="sm"
          />{" "}
          Overtaking past this sign
        </Item>
        <Item
          side="right"
          because="A solid white line in the middle may not be crossed."
        >
          Crossing a solid centre line to pass
        </Item>
        <Item side="left" because="Keep left unless you are overtaking.">
          Driving in the left lane on a two-way road
        </Item>
      </Swipe>
    ),
  },
  {
    tag: "Sort",
    id: "sort",
    body: (
      <Sort
        id="sort"
        bins={["Warns", "Orders", "Informs"]}
        why="Triangle: warning. Circle: giving an order. Rectangle: informing (handbook, p. 8)."
      >
        What does the shape tell you? Sort each one.
        <Item bin="Warns" because="A triangle, point up, is a warning.">
          <SignArt
            slug="bend-right"
            label="Triangle, a bend to the right"
            size="sm"
          />
        </Item>
        <Item bin="Orders" because="A circle gives an order.">
          <SignArt
            slug="speed-limit"
            label="Red ring with a number"
            size="sm"
          />
        </Item>
        <Item bin="Informs" because="A rectangle informs.">
          A rectangle with town names and arrows
        </Item>
        <Item bin="Warns" because="Point up, red rim: a warning.">
          <SignArt
            slug="cattle-crossing-ahead"
            label="Triangle with a cow"
            size="sm"
          />
        </Item>
      </Sort>
    ),
  },
  {
    tag: "Order",
    id: "order",
    body: (
      <Order
        id="order"
        why="We drive on the left, so the nearest traffic comes from your right. Look there first, and again last (handbook, p. 12)."
      >
        You have stopped at the STOP line. Put what you do next in order.
        <Step because="Look right first: the nearest traffic comes from your right.">
          Look right
        </Step>
        <Step because="After right, look left.">Look left</Step>
        <Step because="Look right once more: things change while you looked left.">
          Look right again
        </Step>
        <Step because="Go only once it is clear both ways.">
          Go when it is clear
        </Step>
      </Order>
    ),
  },
  {
    tag: "FillBlank",
    id: "fill-blank",
    body: (
      <FillBlank
        id="fill-blank"
        why="Stopping distance is the distance you travel while you react, plus the distance the brakes take to stop you (handbook, p. 30)."
      >
        Stopping distance = thinking distance + <Blank /> distance.
        <Chip correct>braking</Chip>
        <Chip because="Following distance is the gap you keep, not part of stopping.">
          following
        </Chip>
        <Chip because="Overtaking has nothing to do with how far you need to stop.">
          overtaking
        </Chip>
      </FillBlank>
    ),
  },
  {
    tag: "TrueFalse",
    id: "true-false",
    body: (
      <TrueFalse
        id="true-false"
        answer="false"
        because="You go round the island, never over it, even with the roundabout empty."
        why="The traffic island controls how vehicles move round the roundabout: keep left and go round it clockwise (handbook, p. 11)."
      >
        The roundabout is empty, so you may cut across the island to reach your
        exit sooner.
      </TrueFalse>
    ),
  },
  {
    tag: "TypeIn",
    id: "type-in",
    body: (
      <TypeIn
        id="type-in"
        answer="50"
        also="fifty"
        unit="km/h"
        why="In a built-up area the limit is 50 km/h unless a sign says otherwise (Traffic Act, s. 42)."
        hint="It is the same in every Kenyan town."
      >
        What is the speed limit in a town, unless a sign says otherwise?
      </TypeIn>
    ),
  },
  {
    tag: "Match",
    id: "match",
    body: (
      <Match
        id="match"
        why="A sign's shape and colour say what kind of sign it is (handbook, p. 20)."
      >
        Match each sign to what it tells you.
        <Pair leftSign="stop" left="Stop" right="Stop, then go when clear" />
        <Pair
          leftSign="give-way"
          left="Give way"
          right="Let the main road go first"
        />
        <Pair
          leftSign="overtaking-of-four-wheeled-vehicles-prohibited"
          left="No overtaking"
          right="Do not pass here"
        />
        <Pair left="Amber light" right="Stop unless too close to stop" />
      </Match>
    ),
  },
  {
    tag: "Estimate",
    id: "estimate",
    body: (
      <Estimate
        id="estimate"
        min={0}
        max={120}
        step={1}
        unit="m"
        answer={53}
        tolerance={6}
        why="At 80 km/h a car travels about 17 m while you react and about 36 m while it brakes on a dry road (handbook, p. 44)."
      >
        At 80 km/h on a dry road, how many metres does a car need to stop?
      </Estimate>
    ),
  },
  {
    tag: "LaneRoutes",
    id: "lane-routes",
    body: (
      <LaneRoutes
        id="lane-routes"
        lanes={4}
        lane={4}
        why="Lane 4 has four options: right (90°), back (180°), once round then left (270°), or once round then straight (360°) (handbook, p. 13)."
      >
        Which ways out may lane 4 of the four-lane road take?
      </LaneRoutes>
    ),
  },
  {
    tag: "BoardLanes",
    id: "board-lanes",
    body: (
      <BoardLanes
        id="board-lanes"
        lanes={3}
        lane={3}
        why="Lane 3 of the three-lane road has five options (handbook, p. 13)."
      >
        The same block by its old name: lane 3 of the three-lane road.
      </BoardLanes>
    ),
  },
  {
    tag: "ListenPick",
    id: "listen-pick",
    body: (
      <ListenPick
        id="listen-pick"
        sign="hospital"
        from="parking-place,bus-stop,taxi"
        why="A blue rectangle with a white H marks a hospital: drive quietly near it (handbook, p. 78)."
      >
        Which sign did you hear?
      </ListenPick>
    ),
  },
  {
    tag: "NameIt",
    id: "name-it",
    body: (
      <NameIt
        id="name-it"
        signs="way-in-sign,way-out-sign,no-exit,one-way-traffic"
      >
        Name each sign in your head before it turns.
      </NameIt>
    ),
  },
  {
    tag: "TurnSign",
    id: "turn-sign",
    body: (
      <TurnSign id="turn-sign" slug="stop">
        Turn the STOP sign round. Even from behind, its eight sides say what it
        is.
      </TurnSign>
    ),
  },
  {
    tag: "SignSprint",
    id: "sign-sprint",
    body: (
      <SignSprint id="sign-sprint" category="informatory" seconds={30}>
        Information signs, against the clock.
      </SignSprint>
    ),
  },
  {
    tag: "FocusQuiz",
    id: "focus-quiz",
    body: (
      <FocusQuiz
        id="focus-quiz"
        image="/assets/road-signs/road-signs.v2.svg"
        alt="The chart of road signs"
      >
        Name each sign in your head, then show it.
        <Region x={7.135} y={2.5} w={6.719} h={12.778} label="Bend left">
          Ease off and keep left.
        </Region>
        <Region x={7.135} y={15.926} w={6.719} h={12.778} label="Bend right" />
        <Region
          x={7.135}
          y={29.444}
          w={6.719}
          h={12.778}
          label="Successive bends to the left"
        />
      </FocusQuiz>
    ),
  },
  {
    tag: "KeepLeft",
    id: "keep-left",
    body: (
      <KeepLeft id="keep-left" mode="watch">
        Watch where each one drives.
      </KeepLeft>
    ),
  },
  {
    tag: "CabinTour",
    id: "cabin-tour",
    body: (
      <CabinTour
        id="cabin-tour"
        parts="steering-wheel indicator gear-lever handbrake clutch brake accelerator"
      >
        Here they are in a real car. Tap each control to see it work.
      </CabinTour>
    ),
  },
  {
    tag: "CabinTour",
    id: "cabin-drill",
    body: (
      <CabinTour
        id="cabin-drill"
        ordered
        parts="seat mirror-inside mirror-right mirror-left belt instruments"
      >
        Now do it in the car. Tap each part in the drill's order.
      </CabinTour>
    ),
  },
  {
    tag: "CabinTour",
    id: "cabin-dashboard",
    body: (
      <CabinTour
        id="cabin-dashboard"
        parts="temperature-gauge brake-light speedometer rev-counter fuel-gauge"
      >
        Here they are on a real dashboard. Tap each one to see what it tells
        you.
      </CabinTour>
    ),
  },
  {
    tag: "CabinFind",
    id: "cabin-find",
    body: (
      <CabinFind
        id="cabin-find"
        part="handbrake"
        among="gear-lever steering-wheel indicator"
        why="The handbrake is used to keep your vehicle stationary, especially on inclines (handbook, p. 22)."
      >
        You have stopped on a steep street and want the car to stay put. Tap the
        control that holds it there.
      </CabinFind>
    ),
  },
];

/** One block played on its own, as the only block of a small lesson. */
function Play({
  sample,
  answered,
  sound,
}: {
  sample: Sample;
  answered: boolean;
  sound: boolean;
}) {
  const type = BLOCK_TYPES[sample.tag];
  const blocks = React.useMemo(
    () => [
      {
        id: sample.id,
        type: sample.tag,
        scored: type.scored,
        weight: type.weight,
        hash: "sample",
        skills: [],
      },
    ],
    [sample, type],
  );
  const [run, setRun] = React.useState(0);
  const [saved, setSaved] = React.useState<SavedLesson | undefined>();
  const [shown, setShown] = React.useState<Footer | null>(null);
  const [feedbacks, setFeedbacks] = React.useState<Record<string, Footer>>({});
  const again = React.useCallback(() => {
    setSaved(undefined);
    setShown(null);
    setFeedbacks({});
    setRun((r) => r + 1);
  }, []);

  const lesson: LessonRuntime = React.useMemo(
    () => ({
      blocks,
      active: answered ? 1 : 0,
      saved,
      preview: answered,
      sound,
      setFooter: (_id, footer) => setShown(footer),
      complete: (id, result, feedback) => {
        const footer: Footer = {
          tone: "neutral",
          ...feedback,
          primary: { label: "Play again", onClick: again },
        };
        setSaved((s) => ({
          startedAt: s?.startedAt ?? 0,
          ...s,
          blocks: { ...s?.blocks, [id]: { ...result, hash: "sample" } },
        }));
        setFeedbacks((f) => ({ ...f, [id]: footer }));
        setShown(footer);
      },
      saveState: (id, state) =>
        setSaved((s) => ({
          startedAt: s?.startedAt ?? 0,
          blocks: s?.blocks ?? {},
          ...s,
          drafts: { ...s?.drafts, [id]: state },
        })),
    }),
    [blocks, saved, answered, again, sound],
  );
  const actions: BlockActionsState = React.useMemo(
    () => ({
      activeId: sample.id,
      shown,
      feedbacks,
      last: true,
      streak: 0,
      openWhy: () => {},
      step: {
        index: 0,
        total: 1,
        viewing: false,
        paged: false,
        back: () => {},
        forward: () => {},
      },
    }),
    [sample.id, shown, feedbacks],
  );

  return (
    <section data-sample={sample.tag} className="flex flex-col gap-2">
      <div className="flex items-center justify-between">
        <h2 className="m-0 font-display text-[13px] font-bold tracking-wide text-ink-2 uppercase">
          {sample.tag}
        </h2>
        <Button type="button" variant="quiet" size="sm" onClick={again}>
          Reset
        </Button>
      </div>
      <LessonContext value={lesson}>
        <ActionsContext value={actions}>
          <div key={run} className="flex flex-col">
            <LessonBlock id={sample.id}>{sample.body}</LessonBlock>
          </div>
        </ActionsContext>
      </LessonContext>
    </section>
  );
}

export default function BlocksTool() {
  const [params] = useSearchParams();
  const only = params.get("only");
  const answered = params.get("answered") === "1";
  const sound = params.get("sound") === "1";
  const shown = only
    ? SAMPLES.filter((s) => s.tag === only || s.id === only)
    : SAMPLES;
  // In the browser only, as a lesson plays: a card stack is mixed afresh
  // each attempt, which the server cannot know.
  const [mounted, setMounted] = React.useState(false);
  React.useEffect(() => setMounted(true), []);
  return (
    <main className="mx-auto flex min-h-dvh max-w-xl flex-col gap-10 bg-paper px-4 py-6">
      <header className="flex flex-col gap-1">
        <h1 className="lt-heading m-0">Lesson blocks</h1>
        <p className="lt-small m-0 text-ink-2">
          The newer blocks with sample content, each its own small lesson. How
          to write them: <code>docs/lessons.md</code>.
        </p>
      </header>
      {mounted
        ? shown.map((sample) => (
            <Play
              key={sample.id}
              sample={sample}
              answered={answered}
              sound={sound}
            />
          ))
        : null}
    </main>
  );
}
