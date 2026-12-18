/**
 * `<SignSprint>`: a lesson's closer, against the clock. The voice says a
 * sign's name, four signs drop in, a tap answers and the next name plays
 * at once. Three right in a row lights the flame (points ×2), six makes it
 * ×3; a wrong tap shakes, lights the right sign and says its name, and the
 * flame goes out. When the time is up: the score, the best, and every
 * sign missed, each a tap to hear.
 *
 *     <SignSprint id="sprint" category="informatory" seconds={45}>
 *       Every sign in this lesson, and a few you know already.
 *     </SignSprint>
 *
 * The pool is the signs named (`signs`, page slugs) and every sign of a
 * class (`category`, as the trainer's: warning, informatory, …). Not
 * scored: done once one round is played; the best is kept with the block.
 * With the lesson's sound off, the name is written instead.
 *
 * Fair to the second, and the voice never talks over itself: Start counts
 * 3, 2, 1 while the chart's picture and the first names load, so no round
 * opens on blank tiles or in silence; the clock stops while a wrong answer
 * is put right (the next name waits for the right one's to end), and while
 * the block is not in play or the page is hidden; a fresh round ignores a
 * tap for a beat, so a double tap answers once. The tiles fit the screen
 * (`.sign-fit`): all four show with the clock, on any phone.
 */
import "./sign-sound.css";

import { Icon } from "@workspace/ui/components/icons/icon";
import { FlameIcon, SoundIcon } from "@workspace/ui/components/icons/icons";
import { Button } from "@workspace/ui/components/ui/button";
import { cn } from "@workspace/ui/lib/utils";
import * as React from "react";

import { SignImage } from "~/components/brand/sign-image";
import {
  AFTER_NAME_MS,
  ARM_MS,
  COUNT_FROM,
  COUNT_MS,
  NEXT_MS,
  nextRound,
  POINTS,
  type Round,
  type SprintClock,
  sprintClock,
  sprintMultiplier,
  sprintPool,
  TILES,
  WRONG_MAX_MS,
  WRONG_MS,
} from "~/lib/lesson/sign-sprint";
import type { SignPage } from "~/lib/road-sign-pages";
import { loadVoice, playSfx, warmVoice } from "~/lib/sounds";

import { feel } from "../feel";
import { useBlock } from "../lesson-runtime";
import { AnswerButton, type AnswerState, Prompt } from "./parts";
import { SignArt } from "./sign-art";
import { loadSignPictures, useBlockVoice, useSpeaking } from "./sign-voice";

type Saved = { best: number; runs: number };
type Phase = "ready" | "counting" | "running" | "over";

/** How long the first pictures and name may take before the clock goes anyway. */
const LOAD_CAP_MS = 4000;

