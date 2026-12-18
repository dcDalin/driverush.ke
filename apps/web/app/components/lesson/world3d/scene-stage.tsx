/**
 * The stage every theory scene block draws on: the canvas and its gate
 * (nothing shows until it is complete), the scene's clock (it stands until
 * the scene is shown), the ground, the cast and the standing things, and
 * the run's words over the picture. A block hands it plain data: its
 * ground (`GroundSpec`, or its own 3D for the ground), its cast with their
 * tracks, its props, and `extras` for anything of its own (a signal head
 * that changes, a sign).
 *
 * A scene with traffic hands it its `run` too (`LiveRun`): the stage plays
 * it live on its clock (`LiveSim`, a fresh world for each Watch again), and
 * shows what the run says (Crash, Near miss) when it happens.
 */
import "../lesson-type.css";

import { useFrame, useThree } from "@react-three/fiber";
import { cn } from "@workspace/ui/lib/utils";
import * as React from "react";
import { useLocation, useSearchParams } from "react-router";

import {
  BlockContext,
  LessonContext,
} from "~/components/lesson/lesson-runtime";
import type { BoardTier } from "~/lib/board/quality";
import type { Sponsor } from "~/lib/board/school-catalog";
import { METRE } from "~/lib/lesson/sim/drive";
import type { Flag, LiveRun } from "~/lib/lesson/sim/live-run";
import type { TeachGuide } from "~/lib/lesson/street/street";
import { BLOCK_STILLS } from "~/lib/lesson/world/block-stills.gen";
import { holdWarm } from "~/lib/three/warm";

import { SceneShownContext } from "../kit/answer-gate";
import { type Clock, SceneMetre, SceneSeed } from "./actors";
import { SceneCamera, type Shot } from "./camera";
import {
  type CastMember,
  CastView,
  type GroundAt,
  Marker,
  type StandingThing,
  StandingView,
} from "./cast";
import { Director } from "./director";
import { type Beat, LIVERY_BEAT } from "./director-shots";
import { FlatGround, type GroundSpec, slabHeightAt } from "./flat-ground";
import { liveryDecided } from "./livery";
import { IntroCredit, useLiveryIntro } from "./livery-intro";
import { emptyPose, poseAt } from "./sample";
import { type SceneAsk, SceneAskContext, SceneCue } from "./scene-cue";
import { SceneMomentContext } from "./scene-moment";
import { LiveSim } from "./sim-world";
import {
  captionWindows,
  CoachMark,
  SceneCaption,
  SceneControls,
  SceneDoneContext,
  TeachGuides,
  type TeachMoment,
} from "./teach";
import { useRunVersion } from "./use-run";
import { ClockDriver, type SceneClock, useSceneClock } from "./use-scene-clock";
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
  /** It repeats exactly: loop straight on, no rest, no dip. */
  seamless?: boolean;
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
  /**
   * The traffic's run, played live on the stage's clock (its own zero
   * `runOffset` seconds into the clock). What it says (`flag`) shows over
   * the picture when it happens, unless the block says otherwise.
   */
  run?: LiveRun | null;
  runOffset?: number;
  /**
   * The physics starts afresh when this changes (and on Watch again).
   * Left out, `playback.key`: a block that plays one run in steps keeps
   * its physics going between them.
   */
  runKey?: string | number;
  /** The run's moment has been shown (its outcome seen): for a block's own verdict. */
  onMoment?: () => void;
  /** Hands back the clock the picture plays on (seconds into the run). */
  onClock?: (now: () => number) => void;
  /**
   * Words over the picture, from a moment of the run (seconds), known
   * ahead; null for none. Left out, the run's own, as it happens.
   */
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
  /**
   * Once the block is done and its clock has stopped, the camera goes
   * round the end loop on your car (`director.tsx`). Left out, it does; a
   * block whose picture must stay put after it is done says false.
   */
  outro?: boolean;
  className?: string;
};

/** The page a block is on and its id: where its photographed still is filed. */
function useStillKey(): string | null {
  const block = React.useContext(BlockContext);
  const { pathname } = useLocation();
  return block ? `${pathname}#${block.id}` : null;
}

