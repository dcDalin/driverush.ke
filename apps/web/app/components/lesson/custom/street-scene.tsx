/**
 * Street scenes on the scenes' stage (`iso-stage.tsx`): a scene written as
 * data (`app/lib/lesson/street/scenes.ts`), played by the physics, and two
 * blocks that play them.
 *
 * - `<PredictScene scene>`: the story plays to its freeze and holds; the
 *   learner predicts what happens next, or (options with `outcome`) picks
 *   what to do; then the scene plays on from the held picture. `predict`
 *   makes it a guess.
 * - `<HazardTap scene>`: Start plays the tap clip (`tapRun`: a calm
 *   lead-in, your car not braking); the learner taps "Hazard" once, when
 *   they would slow down. The first tap is judged; then the story plays,
 *   braking and all, with the hazard marked and everyone in view.
 *
 * Every run is played live on the stage (`LiveRun`): what it shows (a
 * crash, a near miss) is known when it happens, and the verdict waits for
 * it.
 */
import "./scenes.css";

import { Button } from "@workspace/ui/components/ui/button";
import * as React from "react";

import { sceneByName } from "~/lib/lesson/street/scenes";
import {
  predictScene,
  streetPlan,
  type StreetScene,
  tapRun,
  tapScore,
  type TapVerdict,
} from "~/lib/lesson/street/street";
import { stillsFor } from "~/lib/lesson/world/stills";

import { glideTo } from "../glide";
import { useWatchGate } from "../kit/answer-gate";
import { Prompt, promptOf } from "../kit/parts";
import { type QuestionState, useQuestion } from "../kit/use-question";
import { useBlock } from "../lesson-runtime";
import { SceneFlag } from "../world3d/scene-flag";
import {
  type StreetPlay,
  StreetStage as StreetStage3D,
} from "../world3d/street-world";
import { useLiveRun } from "../world3d/use-run";
import { SceneChoice, type ScenePlay } from "./scene-choice";

/** The lazy loader waits on nothing: each scene loads its own models. */
export const PICTURES: readonly string[] = [];

/** A scene's stage, with the run's words over it once they are due. */
export function StreetStage(
  props: Omit<React.ComponentProps<typeof StreetStage3D>, "flagSlot">,
) {
  return (
    <StreetStage3D
      {...props}
      flagSlot={(flag) => <SceneFlag delay={flag.delay}>{flag.text}</SceneFlag>}
    />
  );
}

export type { StreetPlay };

/** A scene's own name, from a led-in run's (`name:predict`). */
const sceneOf = (name: string) => name.split(":")[0]!;

function useScene(name: string): StreetScene {
  const scene = sceneByName(name);
  if (!scene) throw new Error(`No street scene "${name}"`);
  return scene;
}

/** Who to mark: the scene's marked actors. */
const markedOf = (scene: StreetScene) =>
  scene.actors.filter((a) => a.mark).map((a) => a.id);

// ---- <PredictScene> ---------------------------------------------------------

/** The play standing for "the story goes on" (an option with no `outcome`). */
const STORY = "__story";

export function PredictScene({
  scene: name,
  predict,
  why,
  children,
}: {
  id: string;
  scene: string;
  predict?: boolean;
  why?: string;
  children?: React.ReactNode;
}) {
  const written = useScene(name);
  // Led in: calm motion before the freeze, never a picture that stops as
  // it starts (`predictScene`).
  const led = predictScene(name, written);
  const scene = led.scene;
  return (
    <SceneChoice<string>
      predict={predict}
      why={why}
      fallbackOutcome={STORY}
      scene={(play) => (
        <PredictStage name={led.name} scene={scene} play={play} />
      )}
      live
    >
      {children}
    </SceneChoice>
  );
}

