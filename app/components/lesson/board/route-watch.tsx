/**
 * `<RouteWatch demo="straight-over">From the bottom, straight on.</RouteWatch>`:
 * a worked example on the real 3D table. The game's playback car drives the
 * route the rules pick (`route-demos.ts`), one step at a time, the camera
 * following it: each "Next step" drives the next part and says what the
 * driver does there and why, in the board trainer's own words (`network.ts`
 * steps). Not scored; done when the car is home. It takes the place of the
 * board's "watch" levels.
 */
import * as React from "react";

import {
  beside,
  chase,
  direct,
  hero,
  lead,
  roundabout,
  type Shot,
  showcase,
} from "~/lib/board/director";
import { type Maneuver, type Route, type RouteStep } from "~/lib/board/network";
import { demoRoute, routeDemoById } from "~/lib/board/route-demos";
import { cam, redraw, useStage } from "~/lib/board/stage";

import { feel } from "../feel";
import { Prompt } from "../kit/parts";
import { useBlock } from "../lesson-runtime";
import { BoardSlot, boxAround, padBox } from "./board-frame";
import { useBoardSlot } from "./board-stage-host";

/** The car stands a little way onto the board, as a drive starts. */
const START_IN = 6;
/** Twice the game's playback speed: a step is a few seconds on a phone. */
const RATE = 2;
/** How much of the table the following camera shows, metres across. */
const FOLLOW_SPAN = 40;

/**
 * The steps worth a stop: holding a lane into the roundabout and going
 * round in it are said together, so every stop is a thing the driver does.
 */
export function watchSteps(route: Route): RouteStep[] {
  const steps: RouteStep[] = [];
  for (const step of route.steps) {
    const last = steps.at(-1);
    if (last && step.maneuver === "ring" && last.maneuver === "hold_lane") {
      steps[steps.length - 1] = { ...last, to: step.to };
      continue;
    }
    steps.push(step);
  }
  return steps;
}

/**
 * How each kind of step is filmed: the road from high behind, the
 * roundabout from over it as the car goes round, the way out from ahead,
 * a turn or a U-turn from beside, a bay from behind.
 */
export function shotFor(maneuver: Maneuver): Shot {
  switch (maneuver) {
    case "hold_lane":
    case "ring":
      return roundabout(0.16);
    case "exit":
      return lead();
    case "turn_left":
    case "turn_right":
    case "u_turn":
      return beside();
    default:
      return chase();
  }
}

/** Where the car stands with `shown` steps driven, metres along the route. */
const standAt = (steps: readonly RouteStep[], shown: number) =>
  shown === 0
    ? Math.min(START_IN, steps[0]?.to ?? 0)
    : (steps[shown - 1]?.to ?? 0);

export function RouteWatch({
  demo,
  children,
}: {
  id: string;
  demo: string;
  children?: React.ReactNode;
}) {
  const block = useBlock();
  const route = React.useMemo(() => {
    const found = routeDemoById(demo);
    return found ? demoRoute(found) : null;
  }, [demo]);
  const steps = React.useMemo(() => (route ? watchSteps(route) : []), [route]);
  const [shown, setShown] = React.useState<number>(
    () => (block.savedState as number | undefined) ?? 0,
  );
  const count = block.settled || block.preview ? steps.length : shown;
  const { active, result, complete, setFooter, save, sound } = block;

  // On screen: the car stands where the learner had got to, paused, the
  // green box glowing where it is going. The first car of the lesson is
  // turned round slowly first: the school's paint, read from every side.
  const { slot, holds } = useBoardSlot(({ painted, once }) => {
    if (!route) return;
    const stage = useStage.getState();
    stage.watch(route, { from: standAt(steps, count) });
    stage.setRate(RATE);
    // Closer than the game's playback: a lesson's view is small.
    cam.span = FOLLOW_SPAN;
    useStage.setState({ playing: false });
    const end = route.points.at(-1);
    if (end) stage.show([], padBox(boxAround([end]), 4));
    redraw();
    if (!painted) return;
    const now = count > 0 ? steps[count - 1] : undefined;
    direct(
      once("showcase") ? showcase(null) : now ? shotFor(now.maneuver) : null,
    );
  });

  const next = React.useCallback(() => {
    if (!route) return;
    setShown((n) => {
      const after = Math.min(steps.length, n + 1);
      save(after);
      // Drive on to the end of the step: pause where the next one starts,
      // filmed as that kind of step is.
      if (holds()) {
        const step = steps[after - 1];
        const end = step?.to ?? route.length;
        const pause = route.steps.findIndex((s) => s.from >= end - 0.5);
        useStage.setState({
          playing: true,
          ended: false,
          pauseAt: pause >= 0 ? pause : null,
        });
        direct(step ? shotFor(step.maneuver) : null);
        redraw();
      }
      return after;
    });
    feel("tap", sound);
  }, [route, steps, save, sound, holds]);

  // Home: the car in the green box, filmed low from in front.
  React.useEffect(
    () =>
      useStage.subscribe((s, before) => {
        if (s.ended && !before.ended && holds()) direct(hero());
      }),
    [holds],
  );

  React.useEffect(() => {
    if (!active || result) return;
    if (steps.length === 0 || shown >= steps.length) {
      complete({ score: 100, tries: 0, revealed: false });
      return;
    }
    setFooter({
      tone: "neutral",
      primary: {
        label: shown === 0 ? "Start" : "Next step",
        onClick: next,
      },
    });
  }, [active, result, shown, steps.length, complete, setFooter, next]);

  if (!route) return null;
  const step = count > 0 ? steps[count - 1] : undefined;

  return (
    <div className="lt-gap flex flex-col">
      <Prompt>{children}</Prompt>
      <BoardSlot
        slotRef={slot}
        label={`The model town board, a car driving the way to the green box.${step ? ` Now: ${step.title}.` : ""}`}
      />
      <div className="board-caption flex flex-col gap-0.5" aria-live="polite">
        {step ? (
          <>
            <p className="lt-small m-0 font-semibold text-ink">
              <span className="text-ink-2 tabular-nums">
                {count}/{steps.length}{" "}
              </span>
              {step.title}
            </p>
            <p className="lt-small m-0 text-ink-2">{step.why}</p>
          </>
        ) : (
          <p className="lt-small m-0 text-ink-2">
            Tap Start to drive it a step at a time.
          </p>
        )}
      </div>
    </div>
  );
}
