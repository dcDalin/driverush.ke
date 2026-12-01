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
 * The rules and figures are `app/lib/lesson/following.ts`.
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
import { trueFalseScore } from "~/lib/lesson/score";
import { stoppingDistance, type Surface } from "~/lib/lesson/stopping";
import { cn } from "~/lib/utils";

import { Prompt } from "../kit/parts";
import { cue } from "../kit/use-question";
import { useBlock } from "../lesson-runtime";

const WORDS = ["", "one", "two", "three", "four", "five", "six"];
const MIN = GAPS[0];
const MAX = GAPS[GAPS.length - 1] ?? 6;

/** The vehicles are drawn a little big, so they read on a phone. */
const SCALE = 1.35;
/** The middle of the lane both vehicles are in (the upper one: keep left). */
const LANE = 45;

/** The lorry, with its back at `x`. */
function Lorry({ x }: { x: number }) {
  return (
    <g transform={`translate(${x} ${LANE}) scale(${SCALE})`}>
      <rect y="-8" width="46" height="16" rx="2" fill="#d9dde3" />
      <rect x="48" y="-6.5" width="15" height="13" rx="3" fill="#e5484d" />
      <rect x="55" y="-4.5" width="6" height="9" rx="1" fill="#3a3d44" />
    </g>
  );
}

