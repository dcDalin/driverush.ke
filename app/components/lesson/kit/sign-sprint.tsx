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
 */
import "./sign-sound.css";

import * as React from "react";

import { Icon } from "~/components/brand/icon";
import { FlameIcon, SoundIcon } from "~/components/brand/icons";
import { SignImage } from "~/components/brand/sign-image";
import { Button } from "~/components/ui/button";
import {
  NEXT_MS,
  nextRound,
  POINTS,
  type Round,
  sprintMultiplier,
  sprintPool,
  TILES,
  WRONG_MS,
} from "~/lib/lesson/sign-sprint";
import type { SignPage } from "~/lib/road-sign-pages";
import { playSfx, playVoice, stopVoice, warmVoice } from "~/lib/sounds";
import { cn } from "~/lib/utils";

import { feel } from "../feel";
import { useBlock } from "../lesson-runtime";
import { AnswerButton, type AnswerState, Prompt } from "./parts";
import { SignArt } from "./sign-art";
import { useSpeaking } from "./sign-voice";

type Saved = { best: number; runs: number };
type Phase = "ready" | "running" | "over";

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
  const [round, setRound] = React.useState<Round | null>(null);
  const [score, setScore] = React.useState(0);
  const [streak, setStreak] = React.useState(0);
  const [right, setRight] = React.useState(0);
  const [missed, setMissed] = React.useState<SignPage[]>([]);
  const [left, setLeft] = React.useState(seconds);
  const [newBest, setNewBest] = React.useState(false);
  const { active, result, complete, setFooter, save, sound } = block;
  const speaking = useSpeaking(round?.target.audioSrc);

  const timers = React.useRef<number[]>([]);
  const recent = React.useRef<string[]>([]);
  const later = React.useCallback((ms: number, run: () => void) => {
    timers.current.push(window.setTimeout(run, ms));
  }, []);
  const clearTimers = React.useCallback(() => {
    for (const t of timers.current) window.clearTimeout(t);
    timers.current = [];
  }, []);
  React.useEffect(
    () => () => {
      clearTimers();
      stopVoice();
    },
    [clearTimers],
  );

  // Every name ready before its round comes.
  React.useEffect(() => {
    if (sound && active) for (const s of pool) warmVoice(s.audioSrc);
  }, [sound, active, pool]);

  const deal = React.useCallback(
    (n: number) => {
      const next = nextRound(pool, recent.current, n);
      if (!next) return;
      recent.current = [next.target.slug, ...recent.current].slice(0, 3);
      setRound(next);
      if (sound) playVoice(next.target.audioSrc);
    },
    [pool, sound],
  );

  // The end of a round: the score, the best kept, the block done.
  const finish = React.useRef<() => void>(() => {});
  finish.current = () => {
    clearTimers();
    stopVoice();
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

  const start = React.useCallback(() => {
    clearTimers();
    feel("next", sound);
    setScore(0);
    setStreak(0);
    setRight(0);
    setMissed([]);
    setNewBest(false);
    setLeft(seconds);
    setPhase("running");
    recent.current = [];
    deal(1);
    const ends = Date.now() + seconds * 1000;
    const tick = () => {
      const remain = Math.max(0, Math.ceil((ends - Date.now()) / 1000));
      setLeft(remain);
      if (remain <= 0) finish.current();
      else later(250, tick);
    };
    later(250, tick);
  }, [deal, seconds, sound, clearTimers, later]);

  const tap = (i: number) => {
    if (!round || round.picked !== null || phase !== "running") return;
    const tile = round.tiles[i];
    if (!tile) return;
    setRound({ ...round, picked: i });
    if (tile.slug === round.target.slug) {
      // The tap's own sound is the answer button's.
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
      // The right one lit, and its name said again: learnt as it is missed.
      if (sound) later(300, () => playVoice(round.target.audioSrc));
      later(WRONG_MS, () => deal(round.n + 1));
    }
  };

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
    } else if (phase === "running") {
      setFooter({ tone: "neutral", message: "Tap the sign you hear." });
    }
  }, [active, phase, pool.length, start, setFooter, result, complete]);

  const mult = sprintMultiplier(streak);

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
                  className="dr-pop flex flex-col items-center gap-1 text-center"
                  style={{ "--i": i } as React.CSSProperties}
                >
                  <SignArt slug={s.slug} label={s.name} size="md" />
                  <span className="text-[12px] leading-tight font-semibold text-ink">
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
        <span className="font-money text-[15px] font-bold text-ink-2 tabular-nums">
          {left}s
        </span>
      </div>
      <div className="h-1.5 overflow-hidden rounded-full bg-line">
        <div
          key={runs}
          className="sprint-clock h-full bg-state-now"
          style={
            { "--sprint-ms": `${seconds * 1000}ms` } as React.CSSProperties
          }
        />
      </div>
      <div className="flex min-h-14 items-center justify-center">
        {sound ? (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            data-speaking={speaking || undefined}
            onClick={() => playVoice(round.target.audioSrc)}
          >
            <Icon icon={SoundIcon} size={16} />
            {speaking ? "Listen…" : "Say it again"}
          </Button>
        ) : (
          <p className="lt-heading m-0 text-center">{round.target.name}</p>
        )}
      </div>
      <div
        key={round.n}
        role="group"
        aria-label="Signs"
        className="grid grid-cols-2 gap-3"
      >
        {round.tiles.map((t, i) => (
          <AnswerButton
            key={t.slug}
            tile
            state={stateOf(i)}
            disabled={round.picked !== null}
            onClick={() => tap(i)}
            className={cn(
              "dr-pop aspect-square p-3",
              stateOf(i) === "wrong" && "dr-shake",
            )}
          >
            <SignImage
              sign={t}
              label={t.name}
              className="aspect-square w-full max-w-28 rounded-soft"
            />
          </AnswerButton>
        ))}
      </div>
    </div>
  );
}