/**
 * Whether the learner is done with the block this scene is in: answered,
 * finished, or shown as it ends (a preview). Outside a lesson, never.
 */
function useBlockComplete(): boolean {
  const block = React.useContext(BlockContext);
  const lesson = React.useContext(LessonContext);
  if (!block || !lesson) return false;
  if (block.status === "done") return true;
  if (lesson.preview && block.status !== "active") return true;
  const kept = lesson.saved?.blocks[block.id];
  return Boolean(kept && kept.hash === lesson.blocks[block.index]?.hash);
}

/** How long a touch holds the end loop off (ms). */
const HOLD_MS = 8000;

/**
 * Whether the learner is at the scene: a touch or a key inside its block
 * (its picture, or its own sliders and buttons) holds the end loop off,
 * until they have left it alone a while.
 */
function useTouchHold(
  ref: React.RefObject<HTMLElement | null>,
  watching: boolean,
): boolean {
  const [held, setHeld] = React.useState(false);
  React.useEffect(() => {
    const frame = ref.current;
    if (!watching || !frame) return;
    const area = frame.closest<HTMLElement>("[data-block]") ?? frame;
    let id = 0;
    const touched = () => {
      setHeld(true);
      window.clearTimeout(id);
      id = window.setTimeout(() => setHeld(false), HOLD_MS);
    };
    const events = ["pointerdown", "keydown", "input"] as const;
    for (const e of events) area.addEventListener(e, touched, true);
    return () => {
      for (const e of events) area.removeEventListener(e, touched, true);
      window.clearTimeout(id);
      setHeld(false);
    };
  }, [ref, watching]);
  return held;
}

