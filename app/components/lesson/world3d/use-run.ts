/**
 * A block's live run (`LiveRun`) in React: made once per plan, and heard
 * when something happens in it (a flag, a note, the end), never every step.
 */
import * as React from "react";

import { LiveRun, type RunPlan } from "~/lib/lesson/sim/live-run";

const never = () => () => {};
const zero = () => 0;

/** Re-renders when the run says something new; returns its version. */
export function useRunVersion(run: LiveRun | null | undefined): number {
  return React.useSyncExternalStore(
    run?.subscribe ?? never,
    run?.getVersion ?? zero,
    zero,
  );
}

/**
 * A live run for `plan`, made afresh only when `key` changes (a different
 * answer, a different road): Watch again and loops play the same run again.
 */
export function useLiveRun(
  key: string,
  plan: () => RunPlan | null,
): LiveRun | null {
  const make = React.useRef(plan);
  make.current = plan;
  const run = React.useMemo(
    () => {
      const p = make.current();
      return p ? new LiveRun(p) : null;
    },
    // The plan is made afresh each render; the run only when its key says.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [key],
  );
  useRunVersion(run);
  return run;
}
