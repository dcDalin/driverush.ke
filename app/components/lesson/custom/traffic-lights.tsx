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
import {
  amberRun,
  arriveRun,
  type LightsRun,
  LINE,
  standingRun,
  triggerFront,
  WAITING,
  watchRun,
} from "~/lib/lesson/traffic-lights-physics";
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
import { REVEAL_AFTER } from "./scene-choice";
import { GRASS, KERB, PAVEMENT, SceneFlag, TAR, YELLOW } from "./street-art";
import { headingsOf, useTracks } from "./use-tracks";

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
  // Every way the physics turns them, in every play.
  you: runHeadings("you"),
  matatu: runHeadings("matatu"),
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

function allRuns(): LightsRun[] {
  return [
    arriveRun("far"),
    arriveRun("close"),
    watchRun("green"),
    watchRun("amber"),
    ...(["far", "close"] as const).flatMap((d) =>
      (["brake", "go"] as const).map((c) => amberRun(d, c)),
    ),
  ];
}

function runHeadings(id: "you" | "matatu"): number[] {
  const seen = new Set<number>([id === "you" ? 0 : 90]);
  for (const run of allRuns()) {
    const track = run.tracks[id];
    if (track) for (const r of headingsOf(track)) seen.add(r);
  }
  return [...seen];
}

