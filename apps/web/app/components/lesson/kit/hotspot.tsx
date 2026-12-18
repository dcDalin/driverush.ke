/**
 * `<Hotspot>`: a picture with places to tap. The learner taps one (or
 * several, `multiple`) and checks; every wrong place carries its own
 * `because`. `predict` makes it an unscored guess before the teaching.
 *
 *     <Hotspot id="park" scene="shop-street" why="...">
 *       Tap where you may stop.
 *       <Spot at="bay" correct>In the parking bay</Spot>
 *       <Spot at="kerb" because="...">Beside the yellow kerb</Spot>
 *     </Hotspot>
 *
 * The pictures and their places are `app/lib/lesson/hotspot-scenes.ts`
 * (data) and `world3d/hotspot-3d.tsx` (each a small Kenyan street in 3D on
 * the shared stage, in the scene's own units). Each place is a patch on
 * the ground where its box is, tapped in the picture, with a real button
 * over its middle (drawn into a layer outside the canvas, so a keyboard
 * and a screen reader reach it). A phone that cannot draw 3D gets the
 * buttons as a row over the frame.
 *
 * `drag` (a question of where to put your car: which lane, where to wait at
 * a crossing, where to stop): your car can also be dragged in the picture
 * to the place (`world3d/drag-car.tsx`). Let go on a place, and it is
 * checked there, as a tap and Check would be; anywhere else, it goes back.
 * The places' buttons stay, for a keyboard and a screen reader.
 */
import "../custom/scenes.css";

import { Button } from "@workspace/ui/components/ui/button";
import { cn } from "@workspace/ui/lib/utils";
import * as React from "react";

import {
  hotspotScene,
  type HotspotSceneName,
} from "~/lib/lesson/hotspot-scenes";
import { pickScore } from "~/lib/lesson/score";

import { useFeel } from "../feel";
import { useBlock } from "../lesson-runtime";
import { WhyAnswers } from "../why";
import type { CastMember } from "../world3d/cast";
import { DragCar } from "../world3d/drag-car";
import {
  HOTSPOT_WORLDS,
  SpotAnchor,
  SpotPatch,
  type SpotState,
} from "../world3d/hotspot-3d";
import { middleOf, placeAt } from "../world3d/places";
import { RoadPaint } from "../world3d/road-paint";
import { SceneStage } from "../world3d/scene-stage";
import { canDraw3d } from "../world3d/world-canvas";
import { partsOf, Prompt, promptOf, useKeepRightPicks } from "./parts";
import { textOf } from "./rich";
import { Spot } from "./spot";
import { useQuestion } from "./use-question";

/** Nothing to fetch ahead: the 3D stage loads its own models. */
export const PICTURES: readonly string[] = [];

const STILL = { key: "still", duration: 1, finished: true } as const;

const BUTTON: Record<SpotState, string> = {
  idle: "border-dashed border-white bg-black/30 hover:bg-black/45",
  picked:
    "border-solid border-white bg-state-now hover:bg-state-now text-state-now-foreground",
  right: "dr-confirm border-solid border-white bg-success",
  wrong: "dr-shake border-solid border-white bg-danger",
  missed: "border-solid border-success-line bg-success/60",
  ruled: "border-solid border-danger-line/70 bg-danger/40 hover:bg-danger/40",
};

