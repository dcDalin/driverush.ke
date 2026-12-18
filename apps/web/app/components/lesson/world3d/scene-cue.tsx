/**
 * "Your turn": what a scene shows while it waits for the learner, so a
 * still picture never reads as a stuck one. A pill over the scene says
 * what to do and points where to do it (the answers or the button below),
 * and the scene's frame glows amber. It appears only once the scene is
 * shown and stays until the learner acts.
 *
 * A block says it is waiting by passing `cue` to its stage, or, for a
 * question under a scene (`SceneChoice`), through `SceneAskContext`, so
 * every scene question gets it without its block saying so.
 */
import "./scene-cue.css";

import { cn } from "@workspace/ui/lib/utils";
import * as React from "react";

export type SceneAsk = {
  /** What to do, in a few words ("What happens next? Pick below"). */
  text: string;
  /** Where to do it: the answers or button under the scene, or here. */
  point?: "down" | "none";
  /** Where to look before it plays ("Watch the matatu at the stage"). */
  watch?: string;
};

/** Set by a question under a scene while it waits for an answer. */
export const SceneAskContext = React.createContext<SceneAsk | null>(null);

export function SceneCue({ ask }: { ask: SceneAsk }) {
  return (
    <div
      className="scene-cue pointer-events-none absolute inset-x-0 bottom-3 flex flex-col items-center gap-1.5 px-3"
      role="status"
      aria-live="polite"
    >
      {ask.watch ? (
        <span className="max-w-full rounded-full bg-ink/85 px-3 py-1 text-center text-[12px] font-medium text-paper shadow-md sm:text-[13px]">
          {ask.watch}
        </span>
      ) : null}
      <span
        className={cn(
          "flex items-center gap-2 rounded-full bg-amber px-3.5 py-1.5 text-[13px] font-semibold text-amber-foreground shadow-md sm:text-sm",
        )}
      >
        <span
          className="scene-cue-dot size-2 rounded-full bg-current"
          aria-hidden
        />
        <span>
          <span className="sr-only">Your turn: </span>
          {ask.text}
        </span>
        {ask.point === "down" ? (
          <svg
            className="scene-cue-arrow size-3.5"
            viewBox="0 0 16 16"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.4"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden
          >
            <path d="M8 2.5v10M3.5 8.5 8 13l4.5-4.5" />
          </svg>
        ) : null}
      </span>
    </div>
  );
}
