/**
 * Traffic lights at a junction, from above (lesson 1.2), a custom block.
 * Kenya drives on the left: your car comes from the left of the picture in
 * the upper lane, and the stop line is before the cross road.
 *
 * - `mode="watch"`: the learner changes the light, one signal at a time, and
 *   sees what a driver does at each. Done once all four have shown.
 * - `mode="amber"` (the default): the light turns amber as the car comes
 *   up, `distance="far"` or `"close"` from the line (both leave room to
 *   stop). Brake or keep going? The handbook's answer is one line: amber
 *   means stop at the line. The scene plays the answer out, right or
 *   wrong. `predict` makes it a guess.
 *
 * `<LightArt show="red amber" />` is the same signal head, inline, for a
 * card or an option. The rules are `app/lib/lesson/lights.ts`.
 */
import "./traffic-lights.css";

import * as React from "react";

import {
  AMBER_AT,
  AMBER_CALL,
  type AmberCall,
  type AmberDistance,
  type Lamp,
  LAMP_ORDER,
  nextSignal,
  parseLamps,
  type Signal,
  SIGNAL_LAMPS,
  SIGNAL_ORDER,
  signalOf,
  SIGNALS,
} from "~/lib/lesson/lights";
import { trueFalseScore } from "~/lib/lesson/score";
import { playSfx } from "~/lib/sounds";
import { cn } from "~/lib/utils";

import { AnswerButton, type AnswerState, Prompt } from "../kit/parts";
import { useQuestion } from "../kit/use-question";
import { useBlock } from "../lesson-runtime";
import { GRASS, GroundDefs, LENGTH, TAR, Vehicle, WHITE } from "./street-art";

// ---- the signal head ------------------------------------------------------

/** A signal head: three lamps, the lit ones glowing. */
export function SignalHead({
  lamps,
  size = "md",
  label,
  className,
}: {
  lamps: readonly Lamp[];
  size?: "sm" | "md" | "lg";
  /** Accessible name; defaults to the signal's own. */
  label?: string;
  className?: string;
}) {
  const signal = signalOf(lamps);
  return (
    <span
      role="img"
      aria-label={
        label ?? (signal ? `${SIGNALS[signal].name} light` : "Traffic light")
      }
      className={cn(
        "tl-head inline-flex flex-col items-center align-middle",
        size === "sm" && "gap-1 rounded-[8px] p-1.5",
        size === "md" && "gap-1.5 rounded-[10px] p-2",
        size === "lg" && "gap-2 rounded-[14px] p-2.5",
        className,
      )}
    >
      {LAMP_ORDER.map((lamp) => (
        <span
          key={lamp}
          data-lamp={lamp}
          data-on={lamps.includes(lamp)}
          className={cn(
            "tl-lamp block rounded-full",
            size === "sm" && "size-4",
            size === "md" && "size-7",
            size === "lg" && "size-11",
          )}
        />
      ))}
    </span>
  );
}

/** `<LightArt show="red amber" />`: a signal, inline in any block. */
export function LightArt({
  show,
  label,
  size = "md",
}: {
  show?: string;
  label?: string;
  size?: "sm" | "md" | "lg";
}) {
  return <SignalHead lamps={parseLamps(show)} label={label} size={size} />;
}

// ---- the road -------------------------------------------------------------

/** Road units per metre, and where things are along the road. */
const U = 3.7;
const LINE = 268;
const CAR = 30;
const WAITING = LINE - 4;
const OFF = 470;

/** One move of the car: where its front starts and ends, and how. */
type Drive = { from: number; to: number; ms: number; ease: string } | null;

type Play = {
  /** The car's front when nothing is moving. */
  front: number;
  drive: Drive;
  signal: Signal;
  /** The light changes to this after so long. */
  then?: { signal: Signal; after: number };
  /** A matatu comes through on the cross road, after so long (ms). */
  cross?: number;
  /** The "!" over the junction, after so long (ms). */
  alert?: number;
  /** The distance to the line, drawn while the learner decides. */
  measure?: number;
};

