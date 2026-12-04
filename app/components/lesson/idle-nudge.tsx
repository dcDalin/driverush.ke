/**
 * A quiet nudge while a lesson waits on the learner (owner, 2026-12-04:
 * "continuous subtle nudge when user action is required and where it is
 * required"). After five seconds with no tap, key or scroll, the one thing
 * to act on now gives a small pulse, and again every five seconds until
 * they act:
 *
 *  1. a scene waiting for them (its "your turn" pill);
 *  2. the button that moves things on, once it can be pressed (Check,
 *     Lock it in, Go, Continue);
 *  3. otherwise the answers, before one is picked (the first of them);
 *  4. otherwise what a block marks as its own (`data-nudge-target`).
 *
 * Only the active block is asked, only what is on screen pulses, and a
 * hidden tab never does. One pulse is a lift and a soft ring
 * (`lesson-type.css`, `.lt-idle`); for anyone who asks for less motion,
 * the ring alone.
 */
import * as React from "react";

/** Seconds of quiet before a nudge, and between nudges. */
export const IDLE_SECONDS = 5;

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
  const own = block.querySelector("[data-nudge-target]");
  if (usable(own)) return [own];
  const answer = [...block.querySelectorAll("[data-answer]")].find(usable);
  return answer ? [answer] : [];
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
      for (const el of targets) pulse(el);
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
