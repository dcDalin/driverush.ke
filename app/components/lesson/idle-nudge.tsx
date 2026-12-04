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
 * (`lesson-type.css`, `.lt-idle`); for anyone who asks for less motion,
 * the ring alone.
 */
import * as React from "react";

/** Seconds of quiet before a nudge, and between nudges. */
export const IDLE_SECONDS = 10;

/** Between one choice's pulse and the next's (ms). */
const WAVE_MS = 90;

const ACTIVITY = ["pointerdown", "keydown", "wheel", "touchstart"] as const;

function onScreen(el: Element): boolean {
  const r = el.getBoundingClientRect();
  return (
    r.width > 0 &&
    r.height > 0 &&
    r.bottom > 0 &&
    r.top < window.innerHeight &&
    r.right > 0 &&
    r.left < window.innerWidth
  );
}

const usable = (el: Element | null | undefined): el is HTMLElement =>
  !!el &&
  el instanceof HTMLElement &&
  !el.closest("[inert]") &&
  !(el as HTMLButtonElement).disabled &&
  onScreen(el);

/** What to nudge now (see the list above), or nothing. */
export function nudgeTargets(root: ParentNode = document): HTMLElement[] {
  const block = root.querySelector('[data-block][data-status="active"]');
  if (!block) return [];
  const out: HTMLElement[] = [];
  const cue = block.querySelector(".scene-frame[data-waiting] .scene-cue");
  if (usable(cue)) out.push(cue);
  // The button to press: in the block's own strip, or the step bar's.
  const primary = [
    ...block.querySelectorAll("[data-primary][data-nudge]"),
    ...root.querySelectorAll(".step-bar [data-primary][data-nudge]"),
  ].find(usable);
  if (primary) out.push(primary);
  if (out.length) return out;
  // Every choice still open, never just one: a single one would read as
  // the answer.
  return [
    ...block.querySelectorAll('[data-answer="idle"], [data-nudge-target]'),
  ].filter(usable);
}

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

/** Mounted once by a lesson's player: nudges while the learner is idle. */
export function IdleNudge({ off = false }: { off?: boolean }) {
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
      const targets = nudgeTargets();
      if (!targets.length) return;
      nudgedAt = now;
      // A quick wave across them, top to bottom.
      targets.forEach((el, i) => {
        window.setTimeout(() => pulse(el), i * WAVE_MS);
      });
    }, 500);
    return () => {
      window.clearInterval(id);
      for (const type of ACTIVITY) {
        window.removeEventListener(type, woke, { capture: true });
      }
    };
  }, [off]);
  return null;
}