function PredictStage({
  name,
  scene,
  play,
}: {
  name: string;
  scene: StreetScene;
  play: ScenePlay<string>;
}) {
  const block = useBlock();
  const freeze = scene.freeze ?? 0;
  // Deciding: the story up to the freeze, held there. It waits for Watch,
  // so the words are read first; it can be watched again before answering.
  const [watched, setWatched] = React.useState(0);
  const [playing, setPlaying] = React.useState(false);
  const lead = useLiveRun(`${name}:lead`, () =>
    streetPlan(scene, null, { until: freeze, quiet: true }),
  )!;
  const outcome =
    play.outcome === null ? null : play.outcome === STORY ? "" : play.outcome;
  const answer = useLiveRun(`${name}:${outcome ?? "-"}`, () =>
    outcome === null ? null : streetPlan(scene, outcome || null),
  );
  // Played to the freeze (the physics plays it on the scene's own clock,
  // which waits while the scene loads): only then has it been watched. The
  // take it was asked on has ended, not an older one.
  const [askedOn, setAskedOn] = React.useState(-1);
  const watchedToFreeze = lead.done && lead.take > askedOn;
  React.useEffect(() => {
    if (playing && watchedToFreeze) setPlaying(false);
  }, [playing, watchedToFreeze]);
  // One stage for the whole block (watch, decide, the answer), so the
  // scene never reloads between them: only what it plays changes.
  const deciding = play.outcome === null;
  // The answers wait until the scene has been watched to its freeze.
  useWatchGate(
    !deciding || block.settled || block.preview || (watched > 0 && !playing),
  );
  const waiting = deciding && !block.preview && watched === 0;
  const watch = () => {
    setAskedOn(lead.take);
    setWatched((n) => n + 1);
    setPlaying(true);
  };
  return (
    <div className="relative">
      <StreetStage
        scene={scene}
        play={
          deciding || !answer
            ? {
                run: lead,
                key: `lead-${play.run}-${watched}`,
                quiet: true,
                paused: waiting,
                finished: block.preview,
              }
            : {
                run: answer,
                key: `${play.outcome}-${play.run}`,
                outcome: outcome || null,
                startAt: freeze,
                // Again: the whole story, so the clue is seen too.
                loopFrom: 0,
                finished: play.finished,
                marked: markedOf(scene),
              }
        }
        stills={
          deciding
            ? stillsFor(sceneOf(name), "freeze")
            : stillsFor(
                sceneOf(name),
                play.outcome === STORY ? "end" : `end-${play.outcome}`,
              )
        }
        // Captions only on the answer: before it, they would tell.
        teach={!deciding}
        // First watch the road; while it plays, just watch; then decide.
        cue={
          !deciding
            ? undefined
            : waiting
              ? {
                  text: "Tap Watch, then decide what happens",
                  watch: scene.teach?.watch,
                }
              : playing
                ? null
                : undefined
        }
      />
      {waiting ? (
        <Button
          size="lg"
          onClick={watch}
          className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 shadow-md"
        >
          Watch
        </Button>
      ) : deciding && !playing && !block.preview ? (
        <Button
          size="sm"
          variant="paper"
          onClick={watch}
          className="absolute top-2 left-2 shadow-sm"
        >
          Watch again
        </Button>
      ) : null}
    </div>
  );
}

// ---- <HazardTap> ------------------------------------------------------------

type Taps = { taps: number[] };