function Road({
  play,
  label,
  head = true,
}: {
  play: Play;
  label: string;
  /** The big signal head over the picture (not when one is shown beside). */
  head?: boolean;
}) {
  const [signal, setSignal] = React.useState(play.signal);
  // The one timed thing that is not a move: the light changing.
  const to = play.then?.signal;
  const after = play.then?.after;
  React.useEffect(() => {
    if (to === undefined || after === undefined) return;
    const timer = window.setTimeout(() => setSignal(to), after);
    return () => window.clearTimeout(timer);
  }, [to, after]);
  const lamps = SIGNAL_LAMPS[signal];
  const drive = play.drive;

  return (
    <div className="scene-frame relative overflow-hidden rounded-soft border border-line">
      <svg
        viewBox="0 0 400 150"
        className="block h-auto w-full"
        role="img"
        aria-label={label}
      >
        <GroundDefs />
        <rect width="400" height="150" fill={GRASS} />
        {/* the cross road, then the road you are on */}
        <rect x="276" width="60" height="150" fill={TAR} />
        <rect y="45" width="400" height="60" fill={TAR} />
        <line
          x1="0"
          y1="75"
          x2="270"
          y2="75"
          stroke={WHITE}
          strokeWidth="2"
          strokeDasharray="14 10"
        />
        <line
          x1="342"
          y1="75"
          x2="400"
          y2="75"
          stroke={WHITE}
          strokeWidth="2"
          strokeDasharray="14 10"
        />
        <line
          x1="306"
          y1="0"
          x2="306"
          y2="40"
          stroke={WHITE}
          strokeWidth="2"
          strokeDasharray="10 8"
        />
        <line
          x1="306"
          y1="110"
          x2="306"
          y2="150"
          stroke={WHITE}
          strokeWidth="2"
          strokeDasharray="10 8"
        />
        {/* your stop line */}
        <line
          x1={LINE + 2}
          y1="46"
          x2={LINE + 2}
          y2="75"
          stroke="#ffffff"
          strokeWidth="4"
        />
        {/* the light, on its post beside the line */}
        <g transform={`translate(${LINE - 9} 6)`}>
          <rect x="6" y="28" width="3" height="10" fill="#23252a" />
          <rect width="15" height="30" rx="4" fill="#16181c" />
          {LAMP_ORDER.map((lamp, i) => (
            <circle
              key={lamp}
              cx="7.5"
              cy={6 + i * 9}
              r="3.4"
              className="tl-lamp"
              data-lamp={lamp}
              data-on={lamps.includes(lamp)}
            />
          ))}
        </g>

        {/* how far the line is, while you decide */}
        {play.measure && signal === "amber" ? (
          <g className="tl-measure">
            <line
              x1={play.front + 3}
              y1="34"
              x2={LINE}
              y2="34"
              stroke="#ffffff"
              strokeWidth="1.5"
              strokeDasharray="3 3"
            />
            <text
              x={LINE - 16}
              y="28"
              textAnchor="end"
              className="fill-white text-[11px] font-bold"
            >
              {play.measure} m to the line
            </text>
          </g>
        ) : null}

        {/* the matatu on the cross road, which has green when you have red */}
        {play.cross !== undefined ? (
          <g className="tl-cross" style={{ animationDelay: `${play.cross}ms` }}>
            <rect
              x="312"
              y="-44"
              width="17"
              height="36"
              rx="3"
              fill="#f2c94c"
            />
            <rect x="315" y="-18" width="11" height="7" rx="1" fill="#3a3d44" />
          </g>
        ) : null}

        {/* your car: its front is at `front` */}
        <g
          className={cn("tl-car", drive && "tl-car-run")}
          style={
            {
              "--from": `${(drive?.from ?? play.front) - CAR}px`,
              "--to": `${(drive?.to ?? play.front) - CAR}px`,
              "--ms": `${drive?.ms ?? 0}ms`,
              "--ease": drive?.ease ?? "linear",
            } as React.CSSProperties
          }
        >
          {/* The group's left edge is the car's tail; its nose is at CAR. */}
          <g transform={`translate(${CAR - LENGTH.you / 2} 60)`}>
            <Vehicle kind="you" />
          </g>
        </g>

        {play.alert !== undefined ? (
          <g className="tl-alert" style={{ animationDelay: `${play.alert}ms` }}>
            <circle cx="306" cy="30" r="12" fill="#e5484d" />
            <text
              x="306"
              y="35.5"
              textAnchor="middle"
              className="fill-white text-[16px] font-bold"
            >
              !
            </text>
          </g>
        ) : null}
      </svg>
      {head ? (
        <SignalHead
          lamps={lamps}
          size="md"
          className="absolute top-2 right-2 shadow-md"
        />
      ) : null}
    </div>
  );
}

