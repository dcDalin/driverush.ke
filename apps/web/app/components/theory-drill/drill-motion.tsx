/**
 * The theory drill's moving parts, kept out of the player's layout:
 *
 * - `CountdownRing`: the think time as a ring that drains, green, then
 *   amber for the last three seconds, red for the last one (the store
 *   ticks and buzzes the same seconds).
 * - `VoiceMeter`: bars that move while the voice is reading.
 * - `AnswerPoints`: the answer one point at a time as the voice reaches
 *   it, the points still to come held as quiet slots so nothing below
 *   jumps; a tap shows them all.
 * - `GradeFlash`: a moment's mark after Knew it or Missed it.
 * - `CountUp` and `RunDots` for the result card.
 *
 * Every motion here is a transform or opacity; the overlay's
 * `MotionConfig reducedMotion="user"` stills them for anyone who asked.
 */
import { Icon } from "@workspace/ui/components/icons/icon";
import {
  CheckIcon,
  FlameIcon,
  RefreshIcon,
} from "@workspace/ui/components/icons/icons";
import { cn } from "@workspace/ui/lib/utils";
import { AnimatePresence, motion } from "framer-motion";
import * as React from "react";

import type { DrillQuestion } from "~/data/theory-drill";
import { ease } from "~/lib/motion";
import { subscribeVoice, voiceNow } from "~/lib/sounds";
import { TICK_AT } from "~/lib/theory-drill-store";

/** Whether a voice clip is sounding now. */
function useVoicePlaying(): boolean {
  return React.useSyncExternalStore(
    subscribeVoice,
    () => voiceNow() !== null,
    () => false,
  );
}

// ---- the countdown ----------------------------------------------------------
const RING = 40;
const CIRCUMFERENCE = 2 * Math.PI * RING;

function toneOf(left: number) {
  if (left <= 1) return "text-danger";
  if (left <= TICK_AT[0]) return "text-warning";
  return "text-success";
}

