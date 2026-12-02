/**
 * The following-gap lab (lesson 6.3), a custom block. You are behind a
 * lorry at 80 km/h.
 *
 * - `mode="explore"`: set how far back you are, press Count, and a roadside
 *   post passes the lorry's back and then your bonnet while the count runs
 *   in real time. Count three different distances (not scored). The view
 *   travels with the two vehicles, so the post is what moves.
 * - `mode="challenge"`: a wet road. Pick your gap in seconds, press Go, and a
 *   crate falls off the lorry and stays where it lands. The view is the
 *   road's now: your car covers its thinking distance, then brakes.
 *
 * The rules and figures are `app/lib/lesson/following.ts`. The road is
 * on the scenes' stage (`iso-stage.tsx`): laid out on the flat as the
 * drawing from above was (400 by 96, the road at y 30 to 90), seen from in
 * front on a longer slab, the picture cut to the 400 the lab uses.
 */
import "./following-gap-lab.css";

import * as React from "react";

import { Button } from "~/components/ui/button";
import { Slider } from "~/components/ui/slider";
import {
  FOLLOW_KMH,
  gapMetres,
  GAPS,
  gapVerdict,
  smallestSafeGap,
  stopsInGap,
} from "~/lib/lesson/following";
import {
  frontAtEnd,
  gapRun,
  PER_METRE,
  START,
} from "~/lib/lesson/following-physics";
import { round } from "~/lib/lesson/iso";
import { trueFalseScore } from "~/lib/lesson/score";
import { stoppingDistance, type Surface } from "~/lib/lesson/stopping";
import { cn } from "~/lib/utils";

import { Prompt } from "../kit/parts";
import { cue } from "../kit/use-question";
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
import { PHONE_YAW, roadView } from "./lab-frame";
import {
  GRASS,
  KERB,
  LENGTH,
  PAVEMENT,
  SceneFlag,
  TAR,
  YELLOW,
} from "./street-art";
import { usePhone } from "./use-phone";
import { headingsOf, useTracks } from "./use-tracks";

const WORDS = ["", "one", "two", "three", "four", "five", "six"];
const MIN = GAPS[0];
const MAX = GAPS[GAPS.length - 1] ?? 6;

/** The vehicles are drawn a little big, so they read on a phone. */
const SCALE = 1.35;
/** The middle of the lane both vehicles are in (the upper one: keep left). */
const LANE = 45;

const YAW = 0;
const FLAT = { x: -160, y: -60, w: 760, h: 176 };

/** On a phone the road turns into the picture over a deeper flat (`lab-frame.ts`). */
const PHONE_FLAT = { x: -160, y: -300, w: 760, h: 660 };

const FRAMES = {
  wide: {
    yaw: YAW,
    flat: FLAT,
    view: roadView(YAW, FLAT, [-4, 404], [0, 116]),
  },
  phone: {
    yaw: PHONE_YAW,
    flat: PHONE_FLAT,
    view: roadView(PHONE_YAW, PHONE_FLAT, [-4, 404], [20, 100]),
  },
};

/** Everything the lab draws, to fetch before it shows. */
const USES = {
  // Every way the physics turns them (a car that hits the crate may slew).
  you: runHeadings("you"),
  lorry: runHeadings("lorry"),
  "house-a": [90],
  "house-b": [90],
  "tree-large": undefined,
  "tree-round": undefined,
  bush: undefined,
  lamp: [90],
};
export const PICTURES = [
  ...new Set([...picturesOf(YAW, USES), ...picturesOf(PHONE_YAW, USES)]),
];

function runHeadings(id: "you" | "lorry"): number[] {
  const seen = new Set<number>([0]);
  for (const surface of ["wet", "dry"] as const) {
    for (const gap of GAPS) {
      for (const r of headingsOf(gapRun(gap, surface).tracks[id])) seen.add(r);
    }
  }
  return [...seen];
}

/** The lorry, with its back at `x`. */
function Lorry({ x }: { x: number }) {
  // `x` is the lorry's back: the count starts when the post passes it.
  return (
    <g
      transform={`translate(${x + (LENGTH.lorry * SCALE) / 2} ${LANE}) scale(${SCALE})`}
    >
      <Vehicle name="lorry" heading={0} />
    </g>
  );
}

/** Your car, with its front at `front`. */
function Car({ front }: { front: number }) {
  return (
    <g
      transform={`translate(${front - (LENGTH.you * SCALE) / 2} ${LANE}) scale(${SCALE})`}
    >
      <Vehicle name="you" heading={0} />
    </g>
  );
}

