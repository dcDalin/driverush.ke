/**
 * The stage every theory scene block draws on: the canvas and its gate
 * (nothing shows until it is complete), the scene's clock (it stands until
 * the scene is shown), the ground, the cast and the standing things, and
 * the run's words over the picture. A block hands it plain data: its
 * ground (`GroundSpec`, or its own 3D for the ground), its cast with their
 * tracks, its props, and `extras` for anything of its own (a signal head
 * that changes, a sign).
 */
import "../lesson-type.css";

import * as React from "react";
import { useLocation, useSearchParams } from "react-router";

import { BlockContext } from "~/components/lesson/lesson-runtime";
import type { BoardTier } from "~/lib/board/quality";
import { METRE } from "~/lib/lesson/sim/drive";
import type { TeachGuide } from "~/lib/lesson/street/street";
import { BLOCK_STILLS } from "~/lib/lesson/world/block-stills.gen";
import { cn } from "~/lib/utils";

import { SceneShownContext } from "../kit/answer-gate";
import { type Clock, SceneMetre } from "./actors";
import { SceneCamera, type Shot } from "./camera";
import {
  type CastMember,
  CastView,
  type GroundAt,
  Marker,
  type StandingThing,
  StandingView,
} from "./cast";
import { FlatGround, type GroundSpec, slabHeightAt } from "./flat-ground";
import { type SceneAsk, SceneAskContext, SceneCue } from "./scene-cue";
import {
  captionWindows,
  CoachMark,
  CrashJolt,
  SceneCaption,
  SceneControls,
  SceneDoneContext,
  TeachGuides,
  type TeachMoment,
} from "./teach";
import { type SceneClock, useSceneClock } from "./use-scene-clock";
import { type Light, WorldCanvas } from "./world-canvas";

export type ScenePlayback = {
  /** Start again whenever this changes. */
  key: string | number;
  /** Seconds the run lasts. */
  duration: number;
  startAt?: number;
  /** Where Watch again and the done loop start (left out, `startAt`). */
  loopFrom?: number;
  finished?: boolean;
  paused?: boolean;
  loop?: boolean;
};

export type SceneStageProps = {
  label: string;
  light?: Light;
  /** Scene units in a metre (street scenes: 9.9). */
  metre?: number;
  shot: Shot;
  /** The ground: as data, or drawn by the block (`groundAt` then too). */
  ground: GroundSpec | { draw: React.ReactNode; at: GroundAt };
  cast: readonly CastMember[];
  standing?: readonly StandingThing[];
  marked?: readonly string[];
  playback: ScenePlayback;
  /** Hands back the clock the picture plays on (seconds into the run). */
  onClock?: (now: () => number) => void;
  /** Words over the picture, from a moment of the run (seconds). */
  flag?: { text: string; at: number } | null;
  flagSlot?: (flag: { text: string; delay: number }) => React.ReactNode;
  /** The block's own things in the scene, on the same clock. */
  extras?: (clock: Clock, tier: BoardTier) => React.ReactNode;
  /** Over the picture (labels, buttons), outside the canvas. */
  overlay?: (clock: SceneClock, ready: boolean) => React.ReactNode;
  onReady?: () => void;
  /**
   * For a phone that cannot draw the scene: its still picture, or a short
   * film of it (played on the same clock: `onClock` then reads the film).
   */
  stills?: { poster?: string; video?: string };
  /**
   * The scene is waiting for the learner: what to do. Left out, a question
   * under the scene says so (`SceneAskContext`); null says nothing.
   */
  cue?: SceneAsk | null;
  /**
   * Where the lesson happens in the run: slowed down and ringed on the road
   * when the learner watches the answer, and every time it replays.
   */
  moments?: readonly TeachMoment[];
  /** Guides drawn on the road while it teaches (a gap, a spot, a zone). */
  guides?: readonly TeachGuide[];
  /**
   * The learner is done with this scene (answered, and it is the step in
   * play): it replays its lesson on a loop and nudges them on. Left out, a
   * question under the scene says so (`SceneDoneContext`).
   */
  done?: boolean;
  /**
   * Whether the moments and guides teach now. Left out: whenever the
   * learner is not asked for anything. A block sets it when it knows
   * better (never while a prediction is still being made).
   */
  teach?: boolean;
  className?: string;
};

/** The page a block is on and its id: where its photographed still is filed. */
function useStillKey(): string | null {
  const block = React.useContext(BlockContext);
  const { pathname } = useLocation();
  return block ? `${pathname}#${block.id}` : null;
}