export function SignSprint({
  signs,
  category,
  seconds: secondsProp = 45,
  children,
}: {
  id: string;
  signs?: string;
  category?: string;
  seconds?: number | string;
  children?: React.ReactNode;
}) {
  const seconds = Number(secondsProp) || 45;
  const block = useBlock();
  const pool = React.useMemo(
    () => sprintPool(signs, category),
    [signs, category],
  );
  const saved = (block.savedState as Saved | undefined) ?? {
    best: 0,
    runs: 0,
  };
  const [best, setBest] = React.useState(saved.best);
  const [runs, setRuns] = React.useState(saved.runs);
  const [phase, setPhase] = React.useState<Phase>("ready");
  const [count, setCount] = React.useState(COUNT_FROM);
  const [round, setRound] = React.useState<Round | null>(null);
  const [score, setScore] = React.useState(0);
  const [streak, setStreak] = React.useState(0);
  const [right, setRight] = React.useState(0);
  const [missed, setMissed] = React.useState<SignPage[]>([]);
  const [left, setLeft] = React.useState(seconds * 1000);
  const [newBest, setNewBest] = React.useState(false);
  const { active, result, complete, setFooter, save, sound } = block;
  const speaking = useSpeaking(round?.target.audioSrc);
  const voice = useBlockVoice(active);

  const timers = React.useRef<number[]>([]);
  const recent = React.useRef<string[]>([]);
  const clock = React.useRef<SprintClock | null>(null);
  // Why the clock is stopped: putting a wrong answer right, the block not
  // in play, the page hidden. It runs only when none holds.
  const holds = React.useRef(new Set<string>());
  const armedAt = React.useRef(0);
  const later = React.useCallback((ms: number, run: () => void) => {
    timers.current.push(window.setTimeout(run, ms));
  }, []);
  const clearTimers = React.useCallback(() => {
    for (const t of timers.current) window.clearTimeout(t);
    timers.current = [];
  }, []);
  React.useEffect(() => clearTimers, [clearTimers]);

  const hold = React.useCallback((why: string, on: boolean) => {
    const c = clock.current;
    if (on) holds.current.add(why);
    else holds.current.delete(why);
    if (!c) return;
    if (holds.current.size > 0) c.pause(Date.now());
    else c.resume(Date.now());
  }, []);

  // Every name ready before its round comes.
  React.useEffect(() => {
    if (sound && active) for (const s of pool) warmVoice(s.audioSrc);
  }, [sound, active, pool]);

  const deal = React.useCallback(
    (n: number) => {
      const next = nextRound(pool, recent.current, n);
      if (!next) return;
      recent.current = [next.target.slug, ...recent.current].slice(0, 3);
      armedAt.current = Date.now() + ARM_MS;
      setRound(next);
      if (sound) voice.say(next.target.audioSrc);
    },
    [pool, sound, voice],
  );

  // The end of a round: the score, the best kept, the block done.
  const finish = React.useRef<() => void>(() => {});
  finish.current = () => {
    clearTimers();
    voice.hush();
    clock.current = null;
    if (sound) playSfx("complete");
    const isBest = score > best;
    const next = { best: Math.max(best, score), runs: runs + 1 };
    setBest(next.best);
    setRuns(next.runs);
    setNewBest(isBest && score > 0);
    setPhase("over");
    save(next);
    if (!result) {
      complete(
        { score: 100, tries: 0, revealed: false },
        { tone: "neutral", title: `${right} right, ${score} points.` },
      );
    }
  };

  // The clock, read four times a second; it ends the round at nothing.
  const tick = React.useCallback(() => {
    const c = clock.current;
    if (!c) return;
    const ms = c.left(Date.now());
    setLeft(ms);
    if (ms <= 0) finish.current();
    else later(250, tick);
  }, [later]);

  const start = React.useCallback(() => {
    clearTimers();
    voice.hush();
    feel("next", sound);
    setScore(0);
    setStreak(0);
    setRight(0);
    setMissed([]);
    setNewBest(false);
    setLeft(seconds * 1000);
    setRound(null);
    setCount(COUNT_FROM);
    setPhase("counting");
    recent.current = [];
    holds.current.delete("putting-right");
    // The first round is chosen now, so its name loads with the pictures
    // while the count runs; the clock starts when both are in (or late).
    const first = nextRound(pool, [], 1);
    const loaded = Promise.race([
      Promise.all([
        loadSignPictures(),
        sound ? loadVoice(first?.target.audioSrc) : Promise.resolve(true),
      ]),
      new Promise((resolve) => window.setTimeout(resolve, LOAD_CAP_MS)),
    ]);
    let counted = false;
    let ready = false;
    const go = () => {
      if (!counted || !ready) return;
      setPhase("running");
      clock.current = sprintClock(seconds * 1000, Date.now());
      if (holds.current.size > 0) clock.current.pause(Date.now());
      if (first) {
        recent.current = [first.target.slug];
        armedAt.current = Date.now() + ARM_MS;
        setRound(first);
        if (sound) voice.say(first.target.audioSrc);
      } else deal(1);
      later(250, tick);
    };
    for (let i = 1; i < COUNT_FROM; i++) {
      later(COUNT_MS * i, () => setCount(COUNT_FROM - i));
    }
    later(COUNT_MS * COUNT_FROM, () => {
      counted = true;
      go();
    });
    void loaded.then(() => {
      ready = true;
      go();
    });
  }, [clearTimers, voice, sound, seconds, pool, deal, later, tick]);

  const tap = (i: number) => {
    if (!round || round.picked !== null || phase !== "running") return;
    if (Date.now() < armedAt.current) return;
    const tile = round.tiles[i];
    if (!tile) return;
    setRound({ ...round, picked: i });
    if (tile.slug === round.target.slug) {
      // The tap's own sound is the answer button's; the name is done with.
      voice.hush();
      const s = streak + 1;
      setStreak(s);
      setRight((n) => n + 1);
      setScore((p) => p + POINTS * sprintMultiplier(s));
      later(NEXT_MS, () => deal(round.n + 1));
    } else {
      feel("wrong", sound);
      setStreak(0);
      setMissed((all) =>
        all.some((m) => m.slug === round.target.slug)
          ? all
          : [...all, round.target],
      );
      // Putting it right costs no time: the clock waits while the right
      // sign is lit and its name said, and the next name waits for it.
      hold("putting-right", true);
      let moved = false;
      const move = () => {
        if (moved) return;
        moved = true;
        hold("putting-right", false);
        deal(round.n + 1);
      };
      if (sound) {
        voice.say(round.target.audioSrc, {
          delay: 300,
          onEnd: () => later(AFTER_NAME_MS, move),
        });
        later(WRONG_MAX_MS, move);
      } else later(WRONG_MS, move);
    }
  };

  // Not in play (scrolled back, the lesson moved on) or the page hidden:
  // the clock stops, and starts again on return.
  React.useEffect(() => {
    hold("away", !active);
  }, [active, hold]);
  React.useEffect(() => {
    const seen = () => hold("hidden", document.hidden);
    seen();
    document.addEventListener("visibilitychange", seen);
    return () => document.removeEventListener("visibilitychange", seen);
  }, [hold]);

  // The bar under the block: Start, then quiet while the clock runs.
  React.useEffect(() => {
    if (!active) return;
    if (phase === "ready") {
      setFooter({
        tone: "neutral",
        message: pool.length < TILES ? "Not enough signs to play." : undefined,
        primary: {
          label: "Start",
          onClick: start,
          disabled: pool.length < TILES,
        },
        secondary: result
          ? {
              label: "Skip",
              onClick: () =>
                complete({ score: 100, tries: 0, revealed: false }),
            }
          : undefined,
      });
    } else if (phase === "counting") {
      setFooter({ tone: "neutral", message: "Get ready…" });
    } else if (phase === "running") {
      setFooter({
        tone: "neutral",
        message: sound ? "Tap the sign you hear." : "Tap the sign named.",
      });
    }
  }, [active, phase, pool.length, start, setFooter, result, complete, sound]);

  const mult = sprintMultiplier(streak);
  const secondsLeft = Math.ceil(left / 1000);

  if (phase === "over") {
    return (
      <div className="flex flex-col gap-4">
        <div className="flex flex-col items-center gap-1 rounded-2xl border-2 border-line bg-tile p-5 text-center lip-tile">
          <p className="m-0 text-[13px] font-semibold tracking-wide text-ink-2 uppercase">
            Time
          </p>
          <p className="lt-heading m-0 text-[40px] leading-none">
            <span
              className="dr-count font-money"
              style={{ "--dr-to": score } as React.CSSProperties}
            >
              <span className="sr-only">{score}</span>
            </span>{" "}
            <span className="text-[18px] text-ink-2">points</span>
          </p>
          <p className="m-0 text-[14px] text-ink-2">
            {right} right · best {best}
          </p>
          {newBest ? (
            <p className="dr-pop m-0 mt-1 rounded-full bg-success-soft px-3 py-1 text-[13px] font-bold text-success-strong">
              New best
            </p>
          ) : null}
        </div>
        {missed.length > 0 ? (
          <div className="flex flex-col gap-2">
            <p className="m-0 text-[14px] font-bold text-ink">
              Missed this time{sound ? ": tap to hear" : ""}
            </p>
            <ul className="m-0 grid list-none grid-cols-3 gap-3 p-0">
              {missed.map((s, i) => (
                <li
                  key={s.slug}
                  className="dr-pop flex min-w-0 flex-col items-center gap-1 text-center"
                  style={{ "--i": i } as React.CSSProperties}
                >
                  <SignArt slug={s.slug} label={s.name} size="md" />
                  <span className="text-[12px] leading-tight font-semibold break-words text-ink">
                    {s.name}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        ) : (
          <p className="m-0 text-[14px] font-semibold text-success-strong">
            Not one missed.
          </p>
        )}
        <Button
          type="button"
          variant="paper"
          className="self-center"
          onClick={start}
        >
          Go again
        </Button>
      </div>
    );
  }

  if (phase === "counting") {
    return (
      <div
        className="flex min-h-56 flex-col items-center justify-center gap-2"
        aria-live="assertive"
      >
        <p className="m-0 text-[14px] font-semibold text-ink-2">
          {sound ? "Listen for the name" : "Read the name"}
        </p>
        <p
          key={count}
          className="dr-pop m-0 font-money text-[72px] leading-none font-bold text-ink tabular-nums"
        >
          {count}
        </p>
      </div>
    );
  }

  if (phase === "ready" || !round) {
    return (
      <div className="flex flex-col gap-4">
        {children ? <Prompt>{children}</Prompt> : null}
        <div className="flex items-center gap-4 rounded-2xl border-2 border-line bg-tile p-4 lip-tile">
          <span className="grid size-14 shrink-0 place-items-center rounded-full bg-rush text-primary-foreground">
            <Icon icon={SoundIcon} size={26} />
          </span>
          <div className="flex min-w-0 flex-col gap-0.5">
            <p className="m-0 text-[16px] font-bold text-ink">
              {`Sign sprint, ${seconds} seconds`}
            </p>
            <p className="m-0 text-[14px] leading-snug text-ink-2">
              {sound ? "Hear a name" : "Read a name"}
              {", tap its sign. Three in a row doubles your points."}
            </p>
            {best > 0 ? (
              <p className="m-0 text-[13px] font-semibold text-ink-2">
                Your best: {best}
              </p>
            ) : null}
          </div>
        </div>
      </div>
    );
  }

  const stateOf = (i: number): AnswerState => {
    if (round.picked === null) return "idle";
    const tile = round.tiles[i];
    const isTarget = tile?.slug === round.target.slug;
    if (i === round.picked) return isTarget ? "right" : "wrong";
    return isTarget ? "missed" : "idle";
  };

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center justify-between gap-3">
        <span className="font-money text-[15px] font-bold text-ink tabular-nums">
          {score}
        </span>
        <span
          className={cn(
            "flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[13px] font-bold",
            mult > 1 ? "bg-warning-soft text-warning-strong" : "text-ink-3",
          )}
          aria-live="polite"
        >
          <Icon
            icon={FlameIcon}
            size={15}
            className={mult > 1 ? "sprint-flame" : undefined}
          />
          {mult > 1 ? `×${mult}` : streak}
        </span>
        <span
          className={cn(
            "font-money text-[15px] font-bold tabular-nums",
            secondsLeft <= 5 ? "text-danger-strong" : "text-ink-2",
          )}
        >
          {secondsLeft}s
        </span>
      </div>
      <div className="h-1.5 overflow-hidden rounded-full bg-line">
        {/* The bar follows the clock, so it stops when the clock does. */}
        <div
          className="h-full origin-left bg-state-now transition-transform duration-300 ease-linear"
          style={{ transform: `scaleX(${left / (seconds * 1000)})` }}
        />
      </div>
      <div className="flex min-h-11 items-center justify-center">
        {sound ? (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            data-speaking={speaking || undefined}
            disabled={round.picked !== null}
            onClick={() => voice.say(round.target.audioSrc)}
          >
            <Icon icon={SoundIcon} size={16} />
            {speaking ? "Listen…" : "Say it again"}
          </Button>
        ) : (
          <p className="lt-heading m-0 text-center text-balance">
            {round.target.name}
          </p>
        )}
      </div>
      <div
        key={round.n}
        role="group"
        aria-label="Signs"
        data-tiles={round.tiles.length}
        className="sign-fit"
        style={{ "--sign-room": "19rem" } as React.CSSProperties}
      >
        {round.tiles.map((t, i) => (
          <AnswerButton
            key={t.slug}
            tile
            state={stateOf(i)}
            disabled={round.picked !== null}
            onClick={() => tap(i)}
            className={cn(
              "dr-pop aspect-square justify-center p-2",
              stateOf(i) === "wrong" && "dr-shake",
            )}
          >
            <SignImage
              sign={t}
              label={t.name}
              className="aspect-square w-full rounded-soft"
            />
          </AnswerButton>
        ))}
      </div>
    </div>
  );
}
