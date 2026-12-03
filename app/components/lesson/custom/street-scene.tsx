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
 */
import "./scenes.css";

import * as React from "react";

import { Button } from "~/components/ui/button";
import { sceneByName, STREET_SCENES } from "~/lib/lesson/street/scenes";
import {
  cutAt,
  firstSeen,
  predictScene,
  STREET,
  type StreetActor,
  type StreetRun,
  streetRun,
  type StreetScene,
  tapRun,
  tapScore,
  type TapVerdict,
} from "~/lib/lesson/street/street";

import { Prompt, promptOf } from "../kit/parts";
import { type QuestionState, useQuestion } from "../kit/use-question";
import { useBlock } from "../lesson-runtime";
import type { IsoName } from "./iso-sprites.gen";
import {
  Block,
  Boda,
  IsoStage,
  picturesOf,
  preloadPictures,
  StageClip,
  Stand,
  Thing,
  Vehicle,
  Walker,
} from "./iso-stage";
import { SceneChoice, type ScenePlay } from "./scene-choice";
import {
  GRASS,
  KERB,
  PAVEMENT,
  SceneFlag,
  TAR,
  WHITE,
  YELLOW,
  Zebra,
} from "./street-art";
import { headingsOf, useTracks } from "./use-tracks";

/** The camera's turn, as the junction's and the crossing's. */
const YAW = -22.5;
const { width: W, height: H, road: ROAD } = STREET;

/** The lazy loader waits on nothing: each scene fetches its own pictures. */
export const PICTURES: readonly string[] = [];

/** The pictures one scene can show, in every run. */
function picturesFor(name: string, scene: StreetScene): string[] {
  const uses: Partial<Record<IsoName, number[]>> = {};
  const add = (n: IsoName, headings: number[]) => {
    uses[n] = [...new Set([...(uses[n] ?? []), ...headings])];
  };
  for (const p of scene.props ?? []) add(p.name, [p.heading ?? 90]);
  for (const outcome of [null, ...Object.keys(scene.outcomes ?? {})]) {
    const run = streetRun(name, scene, outcome);
    for (const actor of scene.actors) {
      const pic = pictureOf(actor);
      const track = run.tracks[actor.id];
      if (pic && track) add(pic, headingsOf(track));
    }
  }
  return picturesOf(YAW, uses);
}

/** Every picture any street scene shows, for offline (`pictures.test.ts`). */
export const OFFLINE_PICTURES: readonly string[] = [
  ...new Set(
    Object.entries(STREET_SCENES).flatMap(([name, scene]) =>
      picturesFor(name, scene),
    ),
  ),
];

function pictureOf(actor: StreetActor): IsoName | null {
  const look = actor.look;
  if ("vehicle" in look) return look.vehicle;
  if ("person" in look) return `${look.person}-walk` as IsoName;
  return null;
}

function useScenePictures(name: string, scene: StreetScene) {
  React.useEffect(() => {
    void preloadPictures(picturesFor(name, scene));
  }, [name, scene]);
}

// ---- the stage --------------------------------------------------------------

export type StreetPlay = {
  run: StreetRun;
  /** Restart whenever this changes. */
  key: string;
  /** Seconds into the run to start from. */
  startAt?: number;
  /** Show the end, without the journey. */
  finished?: boolean;
  paused?: boolean;
  /** Mark these actors (the one to watch). */
  marked?: readonly string[];
  /** Hold the flag back: the story's own words are for after the answer. */
  quiet?: boolean;
  /** Show the scene's `hidden` actors from the start (the answer's replay). */
  reveal?: boolean;
  /** Look for the hidden ones from this moment on (a clip's lead-in). */
  sightFrom?: number;
};

/**
 * The street and everything on it, for one run. `onClock` hands back a
 * function that says how far into the run the picture is (seconds).
 */
