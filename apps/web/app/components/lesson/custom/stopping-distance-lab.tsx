/**
 * The stopping-distance lab (lesson 6.2), a custom block, in 3D on the
 * scenes' stage (`SceneStage`): a speed slider, a Brake button, and a
 * long straight Kenyan road past a trading centre, a matatu stopped at
 * its stage ahead. The road your car covers is painted in two colours as
 * it goes, grey while the driver reacts and red while the brakes work.
 *
 * - `mode="explore"`: brake at three speeds of your choice (not scored).
 * - `mode="conditions"`: switch the road to wet and the tyres to worn, and
 *   watch which colour grows (not scored).
 * - `mode="driver"`: the same speed, braked as an alert driver, after a few
 *   drinks, tired, or glancing at a phone: only the grey (thinking) part
 *   grows (not scored; done after three different drivers).
 * - `mode="challenge"`: a wet road and a matatu `hazardAt` metres ahead; pick
 *   a speed, then Brake. Hidden until you commit, so it is a real call.
 *   `driver` sets who is driving (a challenge after a few drinks).
 *
 * Explore and driver keep the last runs as faint strips beside the new
 * one, so speeds (or drivers) sit side by side.
 */

import { Slider } from "@workspace/ui/components/ui/slider";
import {
  ToggleGroup,
  ToggleGroupItem,
} from "@workspace/ui/components/ui/toggle-group";
import { cn } from "@workspace/ui/lib/utils";
import * as React from "react";

import { trueFalseScore } from "~/lib/lesson/score";
import { KIND, POSE_STRIDE, restHeight } from "~/lib/lesson/sim/drive";
import type { Key, Track } from "~/lib/lesson/sim/track";
import {
  DRIVER_LABEL,
  type DriverState,
  fastestSafe,
  stoppingDistance,
  type Surface,
  type Tyres,
} from "~/lib/lesson/stopping";
import { playSfx } from "~/lib/sounds";

import { Prompt } from "../kit/parts";
import { cue } from "../kit/use-question";
import { useBlock } from "../lesson-runtime";
import type { Shot } from "../world3d/camera";
import type { CastMember } from "../world3d/cast";
import type { RoadSignSpot } from "../world3d/chart-sign";
import {
  kenyanRoadside,
  labGround,
  type LabRoad,
  roadEdges,
  Roadside,
  RoadStrip,
  ShotLight,
  useClockWait,
  Words,
} from "../world3d/lab-road";
import { SceneFlag } from "../world3d/scene-flag";
import { SceneStage } from "../world3d/scene-stage";
import { Weather } from "../world3d/weather";

type Mode = "explore" | "conditions" | "driver" | "challenge";

/** A drive already braked, kept as a faint strip beside the next. */
type Run = {
  speed: number;
  surface: Surface;
  tyres: Tyres;
  driver: DriverState;
};

const DRIVERS: readonly DriverState[] = ["alert", "drinks", "tired", "phone"];
/** How many earlier runs stay on the road. */
const GHOSTS = 3;

type LabState = {
  speed: number;
  surface: Surface;
  tyres: Tyres;
  /** Speeds braked at (explore), conditions tried, the challenge's misses. */
  tried: number[];
  changed: ("surface" | "tyres")[];
  braked: boolean;
  misses: number;
  phase: "trying" | "watching" | "wrong" | "done";
  /**
   * Brake presses so far: one drive per press. The verdict landing (a
   * miss counted) must not restart the drive, or the car jumps back to the
   * start just after the crash.
   */
  runs?: number;
  /** Who is driving (driver mode, or a challenge's `driver`). */
  driver?: DriverState;
  /** Drivers braked as so far (driver mode). */
  drivers?: DriverState[];
  /** Every drive braked, oldest first: the last few stay as faint strips. */
  history?: Run[];
};

const SPEEDS = [30, 40, 50, 60, 70, 80, 90, 100];

/**
 * The road, in metres (the scene's units: `metre` 1): your lane the far
 * one, your car's nose at `ORIGIN`, where every distance is measured from.
 */
