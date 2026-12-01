/**
 * Traffic lights at a junction, on the scenes' stage (`iso-stage.tsx`;
 * lesson 1.2), a custom block.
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

import { camera, round } from "~/lib/lesson/iso";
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
import {
  Block,
  IsoStage,
  picturesOf,
  Stand,
  Thing,
  useCamera,
  Vehicle,
} from "./iso-stage";
import { GRASS, KERB, LENGTH, PAVEMENT, TAR, WHITE } from "./street-art";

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

/**
 * The scene is laid out on the flat as the drawing from above was (400 by
 * 150: your road left to right at y 45 to 105, the cross road at x 276 to
 * 336), on a bigger slab so cars come and go on the board, and the
 * picture is cut to the junction.
 */
const YAW = 0;
const FLAT = { x: -170, y: -90, w: 760, h: 250 };
const VIEW = viewOf(YAW, { x0: -6, x1: 406, y0: 0, y1: FLAT.y + FLAT.h }, 44);

/** The picture's box that shows `region` of the flat, `top` higher for what stands on it. */
function viewOf(
  yaw: number,
  region: { x0: number; x1: number; y0: number; y1: number },
  top: number,
) {
  const cam = camera(yaw);
  const points = [
    [region.x0, region.y0],
    [region.x1, region.y0],
    [region.x0, region.y1],
    [region.x1, region.y1],
  ].map(([x, y]) => cam.project(x! - FLAT.x, y! - FLAT.y));
  const xs = points.map((p) => p[0]);
  const ys = points.map((p) => p[1]);
  const x = Math.min(...xs);
  const y = Math.min(...ys) - top;
  return { x, y, w: Math.max(...xs) - x, h: Math.max(...ys) + 12 - y };
}

/** Everything the scene draws, to fetch before it shows. */
export const PICTURES = picturesOf(YAW, {
  you: [0],
  matatu: [90],
  "house-a": [90],
  "house-b": [90],
  shop: [90],
  "tree-large": undefined,
  "tree-round": undefined,
  "tree-small": undefined,
  bush: undefined,
  lamp: [90],
  "woman-stand": [90],
  "man-walk": [180],
});

/** The light on its post, its lamps to you. */
function Post({ lamps }: { lamps: readonly Lamp[] }) {
  const cam = useCamera();
  const tall = 34 * cam.rise;
  return (
    <Stand x={LINE - 2} y={37}>
      <ellipse cx="3" cy="0.5" rx="5" ry="2" fill="#050608" opacity="0.3" />
      <rect x="-1.4" y={-tall} width="2.8" height={tall} fill="#3a3d44" />
      <g transform={`translate(-6.5 ${round(-tall - 26, 2)})`}>
        <rect width="13" height="28" rx="3" fill="#16181c" />
        <rect x="11" width="2" height="28" rx="1" fill="#0b0c0e" />
        {LAMP_ORDER.map((lamp, i) => (
          <circle
            key={lamp}
            cx="6.5"
            cy={5.5 + i * 8.5}
            r="3.2"
            className="tl-lamp"
            data-lamp={lamp}
            data-on={lamps.includes(lamp)}
          />
        ))}
      </g>
    </Stand>
  );
}