/** The light on its post, its lamps to you. */
/** Each lamp's light, as `traffic-lights.css` colours it. */
const LAMP_FILL: Record<Lamp, string> = {
  red: "#ff4d4f",
  amber: "#ffb224",
  green: "#3dd68c",
};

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
        {LAMP_ORDER.map((lamp, i) => {
          const on = lamps.includes(lamp);
          // The colour is on the lamp itself, not only in CSS: the 3D
          // picture draws this as an image, where page CSS does not reach.
          return (
            <g key={lamp}>
              {on ? (
                <circle
                  cx="6.5"
                  cy={5.5 + i * 8.5}
                  r="5.4"
                  fill={LAMP_FILL[lamp]}
                  opacity="0.35"
                />
              ) : null}
              <circle
                cx="6.5"
                cy={5.5 + i * 8.5}
                r="3.2"
                fill={on ? LAMP_FILL[lamp] : "#3a3d44"}
                className="tl-lamp"
                data-lamp={lamp}
                data-on={on}
              />
            </g>
          );
        })}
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
      {/* centre lines: yellow, as on two-way roads */}
      <g stroke={YELLOW} strokeWidth="2">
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
  run,
  still,
  measure,
  label,
  head = true,
}: {
  run: LightsRun;
  /** Show how it ends, without the journey. */
  still?: boolean;
  /** The distance to the line, drawn while the learner decides (metres). */
  measure?: number;
  label: string;
  /** The big signal head over the picture (not when one is shown beside). */
  head?: boolean;
}) {
  const end = run.then?.signal ?? run.signal;
  const [signal, setSignal] = React.useState(still ? end : run.signal);
  // The one timed thing that is not a move: the light changing.
  const to = still ? undefined : run.then?.signal;
  const at = run.then?.at;
  React.useEffect(() => {
    if (to === undefined || at === undefined) return;
    const timer = window.setTimeout(() => setSignal(to), at * 1000);
    return () => window.clearTimeout(timer);
  }, [to, at]);
  const lamps = SIGNAL_LAMPS[signal];
  // The traffic, as the physics drove it (`traffic-lights-physics.ts`).
  const matatu = run.tracks.matatu;
  const tracks = useTracks(
    { you: run.tracks.you, matatu: matatu ?? run.tracks.you },
    { duration: run.seconds, run: "once", finished: Boolean(still) },
  );
  const flagAt = still ? 0 : Math.round((run.flag?.at ?? 0) * 1000);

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
          {measure && signal === "amber" ? (
            <g className="tl-measure">
              <line
                x1={run.front + 3}
                y1="50"
                x2={LINE}
                y2="50"
                stroke="#ffffff"
                strokeWidth="1.5"
                strokeDasharray="3 3"
              />
              <Stand x={(run.front + LINE) / 2} y={50}>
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
                  {measure} m to the line
                </text>
              </Stand>
            </g>
          ) : null}

          {/* the matatu on the cross road, which has green when you have red */}
          {matatu ? (
            <g ref={tracks.bind("matatu")} style={tracks.rest("matatu")}>
              <Vehicle name="matatu" {...tracks.facing("matatu")} />
            </g>
          ) : null}

          {/* your car */}
          <g ref={tracks.bind("you")} style={tracks.rest("you")}>
            <Vehicle name="you" {...tracks.facing("you")} />
          </g>

          {/* the near side */}
          {/* on the pavement, at its back: by the kerb they read as in
              the road, the road showing behind them */}
          <Thing name="woman-stand" x={232} y={115} />
          <Thing name="man-walk" x={120} y={115} heading={180} />
          <Thing name="tree-round" x={60} y={140} />
          <Thing name="bush" x={180} y={134} />
          <Thing name="tree-large" x={380} y={140} />

          {run.flag ? (
            <Stand x={306} y={75}>
              <g className="tl-alert" style={{ animationDelay: `${flagAt}ms` }}>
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
      {run.flag ? <SceneFlag delay={flagAt}>{run.flag.text}</SceneFlag> : null}
      {head ? (
        <SignalHead
          lamps={lamps}
          size="md"
          // On a phone, smaller and down in the near verge's left corner:
          // clear of the flag (top left), your car, the junction (right)
          // and the loading badge (bottom right).
          className="absolute top-2 right-2 origin-top-right shadow-md max-sm:top-auto max-sm:right-auto max-sm:bottom-1.5 max-sm:left-1.5 max-sm:origin-bottom-left max-sm:scale-[0.5]"
        />
      ) : null}
    </div>
  );
}

// ---- watch: change the light yourself --------------------------------------

type WatchState = { signal: Signal; seen: Signal[] };

/** What the watched car does for a signal: green lets it go, amber stops the next one. */
function watchScene(signal: Signal): LightsRun {
  if (signal === "green" || signal === "amber") return watchRun(signal);
  return standingRun(WAITING, signal);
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

  // The next signal is worked out here, not in a state updater: saving it
  // updates the player, which must not happen while React renders.
  const change = React.useCallback(() => {
    if (sound) playSfx("whoosh");
    setMoved(true);
    const signal = nextSignal(s.signal);
    const next = {
      signal,
      seen: s.seen.includes(signal) ? s.seen : [...s.seen, signal],
    };
    setS(next);
    save(next);
  }, [sound, save, s]);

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
        run={watchScene(s.signal)}
        still={!moved}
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
function amberScene(
  distance: AmberDistance,
  call: AmberCall | null,
  how: "arrive" | "still" | "play",
): { run: LightsRun; still: boolean } {
  if (call === null) {
    return how === "arrive"
      ? { run: arriveRun(distance), still: false }
      : { run: standingRun(triggerFront(distance), "amber"), still: true };
  }
  return { run: amberRun(distance, call), still: how === "still" };
}

/**
 * How long a call plays before its verdict (ms). Going on is judged by
 * what the light and the cross road did, so the verdict waits for red
 * and for the crash or near miss; a stop needs only the usual beat.
 */
function amberVerdictAfter(distance: AmberDistance, call: AmberCall): number {
  if (call !== "go") return REVEAL_AFTER;
  const run = amberRun(distance, call);
  const moment = Math.max(run.then?.at ?? 0, run.flag?.at ?? 0);
  return Math.max(REVEAL_AFTER, Math.round((moment + 0.4) * 1000));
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
    // The verdict lands once the car has met the light (going on, once
    // it is red and whatever happens has); two answers, so a wrong one is
    // shown up rather than retried.
    revealAfter: (call) => amberVerdictAfter(distance, call),
    choices: 2,
  });
  // The car drives up once, the first time the block is met.
  const [arrives] = React.useState(
    () => block.active && block.savedState === undefined,
  );

  const answered =
    q.phase === "right" || q.phase === "wrong" || q.phase === "watching";
  // Show me plays the right call; a wrong call stays on screen as it lands.
  const call =
    q.phase === "revealed" && (q.shown || q.answer === null)
      ? right
      : answered || q.phase === "revealed"
        ? q.answer
        : null;
  const shown = call ?? (block.settled ? right : null);
  const scene = amberScene(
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
    if (q.wrongShown && picked && c !== right) return "wrong";
    if (q.showAnswer && c === right) return picked ? "right" : "missed";
    if (picked) return "picked";
    return q.missed.includes(c) ? "ruled" : "idle";
  };

  return (
    <div className="flex flex-col gap-4">
      <Road
        // One run per Check: the verdict landing does not restart it.
        key={`${q.phase === "answering" ? "idle" : "play"}-${q.checks}`}
        run={scene.run}
        still={scene.still}
        measure={shown === null ? AMBER_AT[distance] : undefined}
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
