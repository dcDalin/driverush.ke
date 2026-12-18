/**
 * The following-gap lab (lesson 6.3), a custom block, in 3D on the scenes'
 * stage (`SceneStage`): a long straight Kenyan highway past a trading
 * centre or two. You are behind a lorry at 80 km/h.
 *
 * - `mode="explore"`: set how far back you are, press Count, and the two of
 *   you drive on at 80 km/h with the camera riding along, past a roadside
 *   post: it passes the lorry's back and then your bonnet while the count
 *   runs in real time, on the picture's own clock. Count three different
 *   distances (not scored).
 * - `mode="challenge"`: a wet road (rain, a shiny tar). Pick your gap in
 *   seconds, press Go, and a crate falls off the lorry and stays where it
 *   lands. The view is the road's now: your car covers its thinking
 *   distance, then brakes, played by the physics (`following-physics.ts`),
 *   the road it used painted grey then red as it goes.
 *
 * The rules and figures are `app/lib/lesson/following.ts`.
 */

import { Button } from "@workspace/ui/components/ui/button";
import { Slider } from "@workspace/ui/components/ui/slider";
import { cn } from "@workspace/ui/lib/utils";
import * as React from "react";

import {
  FOLLOW_KMH,
  gapMetres,
  GAPS,
  gapVerdict,
  smallestSafeGap,
  stopsInGap,
} from "~/lib/lesson/following";
import {
  CRATE,
  gapPlan,
  hitOf,
  LANE,
  PER_METRE,
  START,
} from "~/lib/lesson/following-physics";
import { trueFalseScore } from "~/lib/lesson/score";
import { KIND } from "~/lib/lesson/sim/drive";
import type { Track } from "~/lib/lesson/sim/track";
import { stoppingDistance, type Surface } from "~/lib/lesson/stopping";

import { Prompt } from "../kit/parts";
import { cue } from "../kit/use-question";
import { useBlock } from "../lesson-runtime";
import type { Shot } from "../world3d/camera";
import type { CastMember } from "../world3d/cast";
import type { RoadSignSpot } from "../world3d/chart-sign";
import {
  CountPost,
  Crate,
  kenyanRoadside,
  labGround,
  type LabRoad,
  RideAlong,
  roadEdges,
  Roadside,
  RoadStrip,
  ShotLight,
  Words,
} from "../world3d/lab-road";
import { emptyPose, poseAt } from "../world3d/sample";
import { SceneFlag } from "../world3d/scene-flag";
import { SceneStage } from "../world3d/scene-stage";
import { useLiveRun } from "../world3d/use-run";
import { Weather } from "../world3d/weather";

/** The lazy loader waits on nothing: the scene loads its own models. */
export const PICTURES: readonly string[] = [];

const WORDS = ["", "one", "two", "three", "four", "five", "six"];
const MIN = GAPS[0];
const MAX = GAPS[GAPS.length - 1] ?? 6;

/**
 * The road in metres: the physics' lane (`LANE` units) is your lane, the
 * far one (Kenya keeps left). The cast plays in the physics' units
 * (`PER_METRE` a metre); the ground and the roadside are in metres.
 */
const PM = PER_METRE;
const ROAD: LabRoad = { length: 520, lane: LANE / PM };
const EDGES = roadEdges(ROAD);
const TOWNS = [
  [52, 104],
  [250, 300],
  [430, 476],
] as const;
const ROADSIDE = kenyanRoadside(ROAD, -40, ROAD.length + 60, TOWNS, 8);
/** A trunk road's board after a junction: the towns ahead and how far. */
const SIGNS: RoadSignSpot[] = [
  {
    slug: "route-confirmatory-sign-1-15",
    x: 40,
    width: 2.2,
    clearance: 1.5,
    caption: "The towns ahead, and how far",
  },
];
const GROUND = labGround(ROAD, TOWNS);
const TAR = { x0: -60, x1: ROAD.length + 60, z0: EDGES.far, z1: EDGES.near };
const CAR = KIND.car.length;
const LORRY = KIND.lorry.length;
const SPEED = FOLLOW_KMH / 3.6;
/** Your car's front at the start (m). */
const FRONT = START / PM;