/** The flat: grass, the road, raised pavements (the centre line is the caller's). */
function Ground({ flat, wet }: { flat: typeof FLAT; wet?: boolean }) {
  const left = flat.x;
  return (
    <g>
      <rect x={left} y={flat.y} width={flat.w} height={flat.h} fill={GRASS} />
      <rect x={left} y="30" width={flat.w} height="60" fill={TAR} />
      {wet ? (
        // A wet road's sheen.
        <rect
          x={left}
          y="30"
          width={flat.w}
          height="60"
          fill="#9cc7ff"
          opacity="0.12"
        />
      ) : null}
      <Block
        x={left}
        y={20}
        w={flat.w}
        h={10}
        z={2}
        fill={PAVEMENT}
        side={KERB}
      />
      <Block
        x={left}
        y={90}
        w={flat.w}
        h={10}
        z={2}
        fill={PAVEMENT}
        side={KERB}
      />
    </g>
  );
}

/** Houses and trees along the road, far side and near, from `from` on. */
function Roadside({
  from = -160,
  phone = false,
}: {
  from?: number;
  phone?: boolean;
}) {
  const things = [];
  for (let x = from, i = 0; x < 820; x += 92, i += 1) {
    const far = i % 3;
    things.push(
      far === 0 ? (
        <Thing key={`f${x}`} name="house-a" x={x} y={-8} size={0.62} />
      ) : far === 1 ? (
        <Thing key={`f${x}`} name="tree-large" x={x} y={8} size={0.8} />
      ) : (
        <Thing key={`f${x}`} name="house-b" x={x} y={-6} size={0.62} />
      ),
    );
  }
  for (let x = from + 46, i = 0; x < 820; x += 138, i += 1) {
    things.push(
      <Thing
        key={`n${x}`}
        name={i % 2 === 0 ? "bush" : "tree-round"}
        x={x}
        y={i % 2 === 0 ? 106 : 112}
        size={i % 2 === 0 ? 1 : 0.7}
      />,
    );
  }
  if (phone) {
    // What the turned view shows beyond the first rows.
    for (let x = from + 30, i = 0; x < 820; x += 120, i += 1) {
      things.push(
        <Thing
          key={`b${x}`}
          name={i % 2 === 0 ? "tree-large" : "house-b"}
          x={x}
          y={-70}
          size={i % 2 === 0 ? 0.8 : 0.62}
        />,
        <Thing
          key={`v${x}`}
          name={i % 2 === 0 ? "tree-round" : "bush"}
          x={x + 60}
          y={170}
          size={i % 2 === 0 ? 0.7 : 1}
        />,
      );
    }
  }
  return <g>{things}</g>;
}

/** Rain, in the air over the road. */
function Rain() {
  return (
    <g stroke="#9cc7ff" strokeWidth="1.2" opacity="0.5">
      {Array.from({ length: 16 }, (_, i) => (
        <Stand key={i} x={12 + i * 25} y={i % 2 === 0 ? 40 : 70}>
          <line x1="3" y1={-46 - (i % 3) * 8} x2="-1" y2={-36 - (i % 3) * 8} />
        </Stand>
      ))}
    </g>
  );
}

/** The crate that falls off the lorry: a box standing on the road. */
function Crate({ x, y = LANE }: { x: number; y?: number }) {
  const cam = useCamera();
  const tall = round(11 * cam.rise, 2);
  const deep = round(11 * cam.d, 2);
  return (
    <Stand x={x + 6} y={y}>
      <ellipse cx="2" cy="1" rx="8" ry="2.6" fill="#050608" opacity="0.32" />
      <polygon
        points={`-6,${-tall} 6,${-tall} 6,${-tall - deep} -6,${-tall - deep}`}
        fill="#d9a05a"
        stroke="#7a4f1c"
        strokeWidth="0.8"
      />
      <rect
        x="-6"
        y={-tall}
        width="12"
        height={tall}
        fill="#c98a3c"
        stroke="#7a4f1c"
        strokeWidth="0.8"
      />
      <line
        x1="-6"
        y1={-tall / 2}
        x2="6"
        y2={-tall / 2}
        stroke="#7a4f1c"
        strokeWidth="0.8"
      />
    </Stand>
  );
}

// ---- explore: count the gap ------------------------------------------------

/** Road units per second of gap, and where the lorry's back is. */
const PER_SECOND = 45;
const LORRY_BACK = 312;
const POST_FROM = 404;

type ExploreState = { gap: number; counted: number[] };

