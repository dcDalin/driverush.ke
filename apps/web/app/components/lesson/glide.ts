/**
 * Gliding the lesson page to what matters now: a new block (the authoring
 * preview), a verdict landing below the screen, and what a step has just
 * revealed (`useRevealRef`: the next card, the step just placed, the
 * "why" under an answer), kept between the header and the bar at the foot.
 */
import * as React from "react";

/** The bar at the foot's height (`--step-bar-h`, set by `StepBar`), 0 without one. */
function barHeight(): number {
  const v = getComputedStyle(document.documentElement).getPropertyValue(
    "--step-bar-h",
  );
  return parseFloat(v) || 0;
}

/** The lesson's header (sticky at the top). */
function headerHeight(): number {
  return document.querySelector("header")?.getBoundingClientRect().height ?? 0;
}

/** When the step on screen last changed: what arrives with it is not "revealed". */
let shownAt = 0;
export function markStepShown() {
  shownAt = performance.now();
}

/**
 * Brings what was just revealed into view, gliding (or jumping, for less
 * motion), unless it arrived with the step itself.
 */
export function revealInView(el: Element | null) {
  if (!el || performance.now() - shownAt < 450) return;
  // After the browser has laid it out (and its rise animation has begun).
  requestAnimationFrame(() => glideTo(el, "reveal"));
}

/**
 * A ref for something a block reveals (a card turned, a step placed, a
 * verdict's "why"): when it appears, the page brings it into view. `key`
 * reveals again when it changes on the same element.
 */
export function useRevealRef<T extends Element>(
  key?: unknown,
): React.RefCallback<T> {
  return React.useCallback(
    (el: T | null) => {
      if (el) revealInView(el);
    },
    // A new key is a new reveal: a new callback, so React calls it again.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [key],
  );
}

/**
 * Scrolls the page to an element and holds taps on the blocks back while it
 * glides, and for a moment after it stops (`[data-gliding]` in
 * `lesson-play.css`): a thumb on its way down never lands on whatever slid
 * under it.
 *
 * The glide is driven here, a frame at a time, towards where the element
 * is in that frame: a picture above it that changes size on the way (a 3D
 * scene settling) moves the target, and the glide follows it. After it
 * lands, the element is held in place a little longer, until the learner
 * touches or scrolls the page.
 */
let glideTimer = 0;
let glideRun = 0;
const GLIDE_MS = 420;
const HOLD_MS = 1200;
export function glideTo(
  el: Element | null | undefined,
  block: "start" | "end" | "reveal",
  smooth = true,
) {
  if (!el) return;
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const root = document.documentElement;
  // Where the page should end up, worked out each time: the block's top
  // just under the lesson's header (its own scroll margin), or its foot at
  // the bottom of the screen.
  const target = () => {
    const box = el.getBoundingClientRect();
    // The room the page shows: under the header, over the bar at the foot.
    const bottom = window.innerHeight - barHeight() - 12;
    const top = headerHeight() + 8;
    if (block === "end") {
      const over = box.bottom - bottom;
      return over > 0 ? window.scrollY + over : window.scrollY;
    }
    if (block === "reveal") {
      // Just revealed: its foot over the bar, or its top under the header
      // when it is taller than the room; never further than it needs.
      if (box.bottom - box.top > bottom - top) {
        return Math.max(0, window.scrollY + box.top - top);
      }
      if (box.bottom > bottom) return window.scrollY + box.bottom - bottom;
      if (box.top < top) return Math.max(0, window.scrollY + box.top - top);
      return window.scrollY;
    }
    const margin = parseFloat(getComputedStyle(el).scrollMarginTop) || 0;
    return Math.max(0, window.scrollY + box.top - margin);
  };
  // Already there: nothing moves, so nothing waits (no tap is held back).
  if (Math.abs(target() - window.scrollY) < 2) return;
  const run = ++glideRun;
  const jump = (top: number) =>
    window.scrollTo({ top, behavior: "instant" as ScrollBehavior });

  // Only a glide to a new block holds taps: it slides answers under a
  // thumb. One that brings a verdict up from below moves the very button
  // the learner is reaching for, and holding it made their first tap on
  // Continue or Try again do nothing.
  const holds = block === "start";
  if (holds) root.setAttribute("data-gliding", "");
  window.clearTimeout(glideTimer);
  const release = () => {
    if (!holds) return;
    window.clearTimeout(glideTimer);
    glideTimer = window.setTimeout(
      () => root.removeAttribute("data-gliding"),
      150,
    );
  };

  // The learner takes the page: stop steering it.
  let taken = false;
  const take = () => {
    taken = true;
  };
  const events = ["wheel", "touchstart", "pointerdown", "keydown"] as const;
  for (const e of events) {
    window.addEventListener(e, take, { passive: true, once: true });
  }
  const done = () => {
    for (const e of events) window.removeEventListener(e, take);
  };

  // A page in the background draws no frames, and motion can be turned
  // off: jump, then hold.
  const glide = smooth && !reduce && document.visibilityState === "visible";
  const from = window.scrollY;
  const started = performance.now();
  let landed = glide ? 0 : started;
  if (!glide) {
    jump(target());
    release();
  }
  const step = (now: number) => {
    if (run !== glideRun || taken) {
      release();
      done();
      return;
    }
    const goal = target();
    if (!landed) {
      const k = Math.min(1, (now - started) / GLIDE_MS);
      const eased = 1 - (1 - k) ** 3;
      jump(from + (goal - from) * eased);
      if (k >= 1) {
        landed = now;
        release();
      }
    } else if (Math.abs(goal - window.scrollY) > 1) {
      jump(goal);
    }
    if (landed && now - landed > HOLD_MS) {
      done();
      return;
    }
    requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
  // No frames at all (a page in the background): land and let go.
  window.setTimeout(() => {
    if (run !== glideRun || taken || landed) return;
    jump(target());
    release();
    done();
  }, GLIDE_MS + 600);
}