/** Whether an element is on screen (true until known, so nothing waits). */
function useOnScreen(ref: React.RefObject<HTMLElement | null>) {
  const [on, setOn] = React.useState(true);
  React.useEffect(() => {
    const el = ref.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    const io = new IntersectionObserver(([e]) =>
      setOn(e?.isIntersecting ?? true),
    );
    io.observe(el);
    return () => io.disconnect();
  }, [ref]);
  return on;
}

function useHoldStart() {
  const [search] = useSearchParams();
  return search.get("still") === "start";
}

/** Being photographed for a still (`?shot=1`): no buttons in the picture. */
function useBeingShot() {
  const [search] = useSearchParams();
  return search.get("shot") === "1";
}

function stillOf(
  key: string | null,
): { poster?: string; video?: string } | undefined {
  const poster = key ? BLOCK_STILLS[key] : undefined;
  return poster ? { poster } : undefined;
}

export function SceneStage({
  label,
  light = "day",
  metre = METRE,
  shot,
  ground,
  cast,
  standing = [],
  marked,
  playback,
  onClock,
  flag,
  flagSlot,
  extras,
  overlay,
  onReady,
  stills,
  cue,
  moments: given,
  guides = [],
  done: doneProp,
  teach,
  className,
}: SceneStageProps) {
  // A block that names no moments still teaches its run's own: the crash
  // or near miss, on whoever it marks (or the first of its cast).
  const moments = React.useMemo<readonly TeachMoment[]>(
    () =>
      given ??
      (flag && flag.text
        ? [
            {
              at: Math.max(0, flag.at - 0.25),
              actor: marked?.[0] ?? cast[0]?.id,
              text: flag.text,
            },
          ]
        : []),
    [given, flag, marked, cast],
  );
  const captions = React.useMemo(() => captionWindows(moments), [moments]);
  const asked = React.useContext(SceneAskContext);
  const doneAsked = React.useContext(SceneDoneContext);
  const done = doneProp ?? doneAsked;
  // What the learner must do now; once done, the nudge to move on.
  const task = cue === undefined ? asked : cue;
  const ask: SceneAsk | null =
    task ?? (done ? { text: "Got it? Tap Continue", point: "down" } : null);
  // A scene off screen does not loop (nor draw).
  const frame = React.useRef<HTMLDivElement>(null);
  const visible = useOnScreen(frame);
  const [ready, setReady] = React.useState(false);
  const [failed, setFailed] = React.useState(false);
  // A question under the scene waits until it is on screen.
  const reportShown = React.use(SceneShownContext);
  React.useLayoutEffect(() => {
    reportShown?.(ready || failed);
  }, [reportShown, ready, failed]);
  const film = React.useRef<HTMLVideoElement>(null);
  const shown = React.useCallback(() => {
    setReady(true);
    onReady?.();
  }, [onReady]);
  // A scene that cannot be drawn still plays: its clock runs (a task is
  // judged on time, not on pixels) over its still picture or its words.
  const failedNow = React.useCallback(() => {
    setFailed(true);
    shown();
  }, [shown]);
  const stillKey = useStillKey();
  const still = stills ?? stillOf(stillKey);
  // `?still=start` (the stills' photographer): the scene's first moment, held.
  const holdStart = useHoldStart();
  if (holdStart) {
    playback = {
      ...playback,
      startAt: 0,
      paused: true,
      finished: false,
    };
    flag = null;
  }
  // Done, the scene replays its lesson until the learner moves on.
  const looping = done && !playback.finished && !holdStart;
  // Teaching moments slow the play down once the learner is watching an
  // answer (never while they are still deciding: that would tell them).
  const teaching = (teach ?? !task) && !holdStart;
  const clock = useSceneClock({
    duration: playback.duration,
    run: playback.key,
    startAt: playback.startAt ?? 0,
    loopFrom: playback.loopFrom,
    finished: playback.finished ?? false,
    paused: (playback.paused ?? false) || (looping && !visible),
    loop: (playback.loop ?? false) || looping,
    ready,
    slowAt: teaching ? moments.map((m) => m.at) : undefined,
  });
  React.useEffect(() => {
    // Drawn as a film, the film is the clock.
    onClock?.(
      failed && still?.video ? () => film.current?.currentTime ?? 0 : clock.now,
    );
  });
  // The film follows the play: from the start, paused, or at the end.
  React.useEffect(() => {
    const v = film.current;
    if (!failed || !v) return;
    v.currentTime = playback.finished
      ? playback.duration
      : (playback.startAt ?? 0);
    if (playback.paused || playback.finished) v.pause();
    else void v.play().catch(() => undefined);
  }, [
    failed,
    playback.key,
    playback.paused,
    playback.finished,
    playback.startAt,
    playback.duration,
  ]);
  const groundAt: GroundAt = React.useMemo(
    () => ("draw" in ground ? ground.at : (x, z) => slabHeightAt(ground, x, z)),
    [ground],
  );
  const due =
    ready && flag && !playback.paused
      ? {
          text: flag.text,
          delay: playback.finished
            ? 0
            : Math.max(
                0,
                Math.round((flag.at - (playback.startAt ?? 0)) * 1000),
              ),
        }
      : null;
  const live = ready && visible && !playback.finished && !playback.paused;
  const byId = React.useMemo(
    () => new Map(cast.map((m) => [m.id, m.track])),
    [cast],
  );
  // Watch again and slow motion, once there is an answer to watch.
  const beingShot = useBeingShot();
  const controls = ready && !failed && !task && !holdStart && !beingShot;
  return (
    <div
      ref={frame}
      className={cn(
        "scene-frame relative overflow-hidden rounded-soft border border-line",
        className,
      )}
      data-still-key={stillKey ?? undefined}
      data-waiting={ready && ask && !holdStart ? "" : undefined}
      data-still-ready={ready && !failed ? "" : undefined}
    >
      <WorldCanvas
        label={label}
        light={light}
        live={live}
        onReady={shown}
        onFail={failedNow}
        fallback={
          still?.video ? (
            <video
              ref={film}
              src={still.video}
              poster={still.poster}
              muted
              playsInline
              preload="auto"
              className="absolute inset-0 size-full object-cover"
            />
          ) : still?.poster ? (
            <img
              src={still.poster}
              alt=""
              className="absolute inset-0 size-full object-cover"
            />
          ) : (
            <p className="absolute inset-0 grid place-items-center p-6 text-center text-sm text-muted-foreground">
              {label}
            </p>
          )
        }
        className="lt-scene w-full"
      >
        {(tier) => (
          <SceneMetre.Provider value={metre}>
            <SceneCamera shot={shot} />
            {"draw" in ground ? ground.draw : <FlatGround spec={ground} />}
            {standing.map((t, i) => (
              <StandingView
                key={`${t.name}-${i}`}
                thing={t}
                tier={tier}
                clock={clock}
                ground={groundAt}
              />
            ))}
            {cast.map((member) =>
              member.track.length ? (
                <React.Fragment key={member.id}>
                  <CastView
                    member={member}
                    clock={clock}
                    tier={tier}
                    ground={groundAt}
                  />
                  {marked?.includes(member.id) ? (
                    <Marker
                      track={member.track}
                      clock={clock}
                      kind={member.kind}
                    />
                  ) : null}
                </React.Fragment>
              ) : null,
            )}
            {moments.map((m, i) => {
              const track = m.actor ? byId.get(m.actor) : undefined;
              return track ? (
                <CoachMark
                  key={`${m.at}-${m.actor}`}
                  moment={m}
                  window={captions[i]!}
                  track={track}
                  clock={clock}
                  active={teaching}
                />
              ) : null;
            })}
            {guides.length ? (
              <TeachGuides
                guides={guides}
                tracks={byId}
                clock={clock}
                active={teaching}
                captions={captions}
              />
            ) : null}
            {flag && /crash/i.test(flag.text) && !holdStart ? (
              <CrashJolt at={flag.at} clock={clock} />
            ) : null}
            {extras?.(clock, tier)}
          </SceneMetre.Provider>
        )}
      </WorldCanvas>
      {overlay?.(clock, ready)}
      {moments.map((m, i) =>
        !m.actor || !byId.has(m.actor) ? (
          <SceneCaption
            key={`${m.at}-caption`}
            moment={m}
            window={captions[i]!}
            clock={clock}
            active={teaching && ready && !failed}
          />
        ) : null,
      )}
      {controls ? <SceneControls clock={clock} /> : null}
      {ready && ask && !holdStart ? (
        <SceneCue key={ask.text} ask={ask} />
      ) : null}
      {due && flagSlot ? (
        <React.Fragment key={playback.key}>{flagSlot(due)}</React.Fragment>
      ) : null}
    </div>
  );
}