const ROAD: LabRoad = { length: 240, lane: 30 };
const EDGES = roadEdges(ROAD);
const ORIGIN = 14;
const CAR = KIND.car.length;
const MATATU = KIND.matatu.length;
/** The trading centre the matatu stops at, and the road's roadside. */
const TOWNS = [[ORIGIN + 22, ORIGIN + 74]] as const;
const ROADSIDE = kenyanRoadside(ROAD, -30, ROAD.length + 40, TOWNS, 3);
const GROUND = labGround(ROAD, TOWNS);
/**
 * The chart's signs by the road: the town's 50 limit as you come in, and
 * the bus stop where the matatu has pulled in (just past its front).
 */
function signsFor(hazardAt: number): RoadSignSpot[] {
  return [
    {
      slug: "speed-limit",
      x: ORIGIN + 15,
      width: 0.75,
      caption: "50 from here",
    },
    {
      slug: "bus-stop",
      x: ORIGIN + hazardAt + MATATU + 1.5,
      width: 0.9,
      caption: "Bus stop: matatus pull in",
    },
  ];
}
/** The tar in view, for a wet road's film. */
const TAR = {
  x0: -40,
  x1: ROAD.length + 40,
  z0: EDGES.far,
  z1: EDGES.near,
};
/** The longest stop the lab draws whole (m); a longer one runs on out of view. */
const FARTHEST = 124;

/** A key of a pose (`POSE_STRIDE` numbers): the body's height, pitch, roll, wheels, steering, brake lamps. */
const poseKey = (
  kind: "car" | "matatu",
  pitch: number,
  spin: number,
  braking: boolean,
) => [restHeight(kind), pitch, 0, spin, 0, braking ? 1 : 0];

/** Your car standing at the start, in its lane. */
const PARKED: Track = [
  { t: 0, x: ORIGIN - CAR / 2, y: ROAD.lane, r: 0 },
  { t: 1, x: ORIGIN - CAR / 2, y: ROAD.lane, r: 0 },
];
const PARKED_POSE = [
  ...poseKey("car", 0, 0, false),
  ...poseKey("car", 0, 0, false),
];

/** The matatu stopped at its stage, its brake lamps lit. */
function standing(hazardAt: number, seconds: number, crashAt: number | null) {
  const x = ORIGIN + hazardAt + MATATU / 2;
  const track: Key[] = [];
  const pose: number[] = [];
  const shove = (t: number) => {
    if (crashAt === null || t < crashAt) return 0;
    const k = Math.min(1, (t - crashAt) / 0.35);
    return 0.9 * (1 - (1 - k) ** 3);
  };
  const end = Math.max(seconds, 1);
  for (let t = 0; t <= end + 1e-6; t += 1 / 30) {
    const s = shove(t);
    const jolt =
      crashAt !== null && t >= crashAt && t < crashAt + 0.4
        ? Math.sin(((t - crashAt) / 0.4) * Math.PI) * 0.05
        : 0;
    track.push({ t: Math.round(t * 100) / 100, x: x + s, y: ROAD.lane, r: 0 });
    pose.push(...poseKey("matatu", jolt, 0, true));
  }
  return { track, pose };
}

/**
 * The stop as a track: `speed` km/h through `thinking` metres, then braking
 * evenly to rest after `braking` more; when that is past the matatu
 * (`hazardAt` metres), it stops against it and `crashAt` says when. The
 * pose dips the nose and lights the brake lamps once the brakes are on.
 * `seconds` runs on until the whole stop is painted (`stopAfter`), past a
 * crash too, so the strips show the road the stop needed.
 */