export function Hotspot({
  scene: sceneName,
  why,
  predict,
  multiple,
  drag,
  children,
}: {
  id: string;
  scene: string;
  why?: string;
  predict?: boolean;
  multiple?: boolean;
  /** Your car can be dragged to the place (one place only). */
  drag?: boolean;
  children?: React.ReactNode;
}) {
  const block = useBlock();
  const feel = useFeel();
  const spots = partsOf(children, Spot);
  const prompt = promptOf(children, [Spot]);
  const scene = hotspotScene(sceneName);
  const right = spots.flatMap((s, i) => (s.props.correct ? [i] : []));

  const q = useQuestion<number[]>({
    block,
    predict,
    why,
    ready: (a) => (a?.length ?? 0) > 0,
    judge: (picked) => {
      if (predict) {
        return { right: true, message: spots[picked[0] ?? 0]?.props.because };
      }
      const wrong = picked.find((i) => !spots[i]?.props.correct);
      if (wrong !== undefined) {
        return { right: false, message: spots[wrong]?.props.because };
      }
      if (picked.length < right.length) {
        return { right: false, message: "There's more than one place." };
      }
      return { right: true, message: spots[picked[0] ?? 0]?.props.because };
    },
    score: (misses) => pickScore(spots.length, misses),
    reveal: right.length > 1 ? "These are the places." : undefined,
    explore: predict ? undefined : (
      <WhyAnswers
        title="Choose any place to see why."
        answers={spots.map((s) => ({
          label: s.props.children,
          correct: Boolean(s.props.correct),
          because: s.props.because,
        }))}
      />
    ),
  });

  useKeepRightPicks(
    q,
    (i) => Boolean(spots[i]?.props.correct),
    Boolean(multiple) && !predict,
  );
  // The buttons' layer over the picture, and whether the picture draws
  // at all (decided after the first render: the server cannot tell).
  const layer = React.useRef<HTMLDivElement>(null);
  const [drawable, setDrawable] = React.useState(true);
  React.useEffect(() => setDrawable(canDraw3d()), []);
  // Your car while it is dragged (scene units), else where its place is.
  const [dragging, setDragging] = React.useState<{
    x: number;
    y: number;
  } | null>(null);

  if (!scene) return null;
  const world = HOTSPOT_WORLDS[sceneName as HotspotSceneName];
  const picked = q.answer ?? [];
  const toggle = (i: number) => {
    feel("tap");
    if (multiple) {
      q.setAnswer(
        picked.includes(i) ? picked.filter((p) => p !== i) : [...picked, i],
      );
    } else {
      q.setAnswer([i]);
    }
  };

  const ruled = new Set(q.missed.flat());
  const stateOf = (i: number, correct: boolean): SpotState => {
    const isPicked = picked.includes(i);
    if (predict) return isPicked ? "picked" : "idle";
    if (q.wrongShown && isPicked && !correct) return "wrong";
    if (q.showAnswer && correct) return isPicked ? "right" : "missed";
    if (isPicked) return "picked";
    return ruled.has(i) && !correct ? "ruled" : "idle";
  };
  const places = spots.flatMap((spot, i) => {
    const box = scene.spots[spot.props.at];
    if (!box) return [];
    const state = stateOf(i, Boolean(spot.props.correct));
    const disabled = q.locked || !block.active || state === "ruled";
    const button = (
      <Button
        type="button"
        variant="ghost"
        size="icon-sm"
        aria-pressed={state !== "idle" && state !== "missed"}
        aria-label={
          textOf(spot.props.children)
            ? textOf(spot.props.children)
            : spot.props.at
        }
        disabled={disabled}
        onClick={() => toggle(i)}
        data-nudge-target={state === "idle" ? "" : undefined}
        className={cn(
          "hotspot-spot rounded-full border-2 text-white shadow-md disabled:opacity-100",
          BUTTON[state],
        )}
      >
        {state === "idle" && !q.locked ? (
          <span className="hotspot-dot size-2.5 rounded-full bg-white" />
        ) : null}
      </Button>
    );
    return [
      {
        key: spot.props.at,
        box,
        state,
        pick: disabled ? null : () => toggle(i),
        button,
      },
    ];
  });

  // Dragging your car: it stands where the finger has it, else in the
  // place picked (a tap moves it too), else where it started.
  const you = world.cast.find((m) => m.id === "you");
  const start = you?.track[0];
  const canDrag =
    Boolean(drag) && !multiple && Boolean(start) && !q.locked && block.active;
  const pickedBox =
    drag && picked.length === 1
      ? scene.spots[spots[picked[0]!]?.props.at ?? ""]
      : undefined;
  const carAt = start
    ? dragging
      ? { ...dragging, r: start.r ?? 0 }
      : pickedBox
        ? { ...middleOf(pickedBox), r: pickedBox.facing ?? start.r ?? 0 }
        : { x: start.x, y: start.y, r: start.r ?? 0 }
    : null;
  const cast: readonly CastMember[] =
    drag && you && carAt
      ? world.cast.map((m) =>
          m.id === "you"
            ? {
                ...m,
                track: [
                  { t: 0, ...carAt },
                  { t: 1, ...carAt },
                ],
              }
            : m,
        )
      : world.cast;
  const boxes = spots.map((spot) => scene.spots[spot.props.at]);
  const drop = (at: { x: number; y: number }) => {
    setDragging(null);
    // Within a couple of metres of a place counts as in it.
    const i = placeAt(boxes, at, 2 * world.metre);
    if (i < 0) return;
    feel("tap");
    q.submit([i]);
  };

  const named = picked.flatMap((i) => {
    const spot = spots[i];
    return spot ? [spot.props.children] : [];
  });

  return (
    <div className="flex flex-col gap-4">
      <Prompt>{prompt}</Prompt>
      <SceneStage
        label={scene.label}
        metre={world.metre}
        shot={world.shot}
        ground={world.ground}
        cast={cast}
        standing={world.standing}
        playback={STILL}
        extras={() => (
          <>
            <RoadPaint strokes={world.paint} metre={world.metre} />
            <world.Extras />
            {canDrag && carAt ? (
              <DragCar
                metre={world.metre}
                at={carAt}
                heading={carAt.r}
                bounds={{
                  x0: 0,
                  x1: world.ground.width,
                  y0: 0,
                  y1: world.ground.height,
                }}
                onMove={setDragging}
                onDrop={drop}
              />
            ) : null}
            {places.map((p) => (
              <SpotPatch
                key={p.key}
                box={p.box}
                world={world}
                state={p.state}
                onPick={p.pick}
              />
            ))}
            {drawable
              ? places.map((p) => (
                  <SpotAnchor
                    key={p.key}
                    box={p.box}
                    world={world}
                    layer={layer}
                  >
                    {p.button}
                  </SpotAnchor>
                ))
              : null}
          </>
        )}
        overlay={() => (
          <div
            ref={layer}
            role="group"
            aria-label="Places you can tap"
            className="pointer-events-none absolute inset-0"
          >
            {drawable ? null : (
              <div className="pointer-events-auto absolute inset-x-0 bottom-0 flex flex-wrap justify-center gap-2 p-3">
                {places.map((p) => (
                  <React.Fragment key={p.key}>{p.button}</React.Fragment>
                ))}
              </div>
            )}
          </div>
        )}
      />
      <p className="lt-small m-0 min-h-6 leading-snug text-ink-2">
        {named.length === 0 ? (
          multiple ? (
            "Choose every place that fits."
          ) : (
            "Choose a place in the picture."
          )
        ) : (
          <>
            You picked:{" "}
            <span className="font-semibold text-ink">
              {named.map((name, i) => (
                <React.Fragment key={i}>
                  {i > 0 ? ", " : null}
                  {name}
                </React.Fragment>
              ))}
            </span>
          </>
        )}
      </p>
    </div>
  );
}
