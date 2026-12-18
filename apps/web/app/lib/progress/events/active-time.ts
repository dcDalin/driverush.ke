/**
 * Time actually practised (owner, 2026-11-30: schools see time spent), from
 * the gaps between a learner's taps and keys: each gap counts up to a cap
 * (60 s; 3 minutes on a level that is watched), so a phone left open on the
 * table counts nothing. No timers run: it adds up on each tap, and the total
 * goes out as one `practice_time` event when the screen is hidden or left
 * (the server keeps at most 30 minutes an event, 8 hours a day).
 */
import * as React from "react";

import { emitEvent } from "./emit";

export type Surface = "board" | "pelican" | "signs3d" | "theory" | "drill";

/** One event at most this long; the rest goes in the next. */
const EVENT_MAX_S = 1800;

export class ActiveTime {
  private last: number | null = null;
  private ms = 0;

  constructor(private readonly capMs = 60_000) {}

  /** A tap or key: the time since the last one counts, up to the cap. */
  touch(now: number) {
    if (this.last !== null && now > this.last)
      this.ms += Math.min(now - this.last, this.capMs);
    this.last = now;
  }

  /** The whole seconds so far, taken (the count starts again). */
  take(): number {
    const seconds = Math.floor(this.ms / 1000);
    this.ms -= seconds * 1000;
    this.last = null;
    return seconds;
  }
}

/** Sends what was counted as `practice_time` events (30 minutes each at most). */
export function sendPracticeTime(surface: Surface, seconds: number) {
  for (let left = seconds; left >= 1; left -= EVENT_MAX_S) {
    emitEvent("practice_time", {
      payload: { surface, seconds: Math.min(EVENT_MAX_S, Math.floor(left)) },
    });
  }
}

/** Counts this screen's practice while it is mounted (and `enabled`). */
export function useActiveTime(
  surface: Surface,
  { capMs = 60_000, enabled = true } = {},
) {
  React.useEffect(() => {
    if (!enabled) return;
    const counter = new ActiveTime(capMs);
    const touch = () => counter.touch(Date.now());
    const flush = () => sendPracticeTime(surface, counter.take());
    const onVisibility = () => {
      if (document.visibilityState === "hidden") flush();
      else touch();
    };
    touch();
    window.addEventListener("pointerdown", touch, { passive: true });
    window.addEventListener("keydown", touch);
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("pagehide", flush);
    return () => {
      window.removeEventListener("pointerdown", touch);
      window.removeEventListener("keydown", touch);
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("pagehide", flush);
      flush();
    };
  }, [surface, capMs, enabled]);
}