export function HazardTap({
  scene: name,
  why,
  children,
}: {
  id: string;
  scene: string;
  why?: string;
  children?: React.ReactNode;
}) {
  const scene = useScene(name);
  const block = useBlock();
  if (!scene.hazard) {
    throw new Error(`Street scene "${name}" has no hazard window`);
  }
  // Tapped on: the lead-in, your car not braking. Watched after: the story.
  const clip = tapRun(name, scene);
  const clipRun = useLiveRun(`${name}:tap`, () => clip.plan)!;
  const story = useLiveRun(`${name}:story`, () => streetPlan(scene, null))!;
  const hazard = clip.window;
  const [playing, setPlaying] = React.useState<"ready" | "playing" | "done">(
    "ready",
  );
  const [taps, setTaps] = React.useState<number[]>([]);
  const [attempt, setAttempt] = React.useState(0);
  const clock = React.useRef<() => number>(() => 0);
  const q = useQuestion<Taps>({
    block,
    why,
    ready: (a) => a !== null && playing === "done",
    judge: (a) => {
      const r = tapScore(a.taps, hazard);
      return { right: r.score > 0, message: tapSaid(r) };
    },
    // Show me names the clue: the lesson's reason, not just "Here it is".
    reveal: why,
    score: (misses) => {
      const r = tapScore(taps, hazard);
      return misses === 0 ? r.score : Math.round(r.score / 2);
    },
    choices: 3,
  });
  const restored = block.savedState as QuestionState<Taps> | undefined;

  // Each play is answered once, when it ends; Try again plays afresh.
  const answered = React.useRef(-1);
  React.useEffect(() => {
    if (playing === "done" && answered.current !== attempt) {
      answered.current = attempt;
      q.setAnswer({ taps });
    }
  });

  // The clip ends where its run says (just before anything is hit, or a
  // moment after the window), once the picture is there: the take started
  // by this Start, not an older one.
  const [startedOn, setStartedOn] = React.useState(-1);
  const clipEnd = clipRun.take > startedOn ? clipRun.moment : null;
  React.useEffect(() => {
    if (playing !== "playing" || clipEnd === null) return;
    const ms = Math.max(0, (clipEnd - clock.current()) * 1000) + 150;
    const id = window.setTimeout(() => setPlaying("done"), ms);
    return () => window.clearTimeout(id);
  }, [playing, clipEnd]);

  // Start sits under the words, so on a short phone the scene above can be
  // half off the screen: it is brought into view whole, as it is what the
  // learner taps while the clip plays.
  const stage = React.useRef<HTMLDivElement>(null);
  const start = () => {
    glideTo(stage.current, "reveal");
    setTaps([]);
    setStartedOn(clipRun.take);
    setAttempt((n) => n + 1);
    setPlaying("playing");
  };
  const tap = () => {
    if (playing !== "playing") return;
    setTaps((t) => [...t, Math.round(clock.current() * 100) / 100]);
  };

  // Try again (the answer cleared after one was given): back to Start.
  const hadAnswer = React.useRef(false);
  React.useEffect(() => {
    if (q.answer !== null) hadAnswer.current = true;
    else if (hadAnswer.current && q.phase === "answering") {
      hadAnswer.current = false;
      setPlaying("ready");
    }
  }, [q.answer, q.phase]);

  const judged =
    q.phase === "right" || q.phase === "wrong" || q.phase === "revealed";
  const shownTaps = judged
    ? (q.answer?.taps ?? restored?.answer?.taps ?? taps)
    : taps;
  const prompt = promptOf(children, []);
  // Judged (or passed): what really happens, everyone in view.
  const after = judged || (block.settled && playing === "ready");

  return (
    <div className="flex flex-col gap-4">
      <div ref={stage} className="relative">
        <StreetStage
          scene={after ? scene : clip.scene}
          stills={
            after ? stillsFor(name, "end") : stillsFor(name, "start", "tap")
          }
          play={
            after
              ? {
                  run: story,
                  key: `story-${attempt}`,
                  finished: block.settled && !judged,
                  marked: [scene.hazard.actor],
                  reveal: true,
                }
              : {
                  run: clipRun,
                  key: `tap-${attempt}`,
                  paused: playing !== "playing",
                  quiet: true,
                  sightFrom: clip.lead,
                }
          }
          onClock={(now) => {
            clock.current = now;
          }}
          done={after && block.active && judged}
          teach={after}
          cue={
            after
              ? null
              : playing === "ready"
                ? {
                    text: "Tap Start, then watch the road",
                    point: "down",
                  }
                : playing === "playing"
                  ? { text: "Tap the moment you would slow down" }
                  : null
          }
        />
        {playing === "playing" ? (
          <button
            type="button"
            onPointerDown={tap}
            className="absolute inset-0 cursor-pointer"
            aria-label="Hazard: tap when you would slow down"
          />
        ) : null}
      </div>
      <Prompt>{prompt}</Prompt>
      <TapStrip
        seconds={clip.seconds}
        window={judged ? hazard : null}
        taps={shownTaps}
      />
      {playing === "ready" && !judged ? (
        <Button size="lg" onClick={start} className="self-start">
          {attempt === 0 ? "Start" : "Watch again"}
        </Button>
      ) : playing === "playing" ? (
        <Button size="lg" variant="rush" onPointerDown={tap}>
          Hazard!
        </Button>
      ) : null}
    </div>
  );
}

/** What a tap run's verdict says. */
function tapSaid(r: TapVerdict): string {
  switch (r.kind) {
    case "spam":
      return "Three taps in two seconds is tapping to catch it, and scores nothing. Tap once, when you would slow down.";
    case "none":
      return "No tap. Watch for the first sign something could step, roll or pull into your path.";
    case "early":
      return "Too early: nothing was happening yet. Tap when it first could become a hazard, not before.";
    case "late":
      return "Too late: by then slowing down would not have helped.";
    case "hit":
      if (r.early) {
        return r.score >= 60
          ? "You saw the clue early, then slowed in time. That is the skill."
          : "You saw the clue early, but slowed late. Slow down as soon as it could become a hazard.";
      }
      return r.score >= 80
        ? "Early, as soon as it showed. That is the time to slow down."
        : r.score >= 60
          ? "In time. A moment sooner is better still."
          : "Just in time, but late: try to see it coming sooner.";
  }
}

/** The run as a strip: where each tap fell, and (once judged) the window. */
function TapStrip({
  seconds,
  window,
  taps,
}: {
  seconds: number;
  window: { from: number; to: number } | null;
  taps: readonly number[];
}) {
  const at = (t: number) =>
    `${Math.max(0, Math.min(100, (t / seconds) * 100))}%`;
  return (
    <div
      className="relative h-3 rounded-full bg-muted"
      role="img"
      aria-label={
        window
          ? `The hazard window ran from ${window.from} to ${window.to} seconds. You tapped at ${taps.join(", ") || "no time"}.`
          : `${taps.length} taps so far.`
      }
    >
      {window ? (
        <span
          className="absolute inset-y-0 rounded-full bg-state-done-soft"
          style={{
            left: at(window.from),
            width: `calc(${at(window.to)} - ${at(window.from)})`,
          }}
        />
      ) : null}
      {taps.map((t, i) => (
        <span
          key={i}
          className="absolute top-1/2 size-3 -translate-x-1/2 -translate-y-1/2 rounded-full bg-foreground"
          style={{ left: at(t) }}
        />
      ))}
    </div>
  );
}