/** Your car, with its front at `front`. */
function Car({ front }: { front: number }) {
  return (
    <g transform={`translate(${front} ${LANE}) scale(${SCALE})`}>
      <rect x="-30" y="-6.5" width="30" height="13" rx="4" fill="#4ea1ff" />
      <rect x="-13" y="-4.5" width="8" height="9" rx="1.5" fill="#1d2b3d" />
    </g>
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
  const frame = React.useRef(0);
  const { active, result, complete, setFooter, save } = block;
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
      setS((prev) => {
        const next = {
          ...prev,
          counted: prev.counted.includes(gap)
            ? prev.counted
            : [...prev.counted, gap],
        };
        save(next);
        return next;
      });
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
        <svg
          viewBox="0 0 400 96"
          className="block h-auto w-full"
          role="img"
          aria-label={`Your car is ${Math.round(gapMetres(s.gap))} metres behind a lorry at ${FOLLOW_KMH} km/h.`}
        >
          <rect y="30" width="400" height="60" fill="#3a3d44" />
          <g className={cn("gap-dashes", !active && "gap-dashes-still")}>
            <line
              x1="-48"
              y1="60"
              x2="448"
              y2="60"
              stroke="#e8e8e8"
              strokeWidth="2"
              strokeDasharray="14 10"
            />
          </g>
          {/* the post beside the road: the fixed mark you count from */}
          <g ref={post} transform={`translate(${POST_FROM} 0)`}>
            <rect x="-1.5" y="10" width="3" height="20" fill="#c9ced6" />
            <rect x="-7" y="1" width="14" height="11" rx="2" fill="#ffb224" />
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
          </g>
          <Lorry x={LORRY_BACK} />
          <Car front={carFront} />
        </svg>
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
          onValueChange={([v]) => {
            if (v === undefined) return;
            setShown(null);
            post.current?.setAttribute(
              "transform",
              `translate(${POST_FROM} 0)`,
            );
            setS((prev) => {
              const next = { ...prev, gap: v };
              save(next);
              return next;
            });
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

/** Road units per metre, and where your car's front starts. */
const PER_METRE = 2.6;
const START = 44;
/** How long the car runs on at full speed while you react, in the scene. */
const THINK_MS = 750;

type ChallengeState = {
  gap: number;
  misses: number;
  phase: "choosing" | "wrong" | "done";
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

  const go = React.useCallback(() => {
    setRun((r) => r + 1);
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
          why,
        },
      );
    } else {
      cue(sound, "wrong");
      update({ ...s, phase: "wrong", misses: s.misses + 1 });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [s, inTime, sound, complete, why, stop.total, have]);

  React.useEffect(() => {
    if (!active || result) return;
    if (s.phase === "choosing") {
      setFooter({
        tone: "neutral",
        message: "Set your gap, then go.",
        primary: { label: "Go", onClick: go },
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
  const rest = Math.min(stopAt, crate);
  const hit = played && !inTime;
  // The moves: at full speed while you react, then the brakes.
  const think = Math.min(thinkEnd, rest) - START;
  const brakeMs = inTime
    ? 1500
    : Math.max(
        120,
        Math.round((900 * Math.max(0, rest - thinkEnd)) / (stopAt - thinkEnd)),
      );
  const timing = {
    "--think": `${think}px`,
    "--to": `${rest - START}px`,
    "--brake-ms": `${brakeMs}ms`,
    "--brake-ease": inTime ? "cubic-bezier(0.2, 0.7, 0.3, 1)" : "linear",
    "--hit-at": `${THINK_MS + brakeMs}ms`,
  } as React.CSSProperties;

  return (
    <div className="flex flex-col gap-4">
      <Prompt>{children}</Prompt>
      <div className="rounded-soft bg-ink/90 p-3 dark:bg-paper-2">
        <svg
          key={run}
          viewBox="0 0 400 96"
          className="block h-auto w-full overflow-hidden"
          role="img"
          aria-label={
            played
              ? `With a gap of ${s.gap} seconds you ${inTime ? "stop before" : "hit"} the crate.`
              : `Your car is ${s.gap} seconds behind a lorry on a wet road.`
          }
        >
          <rect y="30" width="400" height="60" fill="#343842" />
          <line
            x1="0"
            y1="60"
            x2="400"
            y2="60"
            stroke="#e8e8e8"
            strokeWidth="2"
            strokeDasharray="14 10"
          />
          {surface === "wet" ? (
            <g stroke="#9cc7ff" strokeWidth="1.2" opacity="0.45">
              {Array.from({ length: 16 }, (_, i) => (
                <line
                  key={i}
                  x1={12 + i * 25}
                  y1={i % 2 === 0 ? 2 : 10}
                  x2={6 + i * 25}
                  y2={i % 2 === 0 ? 12 : 20}
                />
              ))}
            </g>
          ) : null}
          {/* the road you used: grey while you react, red while you brake */}
          {played ? (
            <g>
              <rect
                className={cn(moving && "gap-bar")}
                style={timing}
                x={START}
                y="80"
                height="5"
                width={Math.max(0, Math.min(thinkEnd, rest) - START)}
                fill="#9aa0a6"
              />
              <rect
                className={cn(moving && "gap-bar gap-bar-late")}
                style={timing}
                x={Math.min(thinkEnd, rest)}
                y="80"
                height="5"
                width={Math.max(0, rest - thinkEnd)}
                fill="#e5484d"
              />
            </g>
          ) : null}
          <g className={cn(played && (moving ? "gap-lorry-off" : "hidden"))}>
            <Lorry x={crate + 3} />
          </g>
          {played ? (
            <g className={cn(moving && "gap-crate")}>
              <rect
                x={crate}
                y={LANE - 6}
                width="12"
                height="12"
                rx="1.5"
                fill="#c98a3c"
                stroke="#7a4f1c"
              />
            </g>
          ) : null}
          <g
            className={cn(moving && "gap-car")}
            style={{
              ...timing,
              transform: played ? `translateX(${rest - START}px)` : undefined,
            }}
          >
            <Car front={START} />
          </g>
          {hit ? (
            <g className={cn(moving && "gap-hit")} style={timing}>
              <circle cx={crate + 6} cy="14" r="9" fill="#e5484d" />
              <text
                x={crate + 6}
                y="19"
                textAnchor="middle"
                className="fill-white text-[13px] font-bold"
              >
                !
              </text>
            </g>
          ) : null}
        </svg>
        <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-[13.5px] font-semibold text-white">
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
              <span className={cn("ml-auto", hit && "text-[#ff8a8f]")}>
                {hit
                  ? `${Math.round(stop.total - have)} m short`
                  : `${Math.round(have - stop.total)} m to spare`}
              </span>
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