/** The flat: grass, the two roads, raised pavements, the lines. */
function Ground() {
  const left = FLAT.x;
  const right = FLAT.x + FLAT.w;
  const far = FLAT.y;
  const near = FLAT.y + FLAT.h;
  return (
    <g>
      <rect x={left} y={far} width={FLAT.w} height={FLAT.h} fill={GRASS} />
      {/* the cross road, then the road you are on */}
      <rect x="276" y={far} width="60" height={FLAT.h} fill={TAR} />
      <rect x={left} y="45" width={FLAT.w} height="60" fill={TAR} />
      {/* pavements, a kerb high, at the four corners */}
      <Block
        x={left}
        y={33}
        w={264 - left}
        h={12}
        z={2.2}
        fill={PAVEMENT}
        side={KERB}
      />
      <Block
        x={264}
        y={far}
        w={12}
        h={45 - far}
        z={2.2}
        fill={PAVEMENT}
        side={KERB}
      />
      <Block
        x={336}
        y={far}
        w={12}
        h={45 - far}
        z={2.2}
        fill={PAVEMENT}
        side={KERB}
      />
      <Block
        x={348}
        y={33}
        w={right - 348}
        h={12}
        z={2.2}
        fill={PAVEMENT}
        side={KERB}
      />
      <Block
        x={left}
        y={105}
        w={264 - left}
        h={12}
        z={2.2}
        fill={PAVEMENT}
        side={KERB}
      />
      <Block
        x={264}
        y={105}
        w={12}
        h={near - 105}
        z={2.2}
        fill={PAVEMENT}
        side={KERB}
      />
      <Block
        x={336}
        y={105}
        w={12}
        h={near - 105}
        z={2.2}
        fill={PAVEMENT}
        side={KERB}
      />
      <Block
        x={348}
        y={105}
        w={right - 348}
        h={12}
        z={2.2}
        fill={PAVEMENT}
        side={KERB}
      />
      <g stroke={WHITE} strokeWidth="2">
        <line x1={left} y1="75" x2="270" y2="75" strokeDasharray="14 10" />
        <line x1="342" y1="75" x2={right} y2="75" strokeDasharray="14 10" />
        <line x1="306" y1={far} x2="306" y2="40" strokeDasharray="10 8" />
        <line x1="306" y1="110" x2="306" y2={near} strokeDasharray="10 8" />
      </g>
      {/* your stop line */}
      <line
        x1={LINE + 2}
        y1="46"
        x2={LINE + 2}
        y2="75"
        stroke="#ffffff"
        strokeWidth="4"
      />
    </g>
  );
}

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
    <div className="scene-frame iso-backdrop relative overflow-hidden rounded-soft border border-line">
      <IsoStage
        width={FLAT.w}
        height={FLAT.h}
        yaw={YAW}
        crop={VIEW}
        label={label}
      >
        <g transform={`translate(${-FLAT.x} ${-FLAT.y})`}>
          <Ground />

          {/* the far side: shops and houses */}
          <Thing name="tree-large" x={-30} y={10} />
          <Thing name="house-a" x={40} y={2} size={0.72} />
          <Thing name="shop" x={150} y={8} size={0.66} />
          <Thing name="tree-small" x={226} y={18} />
          <Thing name="house-b" x={392} y={0} size={0.72} />
          <Thing name="lamp" x={200} y={36} />
          <Post lamps={lamps} />

          {/* how far the line is, while you decide */}
          {play.measure && signal === "amber" ? (
            <g className="tl-measure">
              <line
                x1={play.front + 3}
                y1="50"
                x2={LINE}
                y2="50"
                stroke="#ffffff"
                strokeWidth="1.5"
                strokeDasharray="3 3"
              />
              <Stand x={(play.front + LINE) / 2} y={50}>
                <rect
                  x="-30"
                  y="-27"
                  width="60"
                  height="13"
                  rx="3.5"
                  fill="#16181c"
                  opacity="0.92"
                />
                <text
                  x="0"
                  y="-17.8"
                  textAnchor="middle"
                  fontSize="8"
                  fontWeight="700"
                  fill="#fff"
                >
                  {play.measure} m to the line
                </text>
              </Stand>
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
              <Vehicle name="you" heading={0} />
            </g>
          </g>

          {/* the matatu on the cross road, which has green when you have red */}
          {play.cross !== undefined ? (
            <g
              className="tl-cross"
              style={{ animationDelay: `${play.cross}ms` }}
            >
              <g transform="translate(321 -26)">
                <Vehicle name="matatu" heading={90} />
              </g>
            </g>
          ) : null}

          {/* the near side */}
          <Thing name="woman-stand" x={232} y={111} />
          <Thing name="man-walk" x={120} y={112} heading={180} />
          <Thing name="tree-round" x={60} y={140} />
          <Thing name="bush" x={180} y={134} />
          <Thing name="tree-large" x={380} y={140} />

          {play.alert !== undefined ? (
            <Stand x={306} y={75}>
              <g
                className="tl-alert"
                style={{ animationDelay: `${play.alert}ms` }}
              >
                <circle cx="0" cy="-40" r="11" fill="#e5484d" />
                <text
                  x="0"
                  y="-35.5"
                  textAnchor="middle"
                  fontSize="14"
                  fontWeight="700"
                  fill="#fff"
                >
                  !
                </text>
              </g>
            </Stand>
          ) : null}
        </g>
      </IsoStage>
      {head ? (
        <SignalHead
          lamps={lamps}
          size="md"
          // Smaller on a phone, so the cross road shows beside it.
          className="absolute top-2 right-2 origin-top-right shadow-md max-sm:scale-[0.62]"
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