/** Whether the learner asks for less motion (read once). */
function useLessMotion(): boolean {
  return React.useMemo(
    () =>
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches,
    [],
  );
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
  run,
  runOffset = 0,
  runKey,
  onMoment,
  onClock,
  flag: flagGiven,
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
  outro: outroAllowed = true,
  className,
}: SceneStageProps) {
  // The run's words: as it plays them (shown then), and as the last whole
  // take showed them (a replay teaches them ahead).
  useRunVersion(run);
  const liveFlag = run?.flag ?? null;
  const knownFlag = run?.knownFlag() ?? null;
  let flag: Flag | null = flagGiven === undefined ? knownFlag : flagGiven;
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
  const shownFlag: Flag | null = holdStart
    ? null
    : flagGiven === undefined
      ? liveFlag
      : flagGiven;
  // Done, the scene replays its lesson until the learner moves on.
  const looping = done && !playback.finished && !holdStart;
  // Teaching moments slow the play down once the learner is watching an
  // answer (never while they are still deciding: that would tell them).
  const teaching = (teach ?? !task) && !holdStart;
  // Every scene opens with a look at your car in the school's colours (a
  // crane down without it: `livery-intro.tsx`). The clock waits for it.
  const youTrack = React.useMemo(
    () =>
      cast.find((m) => "vehicle" in m.look && m.look.vehicle === "you")?.track,
    [cast],
  );
  const [sponsor, setSponsor] = React.useState<Sponsor | null>(null);
  // Whose paint your car wears is known (the opening waits to name it).
  const [painted, setPainted] = React.useState(false);
  const hasYou = Boolean(youTrack?.length);
  React.useEffect(() => {
    if (!hasYou) return;
    let alive = true;
    void liveryDecided().then((s) => {
      if (!alive) return;
      setSponsor(s);
      setPainted(true);
    });
    return () => {
      alive = false;
    };
  }, [hasYou]);
  const beingShotNow = useBeingShot();
  const intro = useLiveryIntro({
    enabled: !holdStart && !beingShotNow && (!hasYou || painted),
    ready: ready && visible && !failed,
    car: hasYou,
    sponsor,
  });
  // A done story's replays are cuts to your car, after the livery beat.
  const youId = React.useMemo(
    () =>
      cast.find((m) => "vehicle" in m.look && m.look.vehicle === "you")?.id ??
      null,
    [cast],
  );
  const cutReplays = looping && Boolean(youId) && !playback.seamless;
  const beingShot = beingShotNow;
  // Done with it: once its clock stops, the camera goes round the end loop
  // (never while a question is open, for a photographer, or for less motion).
  const complete = useBlockComplete();
  const lessMotion = useLessMotion();
  const outro =
    outroAllowed &&
    (complete || done) &&
    ready &&
    visible &&
    !failed &&
    !holdStart &&
    !beingShot &&
    !intro.playing &&
    !task &&
    !lessMotion;
  const held = useTouchHold(frame, outro);
  const clock = useSceneClock({
    duration: playback.duration,
    run: playback.key,
    startAt: playback.startAt ?? 0,
    loopFrom: playback.loopFrom,
    finished: playback.finished ?? false,
    paused:
      (playback.paused ?? false) ||
      // A loop off screen waits (nothing to see, nothing to spend).
      (((playback.loop ?? false) || looping) && !visible) ||
      intro.playing,
    loop: (playback.loop ?? false) || looping,
    seamless: playback.seamless,
    rest: cutReplays ? LIVERY_BEAT : undefined,
    ready,
    slowAt: teaching ? moments.map((m) => m.at) : undefined,
    dom: failed,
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
  // A flag known ahead waits for its moment from the start; one the run
  // has just said is due now (or a beat on, as a near miss's is).
  const due = React.useMemo(() => {
    if (!ready || !shownFlag || playback.paused) return null;
    const from =
      flagGiven === undefined ? clock.now() : (playback.startAt ?? 0);
    return {
      text: shownFlag.text,
      delay: playback.finished
        ? 0
        : Math.max(0, Math.round((shownFlag.at - from) * 1000)),
    };
    // The clock is read once, when the flag arrives.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, shownFlag, playback.paused, playback.finished, playback.startAt]);
  // Drawn every frame while it plays, and while its opening plays (a still
  // scene too: the camera moves).
  const live =
    ready &&
    visible &&
    ((!playback.finished && !playback.paused) || intro.playing || outro);
  // While a scene plays, nothing is fetched ahead in the background.
  React.useEffect(() => (live ? holdWarm() : undefined), [live]);
  // A question under the scene waits for the run's moment to be shown: once
  // the run has found it, when the picture gets there.
  const question = React.use(SceneMomentContext);
  const latestMoment = React.useRef(onMoment);
  latestMoment.current = onMoment;
  const hasOwn = Boolean(onMoment);
  const momentShown = React.useMemo(
    () =>
      question || hasOwn
        ? () => {
            question?.();
            latestMoment.current?.();
          }
        : null,
    [question, hasOwn],
  );
  const runMoment = run?.moment ?? null;
  React.useEffect(() => {
    if (!momentShown || !run) return;
    if (failed) {
      // Drawn as a still picture, nothing plays: the verdict need not wait.
      momentShown();
      return;
    }
    if (runMoment === null || !ready) return;
    const ms = Math.max(0, (runMoment + runOffset - clock.now()) * 1000);
    const id = window.setTimeout(momentShown, ms);
    return () => window.clearTimeout(id);
  }, [momentShown, run, runMoment, runOffset, ready, failed, clock]);
  const byId = React.useMemo(
    () => new Map(cast.map((m) => [m.id, m.track])),
    [cast],
  );
  // The director's moments (`director.tsx`): a crash or near miss, and the
  // lesson's teaching moments, only while the learner watches an answer.
  const beats = React.useMemo<readonly Beat[]>(() => {
    if (!teaching) return [];
    const out: Beat[] = [];
    const withNearest = (id: string | undefined, at: number) =>
      id ? [id, ...nearestTo(cast, id, at, metre)] : [];
    if (flag?.text) {
      const who = marked?.[0] ?? youId ?? cast[0]?.id;
      const crash = /crash|hit|knock/i.test(flag.text);
      out.push({
        at: flag.at,
        focus: withNearest(who, flag.at),
        strength: crash ? 1 : 0.8,
        jolt: crash,
      });
    }
    if (given) {
      for (const m of given) {
        if (flag && Math.abs(m.at - flag.at) < 2) continue;
        out.push({
          at: m.at,
          focus: withNearest(m.actor, m.at),
          strength: 0.6,
        });
      }
    }
    return out.filter((b) => b.focus.length > 0).sort((a, b) => a.at - b.at);
  }, [teaching, flag, given, marked, youId, cast, metre]);
  // Watch again and slow motion, once there is an answer to watch.
  const controls =
    ready && !failed && !task && !holdStart && !beingShot && !intro.playing;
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
      data-outro={outro ? (held ? "held" : "on") : undefined}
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
            <SceneSeed.Provider value={stillKey ?? label}>
              <ClockDriver clock={clock} />
              {run ? (
                <LiveSim
                  key={`${runKey ?? playback.key}:${clock.replays}`}
                  run={run}
                  clock={clock}
                  offset={runOffset}
                />
              ) : null}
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
              {/* A live run's tracks fill as it plays: everyone is drawn
                  from the start, hidden until their track reaches them. */}
              {cast.map((member) => (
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
              ))}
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
              {extras?.(clock, tier)}
              <Director
                clock={clock}
                tracks={byId}
                metre={metre}
                you={youId}
                beats={beats}
                opening={intro.playing}
                cut={cutReplays}
                outro={outro}
                held={held}
                off={holdStart || beingShot || failed}
              />
              <SeamDip clock={clock} dip={!cutReplays} />
            </SceneSeed.Provider>
          </SceneMetre.Provider>
        )}
      </WorldCanvas>
      {/* Its own labels and buttons wait for the opening to land. */}
      <div className={cn("contents", intro.playing && "invisible")}>
        {overlay?.(clock, ready)}
      </div>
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
      {intro.playing && intro.sponsor ? (
        <IntroCredit sponsor={intro.sponsor} onSkip={intro.skip} />
      ) : null}
      {ready && ask && !holdStart && !intro.playing ? (
        <SceneCue key={ask.text} ask={ask} />
      ) : null}
      {due && flagSlot ? (
        <React.Fragment key={`${playback.key}:${clock.replays}`}>
          {flagSlot(due)}
        </React.Fragment>
      ) : null}
    </div>
  );
}

/**
 * A loop's seam: the picture dips to the sky and back as the scene starts
 * again, so nothing is seen jumping back (`SceneClock.seam`).
 */
function SeamDip({ clock, dip: dips }: { clock: SceneClock; dip: boolean }) {
  const gl = useThree((s) => s.gl);
  const scene = useThree((s) => s.scene);
  const was = React.useRef(0);
  const wraps = React.useRef(0);
  const takes = React.useRef(0);
  useFrame(() => {
    // A seamless wrap jumps everything by a whole strip, and a replay
    // without the dip is a cut to a new shot (`director.tsx`): nobody sees
    // a jump either way, and the development check is told so
    // (`overlap-watch.ts`).
    const n = clock.wraps();
    const take = clock.takes();
    scene.userData.wrapped =
      n !== wraps.current || (!dips && take !== takes.current);
    wraps.current = n;
    takes.current = take;
    const dip = dips ? clock.seam() : 0;
    if (dip === was.current) return;
    was.current = dip;
    // Eased, so it is a breath, not a blink.
    const eased = dip * dip * (3 - 2 * dip);
    gl.domElement.style.opacity = String(1 - 0.92 * eased);
  });
  return null;
}

/**
 * The vehicles nearest `id` at `at` (within 15 m), for a moment's close-up:
 * who it is about besides the one marked. At most one.
 */
function nearestTo(
  cast: readonly CastMember[],
  id: string,
  at: number,
  metre: number,
): string[] {
  const me = cast.find((m) => m.id === id);
  if (!me?.track.length) return [];
  const a = poseAt(me.track, undefined, at, emptyPose(), metre);
  let best: { id: string; d: number } | null = null;
  for (const m of cast) {
    if (m.id === id || !m.track.length) continue;
    if (!("vehicle" in m.look) && !("boda" in m.look)) continue;
    const b = poseAt(m.track, undefined, at, emptyPose(), metre);
    if (b.opacity < 0.5) continue;
    const d = Math.hypot(a.x - b.x, a.z - b.z);
    if (d < 15 && (!best || d < best.d)) best = { id: m.id, d };
  }
  return best ? [best.id] : [];
}