export function StreetStage({
  scene,
  play,
  onClock,
}: {
  scene: StreetScene;
  play: StreetPlay;
  onClock?: (now: () => number) => void;
}) {
  const { run } = play;
  // The ones the driver cannot see yet are not shown until they could be.
  const sightFrom = play.sightFrom ?? 0;
  const seen = React.useMemo(
    () => (play.reveal ? {} : firstSeen(scene, run, sightFrom)),
    [scene, run, play.reveal, sightFrom],
  );
  const tracks = React.useMemo(() => {
    const ids = Object.keys(seen);
    if (ids.length === 0) return run.tracks;
    const out = { ...run.tracks };
    for (const id of ids) {
      const at = seen[id]!;
      const track = run.tracks[id];
      if (track) out[id] = track.map((k) => ({ ...k, o: k.t < at ? 0 : 1 }));
    }
    return out;
  }, [run, seen]);
  const move = useTracks(tracks, {
    duration: run.seconds,
    run: play.key,
    startAt: play.startAt ?? 0,
    finished: play.finished ?? false,
    paused: play.paused ?? false,
  });
  React.useEffect(() => {
    onClock?.(move.now);
  });
  const flag =
    !play.quiet && run.flag && !play.paused
      ? {
          text: run.flag.text,
          at: Math.max(
            0,
            Math.round((run.flag.at - (play.startAt ?? 0)) * 1000),
          ),
        }
      : null;
  // Far to near: what is drawn later stands in front.
  const actors = [...scene.actors].sort(
    (a, b) => startY(a, run) - startY(b, run),
  );
  return (
    <div className="scene-frame iso-backdrop relative overflow-hidden rounded-soft border border-line">
      <IsoStage
        width={W}
        height={H}
        yaw={YAW}
        top={56}
        trim={0.9}
        label={scene.label}
      >
        <StreetGround layout={scene.layout} />
        {(scene.props ?? [])
          .filter((p) => p.y < ROAD.top)
          .map((p, i) => (
            <Thing
              key={`far-${i}`}
              name={p.name}
              x={p.x}
              y={p.y}
              heading={p.heading}
            />
          ))}
        <StageClip width={W} height={H} tall={40}>
          {actors.map((actor) => (
            <g
              key={actor.id}
              ref={move.bind(actor.id)}
              style={move.rest(actor.id)}
              data-sight={actor.id in seen ? "" : undefined}
            >
              <Actor
                actor={actor}
                facing={move.facing(actor.id)}
                marked={play.marked?.includes(actor.id) ?? false}
              />
            </g>
          ))}
        </StageClip>
        {(scene.props ?? [])
          .filter((p) => p.y >= ROAD.top)
          .map((p, i) => (
            <Thing
              key={`near-${i}`}
              name={p.name}
              x={p.x}
              y={p.y}
              heading={p.heading}
            />
          ))}
      </IsoStage>
      {scene.light === "dusk" ? (
        <div className="street-dusk" aria-hidden />
      ) : null}
      {flag ? (
        <SceneFlag key={play.key} delay={play.finished ? 0 : flag.at}>
          {flag.text}
        </SceneFlag>
      ) : null}
    </div>
  );
}

function startY(actor: StreetActor, run: StreetRun) {
  return run.tracks[actor.id]?.[0]?.y ?? 0;
}

function Actor({
  actor,
  facing,
  marked,
}: {
  actor: StreetActor;
  facing: {
    heading: number;
    turns: number[];
    track: StreetRun["tracks"][string] | undefined;
  };
  marked: boolean;
}) {
  const look = actor.look;
  return (
    <>
      {"vehicle" in look ? (
        <Vehicle name={look.vehicle} {...facing} />
      ) : "boda" in look ? (
        <Boda heading={facing.heading} />
      ) : "person" in look ? (
        <Walker
          name={`${look.person}-walk` as IsoName}
          heading={facing.heading}
          turns={facing.turns}
          size={look.person === "child" ? 1.3 : undefined}
        />
      ) : "ball" in look ? (
        <Stand>
          <ellipse
            cx="0.5"
            cy="0.5"
            rx="3.4"
            ry="1.4"
            fill="#050608"
            opacity="0.3"
          />
          <circle
            cx="0"
            cy="-3"
            r="3.2"
            fill="#f4f4ee"
            stroke="#16181d"
            strokeWidth="0.7"
          />
          <path
            d="M-1.4 -4.4 l1.4 -0.9 l1.4 0.9 l-0.5 1.6 h-1.8 z"
            fill="#16181d"
          />
        </Stand>
      ) : (
        <Stand>
          <Cow />
        </Stand>
      )}
      {marked ? (
        <Stand three={false}>
          <path
            d="M-6.5 -40 L6.5 -40 L0 -32 Z"
            fill="#ffb224"
            stroke="#7a4a00"
            strokeWidth="1.2"
            strokeLinejoin="round"
            className="street-mark"
          />
        </Stand>
      ) : null}
    </>
  );
}