/** A shot along the lane from behind your car to `ahead` (m along the road). */
function shotTo(ahead: number): Shot {
  return {
    box: {
      x0: FRONT - CAR - 2,
      x1: ahead,
      z0: EDGES.far - 3,
      z1: EDGES.near + 1.5,
    },
    tall: 2.5,
    yaw: -74,
    pitch: 11,
    trim: 0.05,
  };
}

/** A track at a steady 80 km/h from `x` (m, its middle) for `seconds`. */
const cruise = (x: number, seconds: number): Track => [
  { t: 0, x: x * PM, y: LANE, r: 0 },
  { t: seconds, x: (x + SPEED * seconds) * PM, y: LANE, r: 0 },
];

// ---- explore: count the gap ------------------------------------------------

/** Seconds from Count until the post passes the lorry's back. */
const LEAD = 1.2;

type ExploreState = { gap: number; counted: number[] };

function Explore({ children }: { children?: React.ReactNode }) {
  const block = useBlock();
  const [s, setS] = React.useState<ExploreState>(
    () =>
      (block.savedState as ExploreState | undefined) ?? {
        gap: 2,
        counted: [],
      },
  );
  // The count in flight: whole seconds so far, or null when nothing runs.
  const [count, setCount] = React.useState<number | null>(null);
  const [shown, setShown] = React.useState<number | null>(null);
  // Each Count is a new drive; moving the slider puts everyone back.
  const [drive, setDrive] = React.useState(0);
  const frame = React.useRef(0);
  const now = React.useRef<(() => number) | null>(null);
  const onClock = React.useCallback((read: () => number) => {
    now.current = read;
  }, []);
  const { active, result, complete, setFooter, save } = block;
  // The latest state, for the count and the slider (saved outside the
  // setter: saving updates the lesson, never allowed while rendering).
  const latestS = React.useRef(s);
  React.useLayoutEffect(() => {
    latestS.current = s;
  });
  const done = s.counted.length >= 3;

  React.useEffect(() => () => cancelAnimationFrame(frame.current), []);

  const run = () => {
    setCount(0);
    setShown(null);
    setDrive((d) => d + 1);
  };

  // The count reads the picture's clock (it stands until the scene is
  // shown), from the commit that started the drive.
  React.useEffect(() => {
    if (count === null || drive === 0) return;
    const gap = latestS.current.gap;
    let last = 0;
    const tick = () => {
      const t = now.current?.() ?? 0;
      const whole = Math.max(0, Math.min(gap, Math.floor(t - LEAD)));
      if (whole !== last) {
        last = whole;
        setCount(whole);
      }
      if (t - LEAD < gap) {
        frame.current = requestAnimationFrame(tick);
        return;
      }
      setCount(null);
      setShown(gap);
      const prev = latestS.current;
      const next = {
        ...prev,
        counted: prev.counted.includes(gap)
          ? prev.counted
          : [...prev.counted, gap],
      };
      latestS.current = next;
      setS(next);
      save(next);
    };
    frame.current = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame.current);
    // Once per drive: the count's own updates must not restart it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [drive]);

  React.useEffect(() => {
    if (!active || result) return;
    if (done) {
      complete(
        { score: 100, tries: s.counted.length, revealed: false },
        {
          tone: "neutral",
          title: "You just measured a gap in seconds.",
          message:
            "The same count works at any speed: faster, the same seconds are more road.",
        },
      );
    } else {
      setFooter({
        tone: "neutral",
        message: `Count the gap at three different distances (${s.counted.length} of 3).`,
      });
    }
  }, [active, result, done, s.counted.length, complete, setFooter]);

  // Where everyone is as the drive starts (m): your front, the lorry's
  // back the gap ahead, the post a moment beyond it.
  const lorryBack = FRONT + gapMetres(s.gap);
  const post = lorryBack + LEAD * SPEED;
  const seconds = LEAD + s.gap + 0.8;
  const cast = React.useMemo<CastMember[]>(
    () => [
      {
        id: "lorry",
        look: { vehicle: "lorry" },
        kind: "lorry",
        track: cruise(lorryBack + LORRY / 2, seconds),
      },
      {
        id: "you",
        look: { vehicle: "you" },
        kind: "car",
        track: cruise(FRONT - CAR / 2, seconds),
      },
    ],
    [lorryBack, seconds],
  );
  const shot = React.useMemo(() => shotTo(post + 5), [post]);
  const along = React.useCallback(
    (t: number) => SPEED * Math.min(t, seconds),
    [seconds],
  );
  const counting = count !== null;
  const verdict = shown === null ? null : gapVerdict(shown);

  return (
    <div className="flex flex-col gap-4">
      <Prompt>{children}</Prompt>
      <div className="rounded-soft bg-ink/90 p-3 dark:bg-paper-2">
        <SceneStage
          label={`Your car is ${Math.round(gapMetres(s.gap))} metres behind a lorry at ${FOLLOW_KMH} km/h.`}
          metre={PM}
          shot={shot}
          ground={GROUND}
          cast={cast}
          playback={{
            key: `${drive}-${s.gap}`,
            duration: seconds,
            // Stands at the start until Count, and holds where the count
            // ended until the slider moves.
            paused: !counting,
          }}
          onClock={onClock}
          extras={(clock, tier) => (
            <>
              <RideAlong shot={shot} clock={clock} along={along} />
              <ShotLight box={shot.box} clock={clock} along={along} />
              <Roadside
                road={ROAD}
                items={ROADSIDE}
                tier={tier}
                clock={clock}
                signs={SIGNS}
              />
              {/* the post beside the road: the fixed mark you count from,
                  on your side's shoulder so the lorry never hides it; lit
                  up while the count is at 0 */}
              <CountPost road={ROAD} x={post} lit={count === 0} />
            </>
          )}
        />
        <div
          className="mt-2 flex min-h-11 items-center gap-3 text-white"
          aria-live="polite"
        >
          {counting ? (
            <>
              <span className="font-display text-[34px] leading-none font-semibold tabular-nums">
                {count}
              </span>
              <span className="text-[14px] font-semibold opacity-90">
                {count === 0
                  ? "The post passes the lorry: start counting."
                  : `One thousand and ${WORDS[count] ?? count}...`}
              </span>
            </>
          ) : shown !== null ? (
            <>
              <span className="font-display text-[34px] leading-none font-semibold tabular-nums">
                {shown}
              </span>
              <span
                className={cn(
                  "text-[14.5px] font-semibold",
                  verdict === "close" ? "text-[#ff8a8f]" : "text-[#7be3ae]",
                )}
              >
                {shown === 1 ? "second" : "seconds"}.{" "}
                {verdict === "close"
                  ? "You reached the post too soon."
                  : "Far enough back: the count was done first."}
              </span>
            </>
          ) : (
            <span className="text-[14px] font-semibold opacity-90">
              Both of you at {FOLLOW_KMH} km/h. Press Count and watch the post.
            </span>
          )}
        </div>
      </div>

      <div className="flex flex-col gap-2">
        <div className="flex items-baseline justify-between">
          <span className="text-[15px] font-bold text-ink">
            Behind the lorry
          </span>
          <span className="font-display text-[28px] leading-none font-semibold text-ink">
            {Math.round(gapMetres(s.gap))}{" "}
            <span className="text-[15px]">m</span>
          </span>
        </div>
        <Slider
          min={MIN}
          max={MAX}
          step={1}
          value={[s.gap]}
          disabled={counting || !active}
          thumbLabel="Distance behind the lorry"
          valueText={(g) => `${Math.round(gapMetres(g))} metres`}
          onValueChange={([v]) => {
            if (v === undefined) return;
            setShown(null);
            // Everyone back to the start.
            setDrive(0);
            const next = { ...latestS.current, gap: v };
            latestS.current = next;
            setS(next);
            save(next);
          }}
        />
      </div>
      <Button
        type="button"
        variant="rush"
        size="lg"
        disabled={!active || counting}
        onClick={run}
      >
        {counting ? "Counting..." : "Count"}
      </Button>
      <p className="m-0 text-[12.5px] text-ink-2">
        The count runs in real time: this is how long four seconds feels.
      </p>
    </div>
  );
}

// ---- challenge: something falls off the lorry --------------------------------

type ChallengeState = {
  gap: number;
  misses: number;
  phase: "choosing" | "watching" | "wrong" | "done";
};

function Challenge({
  surface,
  why,
  children,
}: {
  surface: Surface;
  why?: string;
  children?: React.ReactNode;
}) {
  const block = useBlock();
  const [s, setS] = React.useState<ChallengeState>(
    () =>
      (block.savedState as ChallengeState | undefined) ?? {
        gap: 2,
        misses: 0,
        phase: "choosing",
      },
  );
  const [run, setRun] = React.useState(0);
  const { active, result, complete, setFooter, save, sound } = block;
  const stop = stoppingDistance(FOLLOW_KMH, surface);
  const have = gapMetres(s.gap);
  const inTime = stopsInGap(s.gap, surface);
  const update = (next: ChallengeState) => {
    setS(next);
    save(next);
  };

  const runKey = `${run}-${s.gap}-${s.phase === "choosing" ? "set" : "go"}`;
  // The moves are the physics' (`following-physics.ts`), played live: you
  // react, then brake as the lesson's model does; the lorry drives on; hit
  // the crate and it is shoved along.
  const physics = useLiveRun(`${s.gap}:${surface}`, () =>
    gapPlan(s.gap, surface),
  )!;
  const hitAt = hitOf(physics);
  // The verdict waits for the drive: the stop (or the hit) plays first, and
  // the run says when it has (`onMoment`), as the picture shows it.
  const verdict = React.useRef<(() => void) | null>(null);
  const timer = React.useRef(0);
  React.useEffect(() => () => window.clearTimeout(timer.current), []);
  const onMoment = React.useCallback(() => {
    const land = verdict.current;
    verdict.current = null;
    if (!land) return;
    // A moment after a hit (the crate shoved on), a beat after a stop.
    const after = hitOf(physics) !== null ? 900 : 300;
    timer.current = window.setTimeout(land, after);
  }, [physics]);

  const judge = React.useCallback(() => {
    if (inTime) {
      cue(sound, "correct");
      update({ ...s, phase: "done" });
      complete(
        {
          score: trueFalseScore(s.misses),
          tries: s.misses + 1,
          revealed: false,
        },
        {
          tone: "right",
          title: "Stopped in time.",
          message: `You needed ${Math.round(stop.total)} m and had ${Math.round(have)}: ${s.gap} seconds.`,
          why: block.test ? undefined : why,
        },
      );
    } else if (block.test) {
      // A road test: one go, then on.
      cue(sound, "wrong");
      update({ ...s, phase: "done", misses: s.misses + 1 });
      complete(
        { score: 0, tries: 1, revealed: false },
        {
          tone: "wrong",
          title: "Not this time.",
          message: `You needed ${Math.round(stop.total)} m to stop. At ${s.gap} ${s.gap === 1 ? "second" : "seconds"} you had ${Math.round(have)}.`,
        },
      );
    } else {
      cue(sound, "wrong");
      update({ ...s, phase: "wrong", misses: s.misses + 1 });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [s, inTime, sound, complete, why, stop.total, have, block.test]);

  const go = React.useCallback(() => {
    if (s.phase !== "choosing") return;
    setRun((r) => r + 1);
    update({ ...s, phase: "watching" });
    setFooter({ tone: "neutral", title: "Watch…" });
    // Until the car is at rest (or a moment after it hits the crate).
    if (block.preview) judgeLatest.current();
    else verdict.current = () => judgeLatest.current();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [s, surface, setFooter, block.preview]);
  const judgeLatest = React.useRef(judge);
  React.useLayoutEffect(() => {
    judgeLatest.current = judge;
  });
  // The footer's button is set once per phase; it always presses with the
  // latest picture (a stage that settled after the footer was set).
  const goLatest = React.useRef(go);
  React.useLayoutEffect(() => {
    goLatest.current = go;
  });

  React.useEffect(() => {
    if (!active || result) return;
    if (s.phase === "choosing") {
      setFooter({
        tone: "neutral",
        message: "Set your gap, then go.",
        primary: { label: "Go", onClick: () => goLatest.current() },
      });
    } else if (s.phase === "wrong") {
      const safe = smallestSafeGap(surface);
      setFooter({
        tone: "wrong",
        title: "Too close for this road.",
        message: `You needed ${Math.round(stop.total)} m to stop. At ${s.gap} ${s.gap === 1 ? "second" : "seconds"} you had ${Math.round(have)}.`,
        why,
        primary: {
          label: "Try again",
          onClick: () => update({ ...s, phase: "choosing" }),
        },
        secondary:
          s.misses >= 2 && safe
            ? {
                label: "Show me",
                onClick: () => {
                  setRun((r) => r + 1);
                  update({ ...s, gap: safe, phase: "done" });
                  complete(
                    { score: 0, tries: s.misses, revealed: true },
                    {
                      tone: "neutral",
                      title: "Here it is.",
                      message: `At ${safe} seconds you have ${Math.round(gapMetres(safe))} m, and you stop in ${Math.round(stop.total)}.`,
                      why,
                    },
                  );
                },
              }
            : undefined,
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, result, s.phase, s.misses, go]);

  const played = s.phase !== "choosing" || block.settled;
  const moving = played && run > 0;
  const crate = FRONT + have;
  const thinkEnd = FRONT + stop.thinking;
  const stopAt = FRONT + stop.total;
  const hit = played && !inTime;
  // The strips keep time with the physics, and run to where the car really
  // ends up (a car that hits the crate slides on with it, as far as it goes).
  const rest = inTime ? Math.min(stopAt, crate) : stopAt + 30;
  const cast = React.useMemo<CastMember[]>(
    () => [
      {
        id: "lorry",
        look: { vehicle: "lorry" },
        kind: "lorry",
        track: physics.tracks.lorry!,
        pose: physics.poses.lorry,
      },
      {
        id: "you",
        look: { vehicle: "you" },
        kind: "car",
        track: physics.tracks.you!,
        pose: physics.poses.you,
      },
    ],
    [physics],
  );
  // Your car's front at a moment of the run (m).
  const front = React.useMemo(() => {
    const scratch = emptyPose();
    return (t: number) =>
      poseAt(physics.tracks.you!, undefined, t, scratch, PM).x + CAR / 2;
  }, [physics]);
  const crateAt = React.useMemo(() => {
    const scratch = emptyPose();
    return (t: number) => {
      const p = poseAt(physics.tracks.crate!, undefined, t, scratch, PM);
      return { x: p.x, z: p.z };
    };
  }, [physics]);
  // The view: from behind your car to the crate (and the lorry that drops
  // it), or to where you stop, whichever is farther.
  const shot = React.useMemo(
    () => shotTo(Math.max(crate + CRATE / PM + LORRY + 3, stopAt + 4)),
    [crate, stopAt],
  );
  const wet = surface === "wet";

  return (
    <div className="flex flex-col gap-4">
      <Prompt>{children}</Prompt>
      <div className="relative rounded-soft bg-ink/90 p-3 dark:bg-paper-2">
        <SceneStage
          cue={
            active && !result && s.phase === "choosing"
              ? { text: "Set your gap below, then tap Go", point: "down" }
              : null
          }
          label={
            played
              ? `With a gap of ${s.gap} seconds you ${inTime ? "stop before" : "hit"} the crate.`
              : `Your car is ${s.gap} seconds behind a lorry on a wet road.`
          }
          metre={PM}
          shot={shot}
          ground={GROUND}
          cast={cast}
          run={physics}
          playback={{
            key: runKey,
            duration: physics.seconds,
            finished: played && !moving,
            paused: !played,
          }}
          onMoment={onMoment}
          flag={moving ? undefined : null}
          flagSlot={(flag) => (
            <SceneFlag delay={flag.delay}>{flag.text}</SceneFlag>
          )}
          extras={(clock, tier) => (
            <>
              <ShotLight box={shot.box} />
              <Roadside
                road={ROAD}
                items={ROADSIDE}
                tier={tier}
                clock={clock}
                signs={SIGNS}
              />
              <Weather wet={wet} box={shot.box} road={TAR} tier={tier} />
              {/* the road you used: grey while you react, red while you
                  brake, as the car covers it */}
              {played ? (
                <group key={`bars-${runKey}`}>
                  <RoadStrip
                    clock={clock}
                    from={FRONT}
                    to={Math.min(thinkEnd, rest)}
                    reach={front}
                    z={ROAD.lane}
                    width={0.9}
                    colour="#9aa0a6"
                    outline
                  />
                  <RoadStrip
                    clock={clock}
                    from={Math.min(thinkEnd, rest)}
                    to={rest}
                    reach={front}
                    z={ROAD.lane}
                    width={0.9}
                    colour="#e5484d"
                    outline
                  />
                </group>
              ) : null}
              <Crate
                track={physics.tracks.crate!}
                clock={clock}
                shown={played}
                size={CRATE / PM}
              />
              {/* the "!" rides with the crate as it is shoved along */}
              {hit && hitAt !== null ? (
                <Words
                  text="!"
                  alert
                  x={crate}
                  z={ROAD.lane}
                  y={2}
                  size={1.3}
                  clock={clock}
                  from={hitAt}
                  follow={crateAt}
                />
              ) : null}
            </>
          )}
        />
        <div className="mt-2 flex min-h-[2.6rem] flex-wrap content-start gap-x-4 gap-y-1 text-[13.5px] font-semibold text-white">
          {played ? (
            <>
              <span className="flex items-center gap-1.5">
                <span className="size-3 rounded-sm bg-[#9aa0a6]" />
                Thinking {Math.round(stop.thinking)} m
              </span>
              <span className="flex items-center gap-1.5">
                <span className="size-3 rounded-sm bg-[#e5484d]" />
                Braking {Math.round(stop.braking)} m
              </span>
              {s.phase === "watching" ? null : (
                <span className={cn("ml-auto", hit && "text-[#ff8a8f]")}>
                  {hit
                    ? `${Math.round(stop.total) - Math.round(have)} m short`
                    : `${Math.round(have - stop.total)} m to spare`}
                </span>
              )}
            </>
          ) : (
            <span>
              {FOLLOW_KMH} km/h behind a lorry.{" "}
              {surface === "wet" ? "It is raining." : "A dry road."}
            </span>
          )}
        </div>
      </div>

      <div className="flex flex-col gap-2">
        <div className="flex items-baseline justify-between">
          <span className="text-[15px] font-bold text-ink">Your gap</span>
          <span className="font-display text-[28px] leading-none font-semibold text-ink">
            {s.gap}{" "}
            <span className="text-[15px]">
              {s.gap === 1 ? "second" : "seconds"}
            </span>
          </span>
        </div>
        <Slider
          min={MIN}
          max={MAX}
          step={1}
          value={[s.gap]}
          disabled={!active || s.phase !== "choosing" || Boolean(result)}
          thumbLabel="Your gap in seconds"
          valueText={(g) => `${g} seconds, ${Math.round(gapMetres(g))} metres`}
          onValueChange={([v]) => {
            if (v === undefined) return;
            update({ ...s, gap: v });
          }}
        />
      </div>
      <p className="m-0 text-[12.5px] text-ink-2">
        An illustration: real stopping depends on your car, tyres and road.
      </p>
    </div>
  );
}

export function FollowingGapLab({
  mode = "explore",
  surface = "wet",
  why,
  children,
}: {
  id: string;
  mode?: "explore" | "challenge";
  surface?: Surface;
  why?: string;
  children?: React.ReactNode;
}) {
  return mode === "challenge" ? (
    <Challenge surface={surface} why={why}>
      {children}
    </Challenge>
  ) : (
    <Explore>{children}</Explore>
  );
}