// ---- watch: change the light yourself --------------------------------------

type WatchState = { signal: Signal; seen: Signal[] };

function watchPlay(signal: Signal, moving: boolean): Play {
  // Green lets the car through; amber stops the next one at the line.
  if (signal === "green") {
    return {
      front: OFF,
      signal,
      drive: moving
        ? { from: WAITING, to: OFF, ms: 1500, ease: "ease-in" }
        : null,
    };
  }
  if (signal === "amber") {
    return {
      front: WAITING,
      signal,
      drive: moving
        ? { from: -10, to: WAITING, ms: 1500, ease: "ease-out" }
        : null,
    };
  }
  return { front: WAITING, signal, drive: null };
}

function WatchTask({ children }: { children?: React.ReactNode }) {
  const block = useBlock();
  const [s, setS] = React.useState<WatchState>(
    () =>
      (block.savedState as WatchState | undefined) ?? {
        signal: "red",
        seen: ["red"],
      },
  );
  const [moved, setMoved] = React.useState(false);
  const { active, result, complete, setFooter, save, sound } = block;
  const all = s.seen.length >= SIGNAL_ORDER.length;

  const change = React.useCallback(() => {
    if (sound) playSfx("whoosh");
    setMoved(true);
    setS((prev) => {
      const signal = nextSignal(prev.signal);
      const next = {
        signal,
        seen: prev.seen.includes(signal) ? prev.seen : [...prev.seen, signal],
      };
      save(next);
      return next;
    });
  }, [sound, save]);

  React.useEffect(() => {
    if (!active || result) return;
    if (all) {
      complete(
        { score: 100, tries: 0, revealed: false },
        {
          tone: "neutral",
          title: "That is the whole cycle.",
          message:
            "Red, red and amber, green, amber, and back to red. Only one of the four lets you go.",
        },
      );
    } else {
      setFooter({
        tone: "neutral",
        message: `Change the light until you have seen all four (${s.seen.length} of 4).`,
        primary: { label: "Change the light", onClick: change },
      });
    }
  }, [active, result, all, s.seen.length, complete, setFooter, change]);

  const now = SIGNALS[s.signal];
  return (
    <div className="flex flex-col gap-4">
      <Prompt>{children}</Prompt>
      <Road
        key={s.signal}
        head={false}
        play={watchPlay(s.signal, moved)}
        label={`A car at a junction with traffic lights. The light is ${now.name.toLowerCase()}.`}
      />
      <div className="flex items-center gap-4" aria-live="polite">
        <SignalHead lamps={SIGNAL_LAMPS[s.signal]} size="lg" />
        <div className="min-w-0">
          <p className="m-0 font-display text-[24px] leading-tight font-semibold text-ink">
            {now.name}
          </p>
          <p className="m-0 mt-0.5 text-[17px] leading-snug font-semibold text-ink">
            {now.means}
          </p>
          <p className="m-0 mt-0.5 text-[15px] leading-snug text-ink-2">
            {now.driver}
          </p>
        </div>
      </div>
      <ol className="m-0 flex list-none gap-2 p-0">
        {SIGNAL_ORDER.map((signal) => (
          <li
            key={signal}
            className={cn(
              "flex flex-1 justify-center rounded-soft border py-2",
              s.signal === signal
                ? "border-state-now bg-state-now-soft"
                : "border-line",
              !s.seen.includes(signal) && !block.settled && "opacity-35",
            )}
          >
            <SignalHead lamps={SIGNAL_LAMPS[signal]} size="sm" />
          </li>
        ))}
      </ol>
    </div>
  );
}

// ---- amber: brake or keep going? -------------------------------------------

const CALLS: readonly { call: AmberCall; label: string }[] = [
  { call: "brake", label: "Brake and stop at the line" },
  { call: "go", label: "Keep going" },
];

const SAID: Record<AmberDistance, Record<AmberCall, string>> = {
  far: {
    brake:
      "You had 60 m and needed about 24. Amber means stop at the line, and you did.",
    go: "You had room to stop. The light was red before you reached the line, and the cross road had green.",
  },
  close: {
    brake:
      "It felt late, but 30 m was room enough: you needed about 24. Amber means stop at the line.",
    go: "You had room to stop, and did not. The light went red with you still in the junction, as the cross road got its green.",
  },
};