function Explore({ children }: { children?: React.ReactNode }) {
  const block = useBlock();
  const phone = usePhone();
  const shot = phone ? FRAMES.phone : FRAMES.wide;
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
  const post = React.useRef<SVGGElement>(null);
  const scenery = React.useRef<SVGGElement>(null);
  const frame = React.useRef(0);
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
    const gap = s.gap;
    const lead = (POST_FROM - LORRY_BACK) / PER_SECOND;
    const started = performance.now();
    setCount(0);
    setShown(null);
    let last = 0;
    const tick = (now: number) => {
      const t = (now - started) / 1000;
      const x = POST_FROM - t * PER_SECOND;
      post.current?.setAttribute("transform", `translate(${x.toFixed(1)} 0)`);
      scenery.current?.setAttribute(
        "transform",
        `translate(${(x - POST_FROM).toFixed(1)} 0)`,
      );
      const whole = Math.max(0, Math.min(gap, Math.floor(t - lead)));
      if (whole !== last) {
        last = whole;
        setCount(whole);
      }
      if (t - lead < gap) {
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
  };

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

  const counting = count !== null;
  const carFront = LORRY_BACK - s.gap * PER_SECOND;
  const verdict = shown === null ? null : gapVerdict(shown);

  return (
    <div className="flex flex-col gap-4">
      <Prompt>{children}</Prompt>
      <div className="rounded-soft bg-ink/90 p-3 dark:bg-paper-2">
        <IsoStage
          width={shot.flat.w}
          height={shot.flat.h}
          yaw={shot.yaw}
          crop={shot.view}
          label={`Your car is ${Math.round(gapMetres(s.gap))} metres behind a lorry at ${FOLLOW_KMH} km/h.`}
        >
          <g transform={`translate(${-shot.flat.x} ${-shot.flat.y})`}>
            <Ground flat={shot.flat} />
            <g className={cn("gap-dashes", !active && "gap-dashes-still")}>
              <line
                x1={shot.flat.x}
                y1="60"
                x2={shot.flat.x + shot.flat.w + 48}
                y2="60"
                stroke={YELLOW}
                strokeWidth="2"
                strokeDasharray="14 10"
              />
            </g>
            {/* the houses and trees go by with the post */}
            <g ref={scenery}>
              <Roadside phone={phone} />
            </g>
            {/* the post beside the road: the fixed mark you count from */}
            <g ref={post} transform={`translate(${POST_FROM} 0)`}>
              <line
                x1="0"
                y1="30"
                x2="0"
                y2="90"
                stroke="#ffb224"
                strokeWidth="1.5"
                strokeDasharray="3 3"
                opacity="0.8"
              />
              {/* on the near pavement, so the lorry never hides it; lit up
                  while the count is at 0 */}
              <Stand y={95}>
                <ellipse
                  cx="2"
                  cy="0.5"
                  rx="5"
                  ry="2"
                  fill="#050608"
                  opacity="0.3"
                />
                <rect x="-1.6" y="-30" width="3.2" height="30" fill="#c9ced6" />
                {count === 0 ? (
                  <rect
                    x="-12"
                    y="-48"
                    width="24"
                    height="22"
                    rx="5"
                    fill="none"
                    stroke="#fff"
                    strokeWidth="2.5"
                  />
                ) : null}
                <rect
                  x="-8"
                  y="-44"
                  width="16"
                  height="14"
                  rx="2.5"
                  fill="#ffb224"
                  stroke="#7a4a00"
                  strokeWidth="1"
                />
              </Stand>
            </g>
            <Lorry x={LORRY_BACK} />
            <Car front={carFront} />
          </g>
        </IsoStage>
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
            post.current?.setAttribute(
              "transform",
              `translate(${POST_FROM} 0)`,
            );
            scenery.current?.removeAttribute("transform");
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
  const phone = usePhone();
  const shot = phone ? FRAMES.phone : FRAMES.wide;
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

  // The verdict waits for the drive: the stop (or the hit) plays first.
  const watching = React.useRef<number | undefined>(undefined);
  React.useEffect(() => () => window.clearTimeout(watching.current), []);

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
    const run = gapRun(s.gap, surface);
    // Until the car is at rest (or a moment after it hits the crate).
    const end = run.tracks.you.at(-1)?.x ?? 0;
    const still =
      run.tracks.you.find((k) => Math.abs(k.x - end) < 0.5)?.t ?? run.seconds;
    const ms = block.preview
      ? 0
      : Math.round(
          (run.hitAt === null ? still : Math.min(still, run.hitAt + 0.9)) *
            1000,
        ) + 300;
    window.clearTimeout(watching.current);
    watching.current = window.setTimeout(() => judgeLatest.current(), ms);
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
  const crate = START + have * PER_METRE;
  const thinkEnd = START + stop.thinking * PER_METRE;
  const stopAt = START + stop.total * PER_METRE;
  const hit = played && !inTime;
  // The moves are the physics' (`following-physics.ts`): you react, then
  // brake as the lesson's model does; the lorry drives on; hit the crate
  // and it is shoved along. The bars keep time with it, and run to where
  // the car really ends up (a car that hits the crate slides on with it).
  const physics = gapRun(s.gap, surface);
  const rest = inTime ? Math.min(stopAt, crate) : frontAtEnd(physics);
  const you = physics.tracks.you;
  const restAt =
    you.find((k) => Math.abs(k.x - (you.at(-1)?.x ?? 0)) < 0.5)?.t ??
    physics.seconds;
  const tracks = useTracks(physics.tracks, {
    duration: physics.seconds,
    // Back to the start while you choose again (Try again).
    run: `${run}-${s.gap}-${s.phase === "choosing" ? "set" : "go"}`,
    finished: played && !moving,
    paused: !played,
  });
  const brakeMs = Math.max(
    120,
    Math.round((inTime ? physics.braking : restAt - 0.75) * 1000),
  );
  const timing = {
    "--brake-ms": `${brakeMs}ms`,
    // A steady stop covers ground as 2u - u²: this curve is that.
    "--brake-ease": "cubic-bezier(0.33, 0.67, 0.67, 1)",
    "--hit-at": `${Math.round((physics.hitAt ?? 0) * 1000)}ms`,
  } as React.CSSProperties;

  return (
    <div className="flex flex-col gap-4">
      <Prompt>{children}</Prompt>
      <div className="relative rounded-soft bg-ink/90 p-3 dark:bg-paper-2">
        <IsoStage
          key={run}
          width={shot.flat.w}
          height={shot.flat.h}
          yaw={shot.yaw}
          crop={shot.view}
          wet={surface === "wet"}
          label={
            played
              ? `With a gap of ${s.gap} seconds you ${inTime ? "stop before" : "hit"} the crate.`
              : `Your car is ${s.gap} seconds behind a lorry on a wet road.`
          }
        >
          <g transform={`translate(${-shot.flat.x} ${-shot.flat.y})`}>
            <Ground flat={shot.flat} wet={surface === "wet"} />
            <line
              x1={shot.flat.x}
              y1="60"
              x2={shot.flat.x + shot.flat.w}
              y2="60"
              stroke={YELLOW}
              strokeWidth="2"
              strokeDasharray="14 10"
            />
            <Roadside phone={phone} />
            {/* the road you used: grey while you react, red while you brake */}
            {played ? (
              <g>
                <rect
                  className={cn(moving && "gap-bar")}
                  style={timing}
                  x={START}
                  y="53"
                  height="5"
                  width={Math.max(0, Math.min(thinkEnd, rest) - START)}
                  fill="#9aa0a6"
                />
                <rect
                  className={cn(moving && "gap-bar gap-bar-late")}
                  style={timing}
                  x={Math.min(thinkEnd, rest)}
                  y="53"
                  height="5"
                  width={Math.max(0, rest - thinkEnd)}
                  fill="#e5484d"
                />
              </g>
            ) : null}
            <g ref={tracks.bind("lorry")} style={tracks.rest("lorry")}>
              <g transform={`scale(${SCALE})`}>
                <Vehicle name="lorry" {...tracks.facing("lorry")} />
              </g>
            </g>
            {played ? (
              <g ref={tracks.bind("crate")} style={tracks.rest("crate")}>
                <g className={cn(moving && "gap-crate")}>
                  <g
                    className={cn(moving && hit && "gap-knock")}
                    style={timing}
                  >
                    <Crate x={-6} y={0} />
                  </g>
                </g>
                {/* the "!" rides with the crate as it is shoved along */}
                {hit ? (
                  <Stand x={0} y={0}>
                    <g className={cn(moving && "gap-hit")} style={timing}>
                      <circle cx="0" cy="-34" r="9" fill="#e5484d" />
                      <text
                        x="0"
                        y="-29.5"
                        textAnchor="middle"
                        fontSize="13"
                        fontWeight="700"
                        fill="#fff"
                      >
                        !
                      </text>
                    </g>
                  </Stand>
                ) : null}
              </g>
            ) : null}
            <g ref={tracks.bind("you")} style={tracks.rest("you")}>
              <g transform={`scale(${SCALE})`}>
                <Vehicle name="you" {...tracks.facing("you")} />
              </g>
            </g>
            {surface === "wet" ? <Rain /> : null}
          </g>
        </IsoStage>
        {moving && hit ? (
          <SceneFlag
            key={`hit-${run}`}
            delay={Math.round((physics.hitAt ?? 0) * 1000)}
          >
            Hit
          </SceneFlag>
        ) : null}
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