export function CountdownRing({
  seconds,
  startedAt,
  running,
  points,
}: {
  seconds: number;
  startedAt: number;
  running: boolean;
  /** How many points the answer has, said as "Name all 3". */
  points: number;
}) {
  const left = React.useCallback(
    () => Math.max(0, Math.ceil(seconds - (Date.now() - startedAt) / 1000)),
    [seconds, startedAt],
  );
  const [shown, setShown] = React.useState(left);
  React.useEffect(() => {
    if (!running) return;
    setShown(left());
    const timer = window.setInterval(() => setShown(left()), 100);
    return () => window.clearInterval(timer);
  }, [left, running]);
  const ticking = shown <= TICK_AT[0];
  // Where the drain starts, for a ring drawn a moment after the timer began.
  const spent = Math.min(1, (Date.now() - startedAt) / 1000 / seconds);

  return (
    <div className="flex items-center gap-4" role="timer" aria-live="off">
      <span
        className={cn(
          "relative grid size-24 shrink-0 place-items-center transition-colors duration-300",
          toneOf(shown),
        )}
      >
        <svg
          viewBox="0 0 100 100"
          className="absolute inset-0 size-full -rotate-90"
          aria-hidden="true"
        >
          <circle
            cx="50"
            cy="50"
            r={RING}
            fill="none"
            strokeWidth="7"
            className="stroke-current opacity-15"
          />
          <motion.circle
            cx="50"
            cy="50"
            r={RING}
            fill="none"
            strokeWidth="7"
            strokeLinecap="round"
            className="stroke-current"
            strokeDasharray={CIRCUMFERENCE}
            initial={{ strokeDashoffset: spent * CIRCUMFERENCE }}
            animate={{ strokeDashoffset: CIRCUMFERENCE }}
            transition={{ duration: seconds * (1 - spent), ease: "linear" }}
          />
        </svg>
        <AnimatePresence mode="popLayout" initial={false}>
          <motion.span
            key={shown}
            className="font-mono text-[34px] leading-none font-bold tabular-nums"
            initial={ticking ? { scale: 1.45, opacity: 0 } : { opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            exit={{ opacity: 0, scale: 0.8 }}
            transition={{ duration: 0.22, ease: ease.outQuart }}
          >
            {shown}
          </motion.span>
        </AnimatePresence>
      </span>
      <span className="grid gap-1 text-[15px] leading-snug text-ink-2">
        {points > 1 ? (
          <span className="font-semibold text-ink">Name all {points}.</span>
        ) : null}
        Answer out loud or in your head.
      </span>
    </div>
  );
}

// ---- the voice --------------------------------------------------------------
const BAR_HEIGHTS = [
  [0.35, 1, 0.55, 0.85, 0.35],
  [0.6, 0.4, 1, 0.5, 0.6],
  [0.45, 0.9, 0.4, 1, 0.45],
  [0.7, 0.5, 0.8, 0.35, 0.7],
];

/** Four bars that move while the voice reads; still when it is quiet. */
export function VoiceMeter({ label }: { label: string }) {
  const playing = useVoicePlaying();
  return (
    <p className="m-0 flex items-center gap-3 text-[15px] text-ink-2">
      <span className="flex h-5 items-center gap-[3px]" aria-hidden="true">
        {BAR_HEIGHTS.map((heights, i) => (
          <motion.span
            key={i}
            className="h-full w-[3px] origin-center rounded-full bg-rush"
            animate={playing ? { scaleY: heights } : { scaleY: 0.3 }}
            transition={
              playing
                ? {
                    duration: 0.9,
                    repeat: Infinity,
                    ease: "easeInOut",
                    delay: i * 0.08,
                  }
                : { duration: 0.2 }
            }
          />
        ))}
      </span>
      {label}
    </p>
  );
}

// ---- the answer -------------------------------------------------------------
export function AnswerPoints({
  question,
  shown,
  onShowAll,
}: {
  question: DrillQuestion;
  shown: number;
  onShowAll: () => void;
}) {
  const playing = useVoicePlaying();
  const total = question.answers.length;
  const waiting = shown < total;
  // A new point below the fold of a small phone is brought into view.
  const latest = React.useRef<HTMLLIElement>(null);
  React.useEffect(() => {
    if (shown > 1)
      latest.current?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, [shown]);
  return (
    <div className="grid gap-2">
      <ul
        className="m-0 grid list-none gap-2 p-0"
        aria-label="The answer"
        aria-live="polite"
      >
        {question.answers.map((point, i) => {
          const visible = i < shown;
          const reading = playing && i === shown - 1 && total > 1;
          return (
            <li
              key={point}
              ref={i === shown - 1 ? latest : undefined}
              className="relative scroll-mb-4"
            >
              {visible ? (
                <motion.div
                  className={cn(
                    "flex items-start gap-3 rounded-2xl border px-4 py-3 text-[17px] leading-snug font-semibold text-ink transition-colors duration-500",
                    reading
                      ? "border-success bg-success-soft"
                      : "border-success-line bg-state-done-soft",
                  )}
                  initial={{ opacity: 0, y: 10, scale: 0.98 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  transition={{ duration: 0.3, ease: ease.outQuart }}
                >
                  <motion.span
                    className="mt-0.5 grid size-5 shrink-0 place-items-center rounded-full bg-state-done text-state-done-foreground"
                    initial={{ scale: 0 }}
                    animate={{ scale: 1 }}
                    transition={{
                      type: "spring",
                      stiffness: 520,
                      damping: 18,
                      delay: 0.08,
                    }}
                  >
                    <Icon icon={CheckIcon} size={12} />
                  </motion.span>
                  {point}
                </motion.div>
              ) : (
                // A slot for a point still to come: the same height as one
                // line, so the buttons below never move.
                <button
                  type="button"
                  onClick={onShowAll}
                  aria-label="Show every point now"
                  className="flex w-full items-center gap-3 rounded-2xl border border-dashed border-line px-4 py-3 text-left text-[17px] leading-snug text-transparent select-none"
                >
                  <span className="size-5 shrink-0 rounded-full border border-dashed border-line" />
                  <span className="h-[1lh] flex-1 rounded-md bg-paper-2" />
                </button>
              )}
            </li>
          );
        })}
      </ul>
      <AnimatePresence initial={false} mode="wait">
        {waiting ? (
          <motion.button
            key="all"
            type="button"
            onClick={onShowAll}
            className="justify-self-start text-[12.5px] font-semibold text-ink-3 underline underline-offset-4"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
          >
            Show all {total} now
          </motion.button>
        ) : (
          <motion.p
            key="source"
            className="m-0 text-[12.5px] text-ink-3"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.3 }}
          >
            Source: {question.source}
          </motion.p>
        )}
      </AnimatePresence>
    </div>
  );
}

// ---- after a grade ----------------------------------------------------------
/** Streaks that earn a word of their own. */
const STREAK_CALLS = new Set([3, 5, 10, 15, 20]);

/**
 * The mark after each grade, over the card just graded: a green tick (and
 * the streak at 3, 5, 10...), or "Back in 3" for a miss. It shows for the
 * graded beat only (`grade` is null otherwise) and is gone before the next
 * question comes in, never over it (owner, 2026-12-13).
 */
export function GradeFlash({
  grade,
  streak,
}: {
  grade: { result: "knew" | "missed"; n: number } | null;
  streak: number;
}) {
  const live = grade;
  const knew = live?.result === "knew";
  const called = knew && STREAK_CALLS.has(streak);

  return (
    <div
      className="pointer-events-none absolute inset-0 z-20 grid place-items-center"
      aria-hidden="true"
    >
      <AnimatePresence>
        {live ? (
          <motion.div
            key={live.n}
            className="grid justify-items-center gap-2"
            initial={{ opacity: 0, scale: 0.6 }}
            animate={
              knew
                ? { opacity: 1, scale: [0.6, 1.12, 1] }
                : { opacity: 1, scale: 1, x: [0, -10, 9, -6, 4, 0] }
            }
            exit={{ opacity: 0, scale: 0.9, transition: { duration: 0.2 } }}
            transition={{ duration: 0.42, ease: ease.outQuart }}
          >
            <span
              className={cn(
                "grid size-20 place-items-center rounded-full shadow-lg",
                knew
                  ? "bg-success text-success-foreground"
                  : "text-rush-foreground bg-rush",
              )}
            >
              <Icon icon={knew ? CheckIcon : RefreshIcon} size={36} />
            </span>
            <span className="rounded-full bg-ink px-3 py-1 text-[14px] font-bold text-paper">
              {called ? (
                <span className="inline-flex items-center gap-1.5">
                  <Icon icon={FlameIcon} size={14} />
                  {streak} in a row
                </span>
              ) : knew ? (
                "Knew it"
              ) : (
                "Back in 3 questions"
              )}
            </span>
          </motion.div>
        ) : null}
      </AnimatePresence>
    </div>
  );
}

/** The run's streak beside the tally, from 3 in a row. */
export function StreakChip({ streak }: { streak: number }) {
  return (
    <AnimatePresence initial={false}>
      {streak >= 3 ? (
        <motion.span
          key="streak"
          className="inline-flex items-center gap-1 rounded-full bg-rush-soft px-2 py-0.5 font-mono text-[12px] font-bold text-rush tabular-nums"
          initial={{ opacity: 0, scale: 0.6 }}
          animate={{ opacity: 1, scale: 1 }}
          exit={{ opacity: 0, scale: 0.6 }}
          aria-label={`${streak} in a row`}
        >
          <Icon icon={FlameIcon} size={12} />
          <motion.span
            key={streak}
            initial={{ y: -6, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
          >
            {streak}
          </motion.span>
        </motion.span>
      ) : null}
    </AnimatePresence>
  );
}

// ---- the result -------------------------------------------------------------
/** A number that counts up from nought once. */
export function CountUp({ to, ms = 700 }: { to: number; ms?: number }) {
  const [n, setN] = React.useState(0);
  React.useEffect(() => {
    if (
      to === 0 ||
      window.matchMedia("(prefers-reduced-motion: reduce)").matches
    ) {
      setN(to);
      return;
    }
    const start = performance.now();
    let frame = 0;
    const step = (now: number) => {
      const t = Math.min(1, (now - start) / ms);
      setN(Math.round(to * (1 - (1 - t) ** 3)));
      if (t < 1) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [to, ms]);
  return <>{n}</>;
}

/** One dot a question of the run: green known first time, red missed. */
export function RunDots({
  ids,
  missed,
}: {
  ids: readonly string[];
  missed: readonly string[];
}) {
  return (
    <div
      className="flex flex-wrap justify-center gap-1.5"
      role="img"
      aria-label={`${ids.length - missed.length} known first time, ${missed.length} missed`}
    >
      {ids.map((id, i) => (
        <motion.span
          key={id}
          className={cn(
            "size-3 rounded-full",
            missed.includes(id) ? "bg-rush" : "bg-success",
          )}
          initial={{ scale: 0 }}
          animate={{ scale: 1 }}
          transition={{
            type: "spring",
            stiffness: 600,
            damping: 20,
            delay: 0.25 + i * 0.05,
          }}
        />
      ))}
    </div>
  );
}