function driveOut(
  speed: number,
  thinking: number,
  braking: number,
  hazardAt: number,
) {
  const v = speed / 3.6;
  const react = thinking / v;
  const decel = (v * v) / (2 * braking);
  const stopAfter = react + v / decel;
  const limit = hazardAt ? hazardAt : Infinity;
  const track: Key[] = [];
  const pose: number[] = [];
  let crashAt: number | null = null;
  const step = 1 / 30;
  const free = (time: number) =>
    time <= react
      ? v * time
      : thinking + v * (time - react) - 0.5 * decel * (time - react) ** 2;
  const dive = (t: number) => {
    if (t < react) return 0;
    if (t < stopAfter) return -0.04 * Math.min(1, (t - react) / 0.2);
    // Rocks back once stopped.
    const k = (t - stopAfter) / 0.35;
    return k < 1 ? -0.04 * (1 - k) + Math.sin(k * Math.PI) * 0.012 : 0;
  };
  for (let t = 0; ; t += step) {
    const done = t >= stopAfter;
    const time = Math.min(t, stopAfter);
    let d = free(time);
    if (d >= limit) {
      d = limit;
      crashAt ??= Math.round(t * 100) / 100;
    }
    track.push({
      t: Math.round(t * 100) / 100,
      x: Math.round((ORIGIN - CAR / 2 + d) * 1000) / 1000,
      y: ROAD.lane,
      r: 0,
    });
    pose.push(
      ...poseKey(
        "car",
        crashAt === null ? dive(t) : 0,
        -d / KIND.car.wheel,
        t >= react,
      ),
    );
    if (done || crashAt !== null) break;
  }
  // A beat at rest, so the end shows before anything moves on.
  const last = track.at(-1)!;
  const rest = Math.round((last.t + 0.6) * 100) / 100;
  track.push({ ...last, t: rest });
  pose.push(...pose.slice(-POSE_STRIDE));
  return {
    track,
    pose,
    seconds: Math.max(rest, stopAfter + 0.3),
    crashAt,
    /** When the car came to rest (or hit the matatu). */
    stopped: last.t,
    /** Where the nose would be, with nothing in the way (m from `ORIGIN`). */
    reach: (t: number) => free(Math.min(Math.max(0, t), stopAfter)),
  };
}

/** The view: the start, the matatu and every stop the mode can make, long and low. */
function shotFor(mode: Mode, hazardAt: number, stopLongest: number): Shot {
  const ahead =
    mode === "challenge"
      ? hazardAt + MATATU + 3
      : Math.min(FARTHEST, Math.max(hazardAt + MATATU + 3, stopLongest + 3));
  return {
    box: {
      x0: ORIGIN - CAR - 2,
      x1: ORIGIN + ahead,
      z0: EDGES.far - 3,
      z1: EDGES.near + 0.5,
    },
    tall: 2.5,
    yaw: -74,
    pitch: 11,
    trim: 0.05,
  };
}