/** The scene for a call (or for the moment of deciding, `null`). */
function amberPlay(
  distance: AmberDistance,
  call: AmberCall | null,
  how: "arrive" | "still" | "play",
): Play {
  const metres = AMBER_AT[distance];
  const trigger = LINE - metres * U;
  if (call === null) {
    const ms = Math.round(((trigger + 10) / (U * 28)) * 1000);
    return how === "arrive"
      ? {
          front: trigger,
          drive: { from: -10, to: trigger, ms, ease: "linear" },
          signal: "green",
          then: { signal: "amber", after: ms },
          measure: metres,
        }
      : { front: trigger, drive: null, signal: "amber", measure: metres };
  }
  const still = how === "still";
  const far = distance === "far";
  // Braking: the car comes to rest at the line, and the light goes red.
  if (call === "brake") {
    return {
      front: WAITING,
      drive: still
        ? null
        : {
            from: trigger,
            to: WAITING,
            ms: far ? 1700 : 1500,
            ease: "ease-out",
          },
      signal: still ? "red" : "amber",
      then: still ? undefined : { signal: "red", after: 1200 },
    };
  }
  // Keeping going: from far off the light is red before the line; from
  // close the car is over the line on amber and in the junction on red.
  // Either way the cross road's traffic meets it there.
  const ms = far ? 2300 : 1300;
  return {
    front: 296,
    drive: still ? null : { from: trigger, to: 296, ms, ease: "linear" },
    signal: still ? "red" : "amber",
    then: still ? undefined : { signal: "red", after: 1100 },
    cross: still ? undefined : far ? 1500 : 1000,
    alert: still ? 0 : ms,
  };
}

function AmberTask({
  distance,
  predict,
  why,
  children,
}: {
  distance: AmberDistance;
  predict?: boolean;
  why?: string;
  children?: React.ReactNode;
}) {
  const block = useBlock();
  const right = AMBER_CALL;
  const q = useQuestion<AmberCall>({
    block,
    predict,
    why,
    ready: (a) => a !== null,
    judge: (call) => ({
      right: predict ? true : call === right,
      message: SAID[distance][call],
    }),
    score: trueFalseScore,
    reveal: SAID[distance][right],
  });
  // The car drives up once, the first time the block is met.
  const [arrives] = React.useState(
    () => block.active && block.savedState === undefined,
  );

  const answered = q.phase === "right" || q.phase === "wrong";
  const call = q.phase === "revealed" ? right : answered ? q.answer : null;
  const shown = call ?? (block.settled ? right : null);
  const play = amberPlay(
    distance,
    shown,
    shown === null
      ? arrives && q.misses === 0
        ? "arrive"
        : "still"
      : block.status === "active" && !block.preview
        ? "play"
        : "still",
  );

  const stateOf = (c: AmberCall): AnswerState => {
    const picked = q.answer === c;
    if (predict) return picked ? "picked" : "idle";
    if (q.phase === "wrong" && picked) return "wrong";
    if (q.showAnswer && c === right) return picked ? "right" : "missed";
    if (picked) return "picked";
    return q.missed.includes(c) ? "ruled" : "idle";
  };

  return (
    <div className="flex flex-col gap-4">
      <Road
        key={`${q.phase}-${q.misses}`}
        play={play}
        label={`Your car is ${AMBER_AT[distance]} metres from the stop line at 50 km/h when the light turns amber.`}
      />
      <Prompt>{children}</Prompt>
      <div role="group" className="grid grid-cols-2 gap-3">
        {CALLS.map(({ call: c, label }) => (
          <AnswerButton
            key={c}
            state={stateOf(c)}
            disabled={q.locked}
            onClick={() => q.setAnswer(c)}
            className="justify-center text-center"
          >
            {label}
          </AnswerButton>
        ))}
      </div>
    </div>
  );
}

export function TrafficLights({
  mode = "amber",
  distance = "far",
  predict,
  why,
  children,
}: {
  id: string;
  mode?: "watch" | "amber";
  distance?: AmberDistance;
  predict?: boolean;
  why?: string;
  children?: React.ReactNode;
}) {
  return mode === "watch" ? (
    <WatchTask>{children}</WatchTask>
  ) : (
    <AmberTask distance={distance} predict={predict} why={why}>
      {children}
    </AmberTask>
  );
}
