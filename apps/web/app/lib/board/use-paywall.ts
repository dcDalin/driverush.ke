/**
 * The paywall in the browser: `levelPaywalled` (what is locked) asked with
 * the learner's entitlement, once it is known.
 *
 * Always on (owner, 2026-12-03: a launch switch "introduces a point of
 * failure"; there is none).
 *
 * While a signed-in learner's entitlement loads, `ready` is false and the
 * game waits before starting a level that might be locked. If it never
 * comes (offline, a hiccup), the gate opens after a few seconds rather than
 * keep a paying learner out: the board is client-side anyway.
 */
import * as React from "react";

import { useEntitlement } from "~/lib/auth/entitlement";
import { useSession } from "~/lib/auth/session";

import type { Level } from "./curriculum";
import { levelFree, levelPaywalled } from "./paywall";

const MOCK_TRIES_KEY = "driverush:mock-tries";
/** The board store's saved key (read only: the store is the game's). */
const BOARD_KEY = "driverush:board";
const WAIT_MS = 4000;

/** Where a locked level sends the learner: the pass page, coming back here. */
export function passHref(level?: Pick<Level, "id" | "kind">) {
  return level && level.kind !== "mock" ? `/pass?level=${level.id}` : "/pass";
}

/**
 * Free mock tries used: started on this phone (`driverush:mock-tries`), or
 * one finished anywhere (the board store's `mockBest`, synced with the
 * account), whichever is more.
 */
export function mockTriesUsed(): number {
  try {
    const here = Number(window.localStorage.getItem(MOCK_TRIES_KEY)) || 0;
    const board = JSON.parse(
      window.localStorage.getItem(BOARD_KEY) ?? "{}",
    ) as { state?: { mockBest?: unknown } };
    return Math.max(here, board.state?.mockBest ? 1 : 0);
  } catch {
    return 0;
  }
}

/** One more mock test started without a pass. */
export function countMockTry() {
  try {
    const here = Number(window.localStorage.getItem(MOCK_TRIES_KEY)) || 0;
    window.localStorage.setItem(MOCK_TRIES_KEY, String(here + 1));
  } catch {
    // Private mode: the free try is not counted. The board is client-side.
  }
}

/** Whether a level could be locked at all (so the game waits for the answer). */
export function mightBeLocked(level: Pick<Level, "id" | "unit" | "kind">) {
  return level.kind === "mock" || !levelFree(level);
}

export type Paywall = {
  /** The answer is known (or waited out). */
  ready: boolean;
  /** The learner has a running pass on the chosen track. */
  full: boolean;
  /** `mockTries`: the free mock tries used, as counted when the page opened. */
  walled: (
    level: Pick<Level, "id" | "unit" | "kind">,
    mockTries?: number,
  ) => boolean;
};

export function usePaywall(): Paywall {
  const session = useSession();
  const entitlement = useEntitlement();
  const [waitedOut, setWaitedOut] = React.useState(false);
  // The free mock try is counted on the phone: read once the page runs, so
  // the server's page and the first render agree.
  const [mounted, setMounted] = React.useState(false);
  React.useEffect(() => setMounted(true), []);
  // On a learner page the pass comes with the page (`useEntitlement` reads
  // its snapshot), so the locks are known before the browser's session is.
  const known = session.status === "signed-out" || entitlement !== null;

  React.useEffect(() => {
    if (known) return;
    const timer = window.setTimeout(() => setWaitedOut(true), WAIT_MS);
    return () => window.clearTimeout(timer);
  }, [known]);

  const ready = known || waitedOut;
  return {
    ready,
    full: Boolean(entitlement?.full_access),
    walled: (level, mockTries = mounted ? mockTriesUsed() : 0) =>
      known && levelPaywalled(level, entitlement, { mockTriesUsed: mockTries }),
  };
}
