/**
 * The stopping-distance lab (lesson 6.2), a custom block, on the scenes'
 * stage (`iso-stage.tsx`): a speed slider, a
 * Brake button, and the road the car covers painted in two colours, grey
 * while the driver reacts and red while the brakes work.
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
 * Explore and driver keep the last runs as faint bars under the new one,
 * so speeds (or drivers) sit side by side.
 */
import "./stopping-distance-lab.css";

import * as React from "react";

import { Slider } from "~/components/ui/slider";
import { ToggleGroup, ToggleGroupItem } from "~/components/ui/toggle-group";
import { trueFalseScore } from "~/lib/lesson/score";
import {
  DRIVER_LABEL,
  type DriverState,
  fastestSafe,
  stoppingDistance,
  type Surface,
  type Tyres,
} from "~/lib/lesson/stopping";
import { playSfx } from "~/lib/sounds";
import { cn } from "~/lib/utils";

import { Prompt } from "../kit/parts";
import { cue } from "../kit/use-question";
import { useBlock } from "../lesson-runtime";
import { Block, IsoStage, picturesOf, Thing, Vehicle } from "./iso-stage";
import { PHONE_YAW, roadView } from "./lab-frame";
import { GRASS, KERB, PAVEMENT, SceneFlag, TAR, YELLOW } from "./street-art";
import { usePhone } from "./use-phone";
import { useTracks } from "./use-tracks";

type Mode = "explore" | "conditions" | "driver" | "challenge";

/** A drive already braked, kept as a faint bar beside the next. */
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
  /** Every drive braked, oldest first: the last few stay as faint bars. */
  history?: Run[];
};

const SPEEDS = [30, 40, 50, 60, 70, 80, 90, 100];
const ROAD_METRES = 110;

/** The car and the matatu at full size, as the 3D picture draws them. */
const SCALE = 1;
/** Scene units a metre: the 110 m the lab measures over 392 units. */
const U = 392 / ROAD_METRES;
/** Your car's nose at the start, where every distance is measured from. */
const ORIGIN = 36;
const CAR_HALF = (39.1 * SCALE) / 2;
const MATATU_HALF = (49.1 * SCALE) / 2;
const MATATU_REAR = (hazardAt: number) => ORIGIN + hazardAt * U;
/** Your car standing at the start, in its lane. */
const PARKED = [
  { t: 0, x: ORIGIN - CAR_HALF, y: 29, r: 0 },
  { t: 1, x: ORIGIN - CAR_HALF, y: 29, r: 0 },
];

/**
 * The stop as a track: `speed` km/h through `thinking` metres, then braking
 * evenly to rest after `braking` more; when that is past the matatu
 * (`hazardAt` metres), it stops against it and `crashAt` says when.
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
  const track: { t: number; x: number; y: number; r: number }[] = [];
  let crashAt: number | null = null;
  const step = 1 / 30;
  for (let t = 0; ; t += step) {
    const done = t >= stopAfter;
    const time = Math.min(t, stopAfter);
    let d =
      time <= react
        ? v * time
        : thinking + v * (time - react) - 0.5 * decel * (time - react) ** 2;
    if (d >= limit) {
      d = limit;
      crashAt ??= Math.round(t * 100) / 100;
    }
    track.push({
      t: Math.round(t * 100) / 100,
      x: Math.round((ORIGIN - CAR_HALF + d * U) * 100) / 100,
      y: 29,
      r: 0,
    });
    if (done || crashAt !== null) break;
  }
  // A beat at rest, so the end shows before anything moves on.
  const last = track.at(-1)!;
  track.push({ ...last, t: Math.round((last.t + 0.6) * 100) / 100 });
  return { track, seconds: last.t + 0.6, crashAt };
}

/**
 * The road is laid out on the flat as the drawing from above was (400 by
 * 70, the road at y 18 to 52), seen from in front on a longer slab, and
 * the picture cut to the 110 m the lab measures.
 */
const YAW = 0;
const FLAT = { x: -160, y: -70, w: 720, h: 150 };

/**
 * On a phone the road turns into the picture over a deeper flat
 * (`lab-frame.ts`). Its view is the road's first 330 units (about 93 m,
 * every stop the lab draws).
 */