/** A cow, side on (drawn by hand: no free model). */
function Cow() {
  return (
    <g>
      <ellipse cx="0" cy="1" rx="13" ry="3.5" fill="#050608" opacity="0.3" />
      <rect x="-9" y="-6" width="2.4" height="7" fill="#3b2a1f" />
      <rect x="6" y="-6" width="2.4" height="7" fill="#3b2a1f" />
      <rect x="-11" y="-15" width="22" height="10" rx="4" fill="#8a5a3c" />
      <path d="M-4 -15 q3 4 0 8 q5 -2 6 -8 z" fill="#f4f4ee" opacity="0.9" />
      <rect x="9" y="-19" width="7" height="7" rx="2.5" fill="#6e4630" />
      <path
        d="M11 -19 l-1.5 -3 M15 -19 l1.5 -3"
        stroke="#e8e2cf"
        strokeWidth="1.2"
      />
    </g>
  );
}

/** The street's ground: grass, pavements, the road and its markings. */
function StreetGround({ layout }: { layout: StreetScene["layout"] }) {
  const side = layout.sideRoad;
  const centre = layout.centre ?? "broken";
  const gapAt = (y: number) =>
    side &&
    ((side.side === "far" && y < ROAD.top) ||
      (side.side === "near" && y >= ROAD.bottom))
      ? side
      : null;
  const pavement = (y: number) => {
    const gap = gapAt(y);
    const pieces = gap
      ? [
          { x: 0, w: gap.x - gap.width / 2 },
          { x: gap.x + gap.width / 2, w: W - (gap.x + gap.width / 2) },
        ]
      : [{ x: 0, w: W }];
    return pieces.map((p) => (
      <Block
        key={`${y}-${p.x}`}
        x={p.x}
        y={y}
        w={p.w}
        h={14}
        z={2.2}
        fill={PAVEMENT}
        side={KERB}
      />
    ));
  };
  return (
    <>
      <rect width={W} height={H} fill={GRASS} />
      <rect y={ROAD.top} width={W} height={ROAD.bottom - ROAD.top} fill={TAR} />
      {side ? (
        <rect
          x={side.x - side.width / 2}
          y={side.side === "far" ? 0 : ROAD.bottom}
          width={side.width}
          height={side.side === "far" ? ROAD.top : H - ROAD.bottom}
          fill={TAR}
        />
      ) : null}
      {layout.stage ? (
        <g>
          <rect
            x={layout.stage.from}
            y={ROAD.top + 1}
            width={layout.stage.to - layout.stage.from}
            height={20}
            fill="none"
            stroke={YELLOW}
            strokeWidth="2"
            strokeDasharray="6 5"
          />
        </g>
      ) : null}
      {pavement(ROAD.top - 14)}
      {pavement(ROAD.bottom)}
      {centre !== "none" ? (
        <line
          x1="0"
          y1={ROAD.middle}
          x2={W}
          y2={ROAD.middle}
          stroke={YELLOW}
          strokeWidth="2.5"
          strokeDasharray={centre === "broken" ? "14 10" : undefined}
        />
      ) : null}
      {layout.zebra ? (
        <Zebra
          x={layout.zebra.x}
          y={ROAD.top}
          width={layout.zebra.width}
          height={ROAD.bottom - ROAD.top}
        />
      ) : null}
      {side ? (
        <line
          x1={side.x - side.width / 2}
          x2={side.x + side.width / 2}
          y1={side.side === "far" ? ROAD.top - 2 : ROAD.bottom + 2}
          y2={side.side === "far" ? ROAD.top - 2 : ROAD.bottom + 2}
          stroke={WHITE}
          strokeWidth="2.5"
          strokeDasharray="6 5"
        />
      ) : null}
    </>
  );
}

