/**
 * The launch offer's live countdown (owner, 2026-12-08): what is left of an
 * offer as days, hours, minutes and seconds, and a clock that ticks once a
 * second only while something shows it.
 */
import * as React from "react";

export type CountdownParts = {
  days: number;
  hours: number;
  minutes: number;
  seconds: number;
  /** Under a day left: the countdown says it louder. */
  lastDay: boolean;
  /** Nothing left. */
  over: boolean;
};

/** What is left from `now` to `endsAt`, never below zero. */
export function countdownParts(endsAt: string, now: number): CountdownParts {
  const left = Math.max(0, Date.parse(endsAt) - now);
  const total = Math.floor(left / 1000);
  return {
    days: Math.floor(total / 86_400),
    hours: Math.floor((total % 86_400) / 3600),
    minutes: Math.floor((total % 3600) / 60),
    seconds: total % 60,
    lastDay: left < 86_400_000,
    over: left === 0,
  };
}

/** "23 days, 4 hours and 12 minutes": the countdown for a screen reader. */
export function countdownSpoken(parts: CountdownParts): string {
  const said = [
    [parts.days, "day"],
    [parts.hours, "hour"],
    [parts.minutes, "minute"],
  ]
    .filter(([n]) => (n as number) > 0)
    .map(([n, word]) => `${n} ${word}${n === 1 ? "" : "s"}`);
  if (said.length === 0) return "less than a minute";
  return said.length === 1
    ? (said[0] as string)
    : `${said.slice(0, -1).join(", ")} and ${said.at(-1)}`;
}

/**
 * The time now, ticking every `everyMs` (a second by default). Null on the
 * server and the first paint, so a server-drawn page never hydrates with
 * another second than the phone's.
 */
export function useNow(everyMs = 1000): number | null {
  const [now, setNow] = React.useState<number | null>(null);
  React.useEffect(() => {
    setNow(Date.now());
    const id = window.setInterval(() => setNow(Date.now()), everyMs);
    return () => window.clearInterval(id);
  }, [everyMs]);
  return now;
}