const PHONE_FLAT = { x: -160, y: -240, w: 720, h: 500 };

const FRAMES = {
  wide: { yaw: YAW, flat: FLAT, view: roadView(YAW, FLAT, [-4, 404], [0, 80]) },
  phone: {
    yaw: PHONE_YAW,
    flat: PHONE_FLAT,
    view: roadView(PHONE_YAW, PHONE_FLAT, [-4, 330], [0, 80]),
  },
};

/** Everything the lab draws, to fetch before it shows. */
const USES = {
  you: [0],
  matatu: [0],
  "house-a": [90],
  "house-c": [90],
  "tree-large": undefined,
  "tree-small": undefined,
  bush: undefined,
  lamp: [90],
};
export const PICTURES = [
  ...new Set([...picturesOf(YAW, USES), ...picturesOf(PHONE_YAW, USES)]),
];

/** The flat: grass, the road, raised pavements, the centre line. */
function Ground({ flat }: { flat: typeof FLAT }) {
  const left = flat.x;
  return (
    <g>
      <rect x={left} y={flat.y} width={flat.w} height={flat.h} fill={GRASS} />
      <rect x={left} y="18" width={flat.w} height="34" fill={TAR} />
      <Block
        x={left}
        y={8}
        w={flat.w}
        h={10}
        z={2}
        fill={PAVEMENT}
        side={KERB}
      />
      <Block
        x={left}
        y={52}
        w={flat.w}
        h={10}
        z={2}
        fill={PAVEMENT}
        side={KERB}
      />
      <line
        x1={left}
        y1="35"
        x2={left + flat.w}
        y2="35"
        stroke={YELLOW}
        strokeDasharray="12 10"
        strokeWidth="2"
      />
    </g>
  );
}

