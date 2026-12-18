/**
 * Watch first, then answer. A scene that must be watched before its
 * question is answered says so (`useWatchGate`); the answers under it stay
 * blurred and out of reach (`GatedAnswers`) until it has been, with a
 * plain word on why. The moment they open they rise into view, above the
 * bar, and the first one nudges: the learner sees where to go next.
 */
import { Icon } from "@workspace/ui/components/icons/icon";
import { PlayIcon } from "@workspace/ui/components/icons/icons";
import { cn } from "@workspace/ui/lib/utils";
import * as React from "react";

import { useRevealRef } from "../glide";

/**
 * Set by a question with a scene over it: the scene reports whether it has
 * been watched (`null` until a scene says it gates its answers).
 */
export const WatchGateContext = React.createContext<
  ((watched: boolean) => void) | null
>(null);

/** A scene says whether it has been watched yet (its answers wait for it). */
export function useWatchGate(watched: boolean) {
  const report = React.use(WatchGateContext);
  React.useLayoutEffect(() => {
    report?.(watched);
  }, [report, watched]);
}

/**
 * Set by a question with a scene over it: the scene's stage says when it is
 * on screen (loaded, or given up for its still). Until then the answers
 * wait: a question is never answered about a picture not yet seen.
 */
export const SceneShownContext = React.createContext<
  ((shown: boolean) => void) | null
>(null);

/** The gate's state, for the question that holds it. */
export function useGateState() {
  const [watched, setWatched] = React.useState<boolean | null>(null);
  const [shown, setShown] = React.useState<boolean | null>(null);
  const report = React.useCallback((w: boolean) => setWatched(w), []);
  const reportShown = React.useCallback((s: boolean) => setShown(s), []);
  /** Why the answers wait, or null when they do not. */
  const reason =
    shown === false
      ? "Setting up the scene"
      : watched === false
        ? "Watch the scene first"
        : null;
  return { report, reportShown, reason };
}

export function GatedAnswers({
  open,
  reason = "Watch the scene first",
  className,
  children,
}: {
  /** The answers can be given now. */
  open: boolean;
  reason?: string;
  className?: string;
  children?: React.ReactNode;
}) {
  // Opened while on screen (not open from the start): rise, come into
  // view, nudge the first answer.
  const [wasClosed, setWasClosed] = React.useState(!open);
  React.useEffect(() => {
    if (!open) setWasClosed(true);
  }, [open]);
  const opened = open && wasClosed;
  const reveal = useRevealRef<HTMLDivElement>(opened);
  return (
    <div className="relative">
      <div
        ref={opened ? reveal : undefined}
        inert={!open}
        aria-hidden={!open}
        className={cn(
          "transition-[filter,opacity] duration-300",
          !open && "pointer-events-none opacity-45 blur-[3px] select-none",
          opened && "gate-opened",
          className,
        )}
      >
        {children}
      </div>
      {open ? null : (
        <p
          role="status"
          className="absolute inset-0 m-0 grid place-items-center"
        >
          <span className="flex items-center gap-2 rounded-full bg-ink px-3.5 py-1.5 text-[13px] font-semibold text-paper shadow-md">
            <Icon icon={PlayIcon} size={14} />
            {reason}
          </span>
        </p>
      )}
    </div>
  );
}