function useScene(name: string): StreetScene {
  const scene = sceneByName(name);
  if (!scene) throw new Error(`No street scene "${name}"`);
  useScenePictures(name, scene);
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
  const freeze = scene.freeze ?? 0;
  const runOf = (outcome: string) =>
    streetRun(led.name, scene, outcome === STORY ? null : outcome);
  return (
    <SceneChoice<string>
      predict={predict}
      why={why}
      fallbackOutcome={STORY}
      scene={(play) => (
        <PredictStage name={led.name} scene={scene} play={play} runOf={runOf} />
      )}
      momentOf={(outcome) => Math.max(0.6, runOf(outcome).moment - freeze)}
    >
      {children}
    </SceneChoice>
  );
}

function PredictStage({
  name,
  scene,
  play,
  runOf,
}: {
  name: string;
  scene: StreetScene;
  play: ScenePlay<string>;
  runOf: (outcome: string) => StreetRun;
}) {
  const block = useBlock();
  const freeze = scene.freeze ?? 0;
  const story = streetRun(name, scene, null);
  // Deciding: the story up to the freeze, held there. It waits for Watch,
  // so the words are read first; it can be watched again before answering.
  const [watched, setWatched] = React.useState(0);
  const [playing, setPlaying] = React.useState(false);
  const lead = React.useMemo(
    () => ({
      ...story,
      seconds: freeze,
      flag: null,
      tracks: Object.fromEntries(
        Object.entries(story.tracks).map(([id, t]) => [id, cutAt(t, freeze)]),
      ),
    }),
    [story, freeze],
  );
  React.useEffect(() => {
    if (!playing) return;
    const timer = window.setTimeout(
      () => setPlaying(false),
      Math.round(freeze * 1000) + 100,
    );
    return () => window.clearTimeout(timer);
  }, [playing, watched, freeze]);
  if (play.outcome === null) {
    const waiting = !block.preview && watched === 0;
    const watch = () => {
      setWatched((n) => n + 1);
      setPlaying(true);
    };
    return (
      <div className="relative">
        <StreetStage
          scene={scene}
          play={{
            run: lead,
            key: `lead-${play.run}-${watched}`,
            quiet: true,
            paused: waiting,
            finished: block.preview,
          }}
        />
        {waiting ? (
          <Button
            size="lg"
            onClick={watch}
            className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 shadow-md"
          >
            Watch
          </Button>
        ) : !playing && !block.preview ? (
          <Button
            size="sm"
            variant="paper"
            onClick={watch}
            className="absolute right-2 bottom-2 shadow-sm"
          >
            Watch again
          </Button>
        ) : null}
      </div>
    );
  }
  return (
    <StreetStage
      scene={scene}
      play={{
        run: runOf(play.outcome),
        key: `${play.outcome}-${play.run}`,
        startAt: freeze,
        finished: play.finished,
        marked: markedOf(scene),
      }}
    />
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
  const story = streetRun(name, scene, null);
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

  const start = () => {
    setTaps([]);
    setAttempt((n) => n + 1);
    setPlaying("playing");
    window.setTimeout(
      () => setPlaying("done"),
      Math.round(clip.run.seconds * 1000) + 150,
    );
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
      <div className="relative">
        <StreetStage
          scene={after ? scene : clip.scene}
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
                  run: clip.run,
                  key: `tap-${attempt}`,
                  paused: playing === "ready",
                  quiet: true,
                  sightFrom: clip.lead,
                }
          }
          onClock={(now) => {
            clock.current = now;
          }}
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
        seconds={clip.run.seconds}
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
