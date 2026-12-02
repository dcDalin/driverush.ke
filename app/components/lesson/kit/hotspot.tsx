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
 * (data) and `hotspot-art.tsx` (drawings, on the scenes' stage). The
 * places are boxes on the stage's flat: the buttons lie on a layer turned
 * by the same camera as the ground (a CSS `matrix()`), so each lies on the
 * road where its box is, foreshortened like the paint under it.
 */
import "../custom/scenes.css";

import * as React from "react";

import { Button } from "~/components/ui/button";
import {
  hotspotScene,
  type HotspotSceneName,
} from "~/lib/lesson/hotspot-scenes";
import { boundsOf, camera, round } from "~/lib/lesson/iso";
import { pickScore } from "~/lib/lesson/score";
import { cn } from "~/lib/utils";

import { IsoStage, phoneTrim, picturesOf } from "../custom/iso-stage";
import { useFeel } from "../feel";
import { useBlock } from "../lesson-runtime";
import { WhyAnswers } from "../why";
import { HOTSPOT_ART } from "./hotspot-art";
import {
  type AnswerState,
  partsOf,
  Prompt,
  promptOf,
  useKeepRightPicks,
} from "./parts";
import { Spot } from "./spot";
import { useQuestion } from "./use-question";

const pct = (n: number, of: number) => `${(n / of) * 100}%`;

/** The slab's thickness, as `IsoStage` is given it here. */
const SLAB = 9;

/** Every scene's pictures, to fetch before a Hotspot shows. */
export const PICTURES = [
  ...new Set(
    Object.values(HOTSPOT_ART).flatMap((art) => picturesOf(art.yaw, art.uses)),
  ),
];

/**
 * Where the flat lies in the picture, as CSS for a layer the size of the
 * flat: placed at the flat's corner and turned by the ground's matrix.
 */
function planeStyle(
  width: number,
  height: number,
  yaw: number,
  top: number,
): React.CSSProperties {
  const cam = camera(yaw);
  // As `IsoStage` frames it (its slab and shadow room).
  const box = boundsOf(cam, width, height, { top, slab: SLAB + 6 });
  return {
    position: "absolute",
    left: pct(-box.x, box.w),
    top: pct(-box.y, box.h),
    width: pct(width, box.w),
    height: pct(height, box.h),
    transformOrigin: "0 0",
    transform: `matrix(${[cam.a, cam.b, cam.c, cam.d, 0, 0]
      .map((n) => round(n, 5))
      .join(", ")})`,
  };
}

export function Hotspot({
  scene: sceneName,
  why,
  predict,
  multiple,
  children,
}: {
  id: string;
  scene: string;
  why?: string;
  predict?: boolean;
  multiple?: boolean;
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

  if (!scene) return null;
  const art = HOTSPOT_ART[sceneName as HotspotSceneName];
  const Art = art.draw;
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
  const stateOf = (i: number, correct: boolean): AnswerState => {
    const isPicked = picked.includes(i);
    if (predict) return isPicked ? "picked" : "idle";
    if (q.wrongShown && isPicked && !correct) return "wrong";
    if (q.showAnswer && correct) return isPicked ? "right" : "missed";
    if (isPicked) return "picked";
    return ruled.has(i) && !correct ? "ruled" : "idle";
  };

  const named = picked.flatMap((i) => {
    const spot = spots[i];
    return spot ? [spot.props.children] : [];
  });

  const trimmed = phoneTrim({
    width: scene.width,
    height: scene.height,
    yaw: art.yaw,
    top: art.top,
    slab: SLAB,
  });

  return (
    <div className="flex flex-col gap-4">
      <Prompt>{prompt}</Prompt>
      <div className="scene-frame iso-backdrop relative overflow-hidden rounded-soft border border-line">
        {/* The picture and its tap layer are cut on a phone together, so
            the places stay on what they mark. */}
        <div
          className={cn("relative", trimmed?.className)}
          style={trimmed?.style}
        >
          <IsoStage
            width={scene.width}
            height={scene.height}
            yaw={art.yaw}
            top={art.top}
            slab={SLAB}
            label={scene.label}
            trim={0}
            exact
          >
            <Art />
          </IsoStage>
          <div
            role="group"
            aria-label="Places you can tap"
            style={planeStyle(scene.width, scene.height, art.yaw, art.top)}
          >
            {spots.map((spot, i) => {
              const box = scene.spots[spot.props.at];
              if (!box) return null;
              const state = stateOf(i, Boolean(spot.props.correct));
              return (
                <Button
                  key={spot.props.at}
                  type="button"
                  variant="ghost"
                  aria-pressed={state !== "idle" && state !== "missed"}
                  aria-label={
                    typeof spot.props.children === "string"
                      ? spot.props.children
                      : spot.props.at
                  }
                  disabled={q.locked || !block.active || state === "ruled"}
                  onClick={() => toggle(i)}
                  style={{
                    left: pct(box.x, scene.width),
                    top: pct(box.y, scene.height),
                    width: pct(box.w, scene.width),
                    height: pct(box.h, scene.height),
                  }}
                  className={cn(
                    "hotspot-spot absolute h-auto min-h-0 rounded-[10px] border-2 border-dashed border-white/85 bg-white/15 p-0 hover:bg-white/30 disabled:opacity-100",
                    state === "picked" &&
                      "border-solid border-state-now bg-state-now/35 hover:bg-state-now/35",
                    state === "right" &&
                      "dr-confirm border-solid border-success-line bg-success/40",
                    state === "wrong" &&
                      "dr-shake border-solid border-danger-line bg-danger/45",
                    state === "missed" && "border-success-line bg-success/25",
                    state === "ruled" &&
                      "border-danger-line/70 bg-danger/20 hover:bg-danger/20",
                  )}
                >
                  {state === "idle" && !q.locked ? (
                    <span className="hotspot-dot size-2.5 rounded-full bg-white" />
                  ) : null}
                </Button>
              );
            })}
          </div>
        </div>
      </div>
      <p className="m-0 min-h-6 text-[15px] leading-snug text-ink-2">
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