/** Houses and trees behind the road, a bush or two in front. */
function Roadside({ phone }: { phone: boolean }) {
  return (
    <g>
      <Thing name="tree-large" x={-10} y={-8} size={0.8} />
      <Thing name="house-a" x={60} y={-14} size={0.62} />
      <Thing name="tree-small" x={128} y={-2} size={0.85} />
      <Thing name="house-c" x={196} y={-14} size={0.62} />
      <Thing name="lamp" x={262} y={8} size={0.8} />
      <Thing name="tree-large" x={318} y={-6} size={0.8} />
      <Thing name="house-a" x={384} y={-14} size={0.62} />
      <Thing name="bush" x={90} y={70} />
      <Thing name="bush" x={300} y={72} />
      {phone ? (
        // What the turned view shows beyond the first row: a row behind
        // the houses, and verge in front.
        <>
          <Thing name="tree-small" x={150} y={-70} size={0.85} />
          <Thing name="house-c" x={250} y={-80} size={0.62} />
          <Thing name="tree-large" x={330} y={-60} size={0.8} />
          <Thing name="tree-large" x={20} y={110} size={0.8} />
          <Thing name="bush" x={150} y={120} />
          <Thing name="tree-small" x={230} y={150} size={0.85} />
        </>
      ) : null}
    </g>
  );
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
  const phone = usePhone();
  const frame = phone ? FRAMES.phone : FRAMES.wide;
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

  // Challenge: Brake is the check. The car drives the stop out first
  // ("Watch…"); the verdict lands once it has come to rest. A road test
  // gets one go.
  const watching = React.useRef(0);
  React.useEffect(() => () => window.clearTimeout(watching.current), []);
  const judge = React.useCallback(() => {
    const next = { ...s, braked: true, runs: (s.runs ?? 0) + 1 };
    const total = Math.round(stop.total);
    const run = driveOut(s.speed, stop.thinking, stop.braking, hazardAt);
    const wait = block.preview
      ? 0
      : Math.round((run.crashAt ?? run.seconds - 0.6) * 1000) + 500;
    update({ ...next, phase: "watching" });
    setFooter({ tone: "neutral", title: "Watch…" });
    window.clearTimeout(watching.current);
    watching.current = window.setTimeout(() => {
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
    }, wait);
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
  const tracks = useTracks(
    { you: show ? drive.track : PARKED },
    {
      duration: show ? drive.seconds : 1,
      run: `${s.speed}-${s.surface}-${s.tyres}-${show}-${s.runs ?? 0}`,
      finished: block.settled && !s.braked,
    },
  );

  const hitAt = show ? drive.crashAt : null;
  // The runs before this one, newest first, as faint bars under it.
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
  const hitKey = `${s.speed}-${s.surface}-${s.tyres}-${driver}-${s.runs ?? 0}`;

  return (
    <div className="flex flex-col gap-4">
      {children ? <Prompt>{children}</Prompt> : null}
      <div className="relative rounded-soft bg-ink/90 p-3 dark:bg-paper-2">
        <IsoStage
          width={frame.flat.w}
          height={frame.flat.h}
          yaw={frame.yaw}
          crop={frame.view}
          wet={s.surface === "wet"}
          label={
            show
              ? `At ${s.speed} km/h the car travels ${Math.round(stop.thinking)} metres while you react and ${Math.round(stop.braking)} metres while it brakes.`
              : "The road ahead, with a matatu stopped on it."
          }
        >
          <g transform={`translate(${-frame.flat.x} ${-frame.flat.y})`}>
            <Ground flat={frame.flat} />
            <Roadside phone={phone} />
            {/* the matatu, `hazardAt` metres beyond your nose */}
            {mode === "challenge" || hazardAt ? (
              <g
                transform={`translate(${MATATU_REAR(hazardAt) + MATATU_HALF} 29)`}
              >
                {/* shoved on impact, when the stop runs into it */}
                <g
                  key={`hit-${hitKey}`}
                  className={hitAt !== null ? "lab-hit" : undefined}
                  style={
                    hitAt !== null
                      ? { animationDelay: `${Math.round(hitAt * 1000)}ms` }
                      : undefined
                  }
                >
                  <g transform={`scale(${SCALE})`}>
                    <Vehicle name="matatu" heading={0} braking />
                  </g>
                </g>
              </g>
            ) : null}
            {/* the bars, in your lane from your nose: grey while you
                react, red while the brakes work */}
            {show ? (
              <g>
                <rect
                  key={`t-${s.speed}-${s.surface}-${s.tyres}-${driver}`}
                  className="lab-bar"
                  x={ORIGIN}
                  y="24"
                  height="10"
                  width={stop.thinking * U}
                  fill="#c9ced4"
                  stroke="#ffffff"
                  strokeWidth="1.2"
                />
                <rect
                  key={`b-${s.speed}-${s.surface}-${s.tyres}-${driver}`}
                  className="lab-bar lab-bar-late"
                  x={ORIGIN + stop.thinking * U}
                  y="24"
                  height="10"
                  width={stop.braking * U}
                  fill="#e5484d"
                  stroke="#ffffff"
                  strokeWidth="1.2"
                />
              </g>
            ) : null}
            {/* the runs before, faint, under the new one */}
            {ghosts.map(({ run, stop: g }, i) => (
              <g key={`ghost-${i}`} opacity={0.55 - i * 0.12}>
                <rect
                  x={ORIGIN}
                  y={37 + i * 5}
                  height="3.5"
                  width={g.thinking * U}
                  fill="#c9ced4"
                />
                <rect
                  x={ORIGIN + g.thinking * U}
                  y={37 + i * 5}
                  height="3.5"
                  width={g.braking * U}
                  fill="#e5484d"
                />
                <text
                  x={ORIGIN + g.total * U + 3}
                  y={40.5 + i * 5}
                  fontSize="5"
                  fontWeight="700"
                  fill="#ffffff"
                >
                  {mode === "driver"
                    ? DRIVER_LABEL[run.driver]
                    : `${run.speed}`}
                </text>
              </g>
            ))}
            {/* your car: it drives the stop out along the bars */}
            <g ref={tracks.bind("you")} style={tracks.rest("you")}>
              <g transform={`scale(${SCALE})`}>
                <Vehicle name="you" {...tracks.facing("you")} />
              </g>
            </g>
          </g>
        </IsoStage>
        {hitAt !== null ? (
          <SceneFlag key={`flag-${hitKey}`} delay={Math.round(hitAt * 1000)}>
            Crash
          </SceneFlag>
        ) : null}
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