export function StoppingDistanceLab({
  mode = "explore",
  hazardAt = 30,
  driver: startDriver = "alert",
  speed: startSpeed,
  why,
  children,
}: {
  id: string;
  mode?: Mode;
  hazardAt?: number;
  /** Who is driving at the start (a challenge after a few drinks). */
  driver?: DriverState;
  /** The speed the slider starts at (km/h): the case the lesson asked about. */
  speed?: number;
  why?: string;
  /**
   * The question, as the four-second lab takes it: so the block reads on
   * its own in a road test or Review, away from the lesson around it.
   */
  children?: React.ReactNode;
}) {
  const block = useBlock();
  const [s, setS] = React.useState<LabState>(
    () =>
      (block.savedState as LabState | undefined) ?? {
        speed: startSpeed ?? (mode === "challenge" ? 80 : 50),
        surface: mode === "challenge" ? "wet" : "dry",
        tyres: "good",
        tried: [],
        changed: [],
        braked: false,
        misses: 0,
        phase: "trying",
        driver: startDriver,
      },
  );
  const { active, result, complete, setFooter, save, sound } = block;
  const driver = s.driver ?? startDriver;
  const stop = stoppingDistance(s.speed, s.surface, s.tyres, driver);
  const stopsInTime = stop.total < hazardAt;
  const update = (next: LabState) => {
    setS(next);
    save(next);
  };

  // The latest state, for Brake in the footer (saved outside the setter:
  // saving updates the lesson, which must not happen while rendering).
  const latestS = React.useRef(s);
  React.useLayoutEffect(() => {
    latestS.current = s;
  });
  const brake = React.useCallback(() => {
    if (sound) playSfx("whoosh");
    const prev = latestS.current;
    const who = prev.driver ?? startDriver;
    const next: LabState = {
      ...prev,
      braked: true,
      runs: (prev.runs ?? 0) + 1,
      tried: prev.tried.includes(prev.speed)
        ? prev.tried
        : [...prev.tried, prev.speed],
      drivers: (prev.drivers ?? []).includes(who)
        ? prev.drivers
        : [...(prev.drivers ?? []), who],
      history: [
        ...(prev.history ?? []),
        {
          speed: prev.speed,
          surface: prev.surface,
          tyres: prev.tyres,
          driver: who,
        },
      ],
    };
    latestS.current = next;
    setS(next);
    save(next);
  }, [sound, save, startDriver]);

  // Explore and conditions: done once the learner has seen enough.
  const explored =
    mode === "explore"
      ? s.tried.length >= 3
      : mode === "conditions"
        ? s.changed.length >= 2 && s.braked
        : mode === "driver"
          ? (s.drivers?.length ?? 0) >= 3
          : false;

  React.useEffect(() => {
    if (!active || result || mode === "challenge") return;
    if (explored) {
      complete(
        { score: 100, tries: s.tried.length, revealed: false },
        {
          tone: "neutral",
          title:
            mode === "driver"
              ? "Look at the grey."
              : "Look at the two colours.",
          message:
            mode === "explore"
              ? "Both grew as you went faster. Which grew more?"
              : mode === "driver"
                ? "Only the grey grew: the brakes were the same, the driver was slower to use them."
                : "The wet road and the worn tyres only stretched one colour.",
        },
      );
    } else {
      // Brake sits where every lab and task puts its button: the footer.
      setFooter({
        tone: "neutral",
        message:
          mode === "explore"
            ? `Brake at three different speeds (${s.tried.length} of 3).`
            : mode === "driver"
              ? `Brake as three different drivers (${s.drivers?.length ?? 0} of 3).`
              : "Switch the road and the tyres, then brake.",
        primary: { label: "Brake", onClick: () => brakeLatest.current() },
      });
    }
  }, [
    active,
    result,
    mode,
    explored,
    s.tried.length,
    s.drivers?.length,
    complete,
    setFooter,
  ]);

  // The picture's clock (seconds into the drive), and whether it is drawn.
  const now = React.useRef<(() => number) | null>(null);
  const drawn = React.useRef(false);
  const onClock = React.useCallback((read: () => number) => {
    now.current = read;
  }, []);
  const onReady = React.useCallback(() => {
    drawn.current = true;
  }, []);
  const runKey = `${s.speed}-${s.surface}-${s.tyres}-${s.braked || block.settled}-${s.runs ?? 0}`;
  const waitFor = useClockWait(now, drawn, runKey);

  // Challenge: Brake is the check. The car drives the stop out first
  // ("Watch…"); the verdict lands once the picture shows it at rest. A
  // road test gets one go.
  const judge = React.useCallback(() => {
    const next = { ...s, braked: true, runs: (s.runs ?? 0) + 1 };
    const total = Math.round(stop.total);
    const run = driveOut(s.speed, stop.thinking, stop.braking, hazardAt);
    update({ ...next, phase: "watching" });
    setFooter({ tone: "neutral", title: "Watch…" });
    waitFor(
      block.preview ? 0 : (run.crashAt ?? run.stopped),
      () => {
        if (stopsInTime) {
          cue(sound, "correct");
          update({ ...next, phase: "done" });
          complete(
            {
              score: trueFalseScore(s.misses),
              tries: s.misses + 1,
              revealed: false,
            },
            {
              tone: "right",
              title: "Stopped in time.",
              message: `You needed ${total} m and had ${hazardAt}.`,
              why: block.test ? undefined : why,
            },
          );
          return;
        }
        cue(sound, "wrong");
        if (block.test) {
          update({ ...next, phase: "done", misses: s.misses + 1 });
          complete(
            { score: 0, tries: 1, revealed: false },
            {
              tone: "wrong",
              title: "Not this time.",
              message: `You needed ${total} m. The matatu was ${hazardAt} m away.`,
            },
          );
          return;
        }
        update({ ...next, phase: "wrong", misses: s.misses + 1 });
      },
      block.preview ? 0 : 500,
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [s, stopsInTime, stop, hazardAt, sound, complete, why, block.test]);
  const judgeLatest = React.useRef(judge);
  React.useLayoutEffect(() => {
    judgeLatest.current = judge;
  });
  const brakeLatest = React.useRef(brake);
  React.useLayoutEffect(() => {
    brakeLatest.current = brake;
  });

  React.useEffect(() => {
    if (!active || result || mode !== "challenge") return;
    if (s.phase === "trying") {
      setFooter({
        tone: "neutral",
        message: "Pick your speed, then brake.",
        primary: { label: "Brake", onClick: () => judgeLatest.current() },
      });
    } else if (s.phase === "wrong") {
      const safe = fastestSafe(SPEEDS, hazardAt, s.surface, s.tyres);
      setFooter({
        tone: "wrong",
        title: "Too fast for this road.",
        message: `You needed ${Math.round(stop.total)} m. The matatu was ${hazardAt} m away.`,
        why,
        primary: {
          label: "Try again",
          onClick: () => update({ ...s, braked: false, phase: "trying" }),
        },
        secondary:
          s.misses >= 2 && safe
            ? {
                label: "Show me",
                onClick: () => {
                  update({ ...s, speed: safe, braked: true, phase: "done" });
                  complete(
                    { score: 0, tries: s.misses, revealed: true },
                    {
                      tone: "neutral",
                      title: "Here it is.",
                      message: `At ${safe} km/h on this road you stop in ${Math.round(stoppingDistance(safe, s.surface, s.tyres).total)} m.`,
                      why,
                    },
                  );
                },
              }
            : undefined,
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, result, mode, s.phase, s.misses]);

  const locked = !active || Boolean(result) || s.phase !== "trying";
  const show = s.braked || block.settled;

  // The stop, driven out: steady through the thinking distance, then
  // braking to rest, or into the matatu when the stop is longer than the gap.
  const drive = React.useMemo(
    () => driveOut(s.speed, stop.thinking, stop.braking, hazardAt),
    [s.speed, stop.thinking, stop.braking, hazardAt],
  );
  const matatu = React.useMemo(
    () =>
      standing(hazardAt, show ? drive.seconds : 1, show ? drive.crashAt : null),
    [hazardAt, show, drive],
  );
  const cast = React.useMemo<CastMember[]>(
    () => [
      {
        id: "you",
        look: { vehicle: "you" },
        kind: "car",
        track: show ? drive.track : PARKED,
        pose: show ? drive.pose : PARKED_POSE,
      },
      // the matatu, `hazardAt` metres beyond your nose
      ...(mode === "challenge" || hazardAt
        ? [
            {
              id: "matatu",
              look: { vehicle: "matatu" },
              kind: "matatu",
              track: matatu.track,
              pose: matatu.pose,
            } satisfies CastMember,
          ]
        : []),
    ],
    [show, drive, matatu, mode, hazardAt],
  );
  const shot = React.useMemo(() => {
    const longest =
      mode === "conditions"
        ? stoppingDistance(100, "wet", "worn")
        : mode === "driver"
          ? stoppingDistance(100, "dry", "good", "phone")
          : stoppingDistance(100, "dry", "good", startDriver);
    return shotFor(mode, hazardAt, longest.total);
  }, [mode, hazardAt, startDriver]);
  // Waiting passengers at the matatu's stage.
  const standingBy = React.useMemo(
    () =>
      hazardAt
        ? [
            {
              name: "woman2-stand" as const,
              x: ORIGIN + hazardAt + 1.2,
              y: EDGES.far - 1.6,
              heading: 75,
            },
            {
              name: "man-stand" as const,
              x: ORIGIN + hazardAt + 2.6,
              y: EDGES.far - 2.1,
              heading: 110,
            },
          ]
        : [],
    [hazardAt],
  );

  const hitAt = show ? drive.crashAt : null;
  // The runs before this one, newest first, as faint strips beside it.
  const ghosts =
    mode === "explore" || mode === "driver"
      ? (s.history ?? [])
          .slice(0, show ? -1 : undefined)
          .slice(-GHOSTS)
          .reverse()
          .map((run) => ({
            run,
            stop: stoppingDistance(
              run.speed,
              run.surface,
              run.tyres,
              run.driver,
            ),
          }))
      : [];
  const ghostName = (run: Run) =>
    mode === "driver" ? DRIVER_LABEL[run.driver] : `${run.speed} km/h`;
  const wet = s.surface === "wet";

  return (
    <div className="lt-gap flex flex-col">
      {children ? <Prompt>{children}</Prompt> : null}
      <div className="relative rounded-soft bg-ink/90 p-3 dark:bg-paper-2">
        <SceneStage
          label={
            show
              ? `At ${s.speed} km/h the car travels ${Math.round(stop.thinking)} metres while you react and ${Math.round(stop.braking)} metres while it brakes.`
              : "The road ahead, with a matatu stopped on it."
          }
          metre={1}
          shot={shot}
          ground={GROUND}
          cast={cast}
          standing={standingBy}
          playback={{
            key: runKey,
            duration: show ? drive.seconds : 1,
            finished: block.settled && !s.braked,
          }}
          onClock={onClock}
          onReady={onReady}
          flag={hitAt !== null ? { text: "Crash", at: hitAt } : null}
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
                signs={signsFor(hazardAt)}
              />
              <Weather wet={wet} box={shot.box} road={TAR} tier={tier} />
              {/* the strips, in your lane from your nose: grey while you
                  react, red while the brakes work, as the car covers them */}
              {show ? (
                <group
                  key={`bars-${s.speed}-${s.surface}-${s.tyres}-${driver}-${s.runs ?? 0}`}
                >
                  <RoadStrip
                    clock={clock}
                    from={ORIGIN}
                    to={ORIGIN + stop.thinking}
                    reach={(t) => ORIGIN + drive.reach(t)}
                    z={ROAD.lane}
                    width={1.1}
                    colour="#c9ced4"
                    outline
                  />
                  <RoadStrip
                    clock={clock}
                    from={ORIGIN + stop.thinking}
                    to={ORIGIN + stop.total}
                    reach={(t) => ORIGIN + drive.reach(t)}
                    z={ROAD.lane}
                    width={1.1}
                    colour="#e5484d"
                    outline
                  />
                </group>
              ) : null}
              {/* the runs before, faint, beside the new one */}
              {ghosts.map(({ run, stop: g }, i) => {
                const z = ROAD.lane + 1.2 + i * 0.42;
                const opacity = 0.75 - i * 0.15;
                return (
                  <group key={`ghost-${i}-${run.speed}-${run.driver}`}>
                    <RoadStrip
                      clock={clock}
                      from={ORIGIN}
                      to={ORIGIN + g.thinking}
                      z={z}
                      width={0.32}
                      colour="#c9ced4"
                      opacity={opacity}
                    />
                    <RoadStrip
                      clock={clock}
                      from={ORIGIN + g.thinking}
                      to={ORIGIN + g.total}
                      z={z}
                      width={0.32}
                      colour="#e5484d"
                      opacity={opacity}
                    />
                    <Words
                      text={
                        mode === "driver"
                          ? DRIVER_LABEL[run.driver]
                          : `${run.speed}`
                      }
                      x={ORIGIN + g.total + 1.6}
                      z={z + 0.6}
                      y={0.45}
                      size={0.7}
                      opacity={opacity + 0.2}
                    />
                  </group>
                );
              })}
            </>
          )}
        />
        {ghosts.length > 0 ? (
          <p className="m-0 mt-1 text-[12.5px] font-semibold text-white/75">
            Before:{" "}
            {ghosts
              .map(
                ({ run, stop: g }) =>
                  `${ghostName(run)} ${Math.round(g.total)} m`,
              )
              .join(" · ")}
          </p>
        ) : null}
        {/* Two lines kept for it either way, so nothing below moves. */}
        <div className="mt-2 flex min-h-[2.6rem] flex-wrap content-start gap-x-4 gap-y-1 text-[13.5px] font-semibold text-white">
          {show ? (
            <>
              <span className="flex items-center gap-1.5">
                <span className="size-3 rounded-sm bg-[#9aa0a6]" />
                Thinking {Math.round(stop.thinking)} m
              </span>
              <span className="flex items-center gap-1.5">
                <span className="size-3 rounded-sm bg-[#e5484d]" />
                Braking {Math.round(stop.braking)} m
              </span>
              <span
                className={cn(
                  "ml-auto",
                  hazardAt && !stopsInTime && "text-[#ff8a8f]",
                )}
              >
                Stops after {Math.round(stop.total)} m
              </span>
            </>
          ) : (
            <span>
              Matatu {hazardAt} m ahead.
              {s.surface === "wet" ? " Wet road." : " Dry road."}
            </span>
          )}
        </div>
      </div>

      <div className="flex flex-col gap-2">
        <div className="flex items-baseline justify-between">
          <span className="text-[15px] font-bold text-ink">Speed</span>
          <span className="font-display text-[28px] leading-none font-semibold text-ink">
            {s.speed} <span className="text-[15px]">km/h</span>
          </span>
        </div>
        <Slider
          min={30}
          max={100}
          step={10}
          value={[s.speed]}
          disabled={locked && mode === "challenge"}
          thumbLabel="Speed in km/h"
          valueText={(v) => `${v} kilometres an hour`}
          onValueChange={([v]) => {
            if (v === undefined) return;
            update({
              ...s,
              speed: v,
              braked: false,
            });
          }}
        />
      </div>

      {mode === "driver" ? (
        <div className="flex flex-col gap-1.5">
          <span className="text-[13px] font-bold text-ink-2">
            Who is driving
          </span>
          <ToggleGroup
            type="single"
            variant="outline"
            value={driver}
            disabled={!active}
            onValueChange={(v) => {
              if (!v) return;
              update({ ...s, driver: v as DriverState, braked: false });
            }}
            aria-label="Who is driving"
            className="grid w-full grid-cols-2"
          >
            {DRIVERS.map((d) => (
              <ToggleGroupItem key={d} value={d}>
                {DRIVER_LABEL[d]}
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
        </div>
      ) : null}

      {mode === "conditions" ? (
        <div className="grid grid-cols-2 gap-3">
          <div className="flex flex-col gap-1.5">
            <span className="text-[13px] font-bold text-ink-2">Road</span>
            <ToggleGroup
              type="single"
              variant="outline"
              value={s.surface}
              disabled={!active}
              onValueChange={(v) => {
                if (!v) return;
                // A new road is a new stop: brake again to see it.
                update({
                  ...s,
                  braked: false,
                  surface: v as Surface,
                  changed: s.changed.includes("surface")
                    ? s.changed
                    : [...s.changed, "surface"],
                });
              }}
              aria-label="Road"
              className="w-full"
            >
              <ToggleGroupItem value="dry" className="flex-1">
                Dry
              </ToggleGroupItem>
              <ToggleGroupItem value="wet" className="flex-1">
                Wet
              </ToggleGroupItem>
            </ToggleGroup>
          </div>
          <div className="flex flex-col gap-1.5">
            <span className="text-[13px] font-bold text-ink-2">Tyres</span>
            <ToggleGroup
              type="single"
              variant="outline"
              value={s.tyres}
              disabled={!active}
              onValueChange={(v) => {
                if (!v) return;
                update({
                  ...s,
                  braked: false,
                  tyres: v as Tyres,
                  changed: s.changed.includes("tyres")
                    ? s.changed
                    : [...s.changed, "tyres"],
                });
              }}
              aria-label="Tyres"
              className="w-full"
            >
              <ToggleGroupItem value="good" className="flex-1">
                Good
              </ToggleGroupItem>
              <ToggleGroupItem value="worn" className="flex-1">
                Worn
              </ToggleGroupItem>
            </ToggleGroup>
          </div>
        </div>
      ) : null}

      <p className="m-0 text-[12.5px] text-ink-2">
        An illustration: real stopping depends on your car, tyres and road.
      </p>
    </div>
  );
}
