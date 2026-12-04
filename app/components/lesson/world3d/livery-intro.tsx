/**
 * A scene's opening (owner, 2026-12-04: "just like we do in the model town
 * board … camera movement showing the driving school livery"; later the
 * same day: "once the scene loads … locking into the car before showing it
 * all … it is paramount that we sell the driving schools … redo all the
 * scenes"). Every scene, once, as it first comes into view: one with your
 * car locks onto it in the school's paint, drifts round it and pulls out
 * to the whole scene (about four seconds), with a small pill naming the
 * school; one with no car of yours cranes down into its shot. The scene's
 * clock waits for it, so nothing is missed. The camera's path is the
 * director's (`director.tsx`, `openingShot`); this says when.
 *
 * Never when the learner asks for less motion, nor for the stills'
 * photographers. A tap anywhere skips it: a learner who wants to act is
 * never held.
 */
import * as React from "react";

import type { Sponsor } from "~/lib/board/school-catalog";
import { sponsorShown } from "~/lib/board/sponsor-visit";

import { CRANE_SECONDS, OPENING_SECONDS } from "./director-shots";

/** Lessons whose school has been counted as seen this visit (once each). */
const counted = new Set<string>();

/**
 * Whether this scene's opening plays now. `ready`: the scene is up and on
 * screen; `car`: your car is in it; `sponsor`: whose paint it wears.
 */
export function useLiveryIntro({
  enabled,
  ready,
  car,
  sponsor,
}: {
  enabled: boolean;
  ready: boolean;
  car: boolean;
  sponsor: Sponsor | null;
}): {
  playing: boolean;
  skip: () => void;
  /** The school to name over it (a car in its paint), or null. */
  sponsor: Sponsor | null;
} {
  const [state, setState] = React.useState<"idle" | "playing" | "done">("idle");
  React.useEffect(() => {
    if (state !== "idle" || !ready || !enabled) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setState("done");
      return;
    }
    setState("playing");
  }, [state, ready, enabled]);
  // Seen: counted once a lesson, when a car in its paint opens a scene.
  const shown = state === "playing" && car && sponsor?.livery ? sponsor : null;
  React.useEffect(() => {
    if (!shown) return;
    const lesson = window.location.pathname;
    if (counted.has(lesson)) return;
    counted.add(lesson);
    sponsorShown(shown, "car");
  }, [shown]);
  // Its end, on a timer of its own (a timer kept with the start above
  // would be cleared the moment it began).
  React.useEffect(() => {
    if (state !== "playing") return;
    const id = window.setTimeout(
      () => setState("done"),
      (car ? OPENING_SECONDS : CRANE_SECONDS) * 1000 + 50,
    );
    // A tap or a key anywhere: the learner wants to act, so on with it.
    const skip = () => setState("done");
    window.addEventListener("pointerdown", skip, { capture: true });
    window.addEventListener("keydown", skip, { capture: true });
    return () => {
      window.clearTimeout(id);
      window.removeEventListener("pointerdown", skip, { capture: true });
      window.removeEventListener("keydown", skip, { capture: true });
    };
  }, [state, car]);
  const skip = React.useCallback(() => setState("done"), []);
  return { playing: state === "playing", skip, sponsor: shown };
}

/** The pill over the opening: whose colours the car is in. */
export function IntroCredit({
  sponsor,
  onSkip,
}: {
  sponsor: Sponsor;
  onSkip: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onSkip}
      aria-label={`Your car today: ${sponsor.school}. Skip to the scene`}
      className="livery-credit absolute top-3 left-3 flex max-w-[80%] items-center gap-2 rounded-full bg-ink/75 py-1.5 pr-3.5 pl-1.5 text-left text-[13px] leading-tight font-semibold text-paper shadow-md backdrop-blur-sm"
    >
      <span
        className="grid size-7 shrink-0 place-items-center rounded-full"
        style={{ background: sponsor.colors.paint }}
      >
        <img src={sponsor.logo.mono} alt="" className="size-5 object-contain" />
      </span>
      <span className="min-w-0">
        <span className="block text-[11px] font-medium text-paper/75">
          Your car today
        </span>
        <span className="block truncate">{sponsor.school}</span>
      </span>
    </button>
  );
}
