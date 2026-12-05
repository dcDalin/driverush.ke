/**
 * A quiet nudge while a lesson waits on the learner (owner, 2026-12-04:
 * "continuous subtle nudge when user action is required and where it is
 * required"; ten seconds, every choice, owner the same day). After ten
 * seconds with no tap, key or scroll, what to act on now gives a small
 * pulse, and again every ten seconds until they act:
 *
 *  1. a scene waiting for them (its "your turn" pill);
 *  2. the button that moves things on, once it can be pressed (Check,
 *     Lock it in, Go, Try again, Continue): a choice is made, so the
 *     button is the next thing, and the choices rest;
 *  3. otherwise every choice still open, together, in a quick wave: never
 *     one of them, which would read as a hint (answers not picked yet,
 *     and what a block marks with `data-nudge-target`: bins, swipe sides,
 *     steps to place, spots, pairs, words).
 *
 * Only the active block is asked, only what is on screen pulses, and a
 * hidden tab never does. One pulse is a lift and a soft ring
 * (`idle-nudge.css`, `.lt-idle`); for anyone who asks for less motion,
 * the ring alone.
 *
 * The board game asks the same way (`boardNudgeTargets`): its cards and
 * sheets mark the button that moves on (`data-primary data-nudge`) and the
 * choices still open (`data-nudge-target`).
 */
import "./idle-nudge.css";

import * as React from "react";

import { nudgeTargets } from "./nudge-targets";

/** Seconds of quiet before a nudge, and between nudges. */
export const IDLE_SECONDS = 10;

/** Between one choice's pulse and the next's (ms). */
const WAVE_MS = 90;

const ACTIVITY = ["pointerdown", "keydown", "wheel", "touchstart"] as const;

function pulse(el: HTMLElement) {
  el.classList.remove("lt-idle");
  // Read layout so the same class starts its animation again.
  void el.offsetWidth;
  el.classList.add("lt-idle");
  el.addEventListener(
    "animationend",
    () => {
      el.classList.remove("lt-idle");
    },
    { once: true },
  );
}

/**
 * Mounted once by a lesson's player (or the board game, with its own
 * `targets`): nudges while the learner is idle.
 */
export function IdleNudge({
  off = false,
  targets = nudgeTargets,
}: {
  off?: boolean;
  /** What to nudge now; a lesson's active block by default. */
  targets?: () => HTMLElement[];
}) {
  React.useEffect(() => {
    if (off) return;
    let quietSince = performance.now();
    let nudgedAt = 0;
    const woke = () => {
      quietSince = performance.now();
    };
    for (const type of ACTIVITY) {
      window.addEventListener(type, woke, { passive: true, capture: true });
    }
    const id = window.setInterval(() => {
      if (document.visibilityState === "hidden") return;
      const now = performance.now();
      const wait = IDLE_SECONDS * 1000;
      if (now - quietSince < wait || now - nudgedAt < wait) return;
      const found = targets();
      if (!found.length) return;
      nudgedAt = now;
      // A quick wave across them, top to bottom.
      found.forEach((el, i) => {
        window.setTimeout(() => pulse(el), i * WAVE_MS);
      });
    }, 500);
    return () => {
      window.clearInterval(id);
      for (const type of ACTIVITY) {
        window.removeEventListener(type, woke, { capture: true });
      }
    };
  }, [off, targets]);
  return null;
}
