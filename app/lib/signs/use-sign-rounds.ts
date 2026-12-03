/**
 * A sign trainer's daily rounds, in the browser (`limits.ts` decides):
 * how many are used today, whether the learner is at the limit, and
 * `begin`, which starts a run only when there is a round left and counts
 * it. Off where accounts are off (nobody could buy a pass) and for anyone
 * with a running pass. While a signed-in learner's pass is being read the
 * trainer is open: a paying learner is never held up.
 */
import * as React from "react";

import { hasFullAccess, useEntitlement } from "~/lib/auth/entitlement";
import { useSession } from "~/lib/auth/session";
import { paywallOn } from "~/lib/board/use-paywall";
import type { RunScope } from "~/lib/trainer-rounds";

import {
  addRound,
  type DayRounds,
  DEVICE_KEY,
  FREE_SIGN_ROUNDS,
  roundsLeft,
  roundsToday,
  type SignTrainer,
} from "./limits";

function readDevice(trainer: SignTrainer): unknown {
  try {
    return JSON.parse(window.localStorage.getItem(DEVICE_KEY(trainer)) ?? "");
  } catch {
    return null;
  }
}

function writeDevice(trainer: SignTrainer, rounds: DayRounds) {
  try {
    window.localStorage.setItem(DEVICE_KEY(trainer), JSON.stringify(rounds));
  } catch {
    // Storage blocked: the store's count is the one.
  }
}

export type SignRounds = {
  /** The limit applies to this learner (no pass, accounts on, known). */
  on: boolean;
  /** Rounds started today. */
  used: number;
  /** Rounds left today (`Infinity` with a pass). */
  left: number;
  /** At the limit: the trainer shows the limit card. */
  limited: boolean;
  /**
   * Whether the learner's pass is known (or waited out): a run started from
   * a link (`?go=1`) waits for it, so the limit is not skipped on arrival.
   */
  ready: boolean;
  /** Start a run if a round is left (and count it); false if not. */
  begin: (scope?: RunScope) => boolean;
};

export function useSignRounds({
  trainer,
  rounds,
  save,
  start,
}: {
  trainer: SignTrainer;
  /** The store's saved count (`state.rounds`). */
  rounds: unknown;
  save: (rounds: DayRounds) => void;
  start: (scope?: RunScope) => void;
}): SignRounds {
  const session = useSession();
  const entitlement = useEntitlement();
  const known =
    session.status === "signed-out" ||
    (session.status === "signed-in" && entitlement !== null);
  const full = hasFullAccess(entitlement);
  const on = paywallOn() && session.status !== "off" && known && !full;
  const guest = session.status === "signed-out";
  // A pass that never comes (offline) opens the trainer after a few
  // seconds rather than keep a paying learner out, as the board does.
  const [waitedOut, setWaitedOut] = React.useState(false);
  const off = !paywallOn() || session.status === "off";
  React.useEffect(() => {
    if (off || known) return;
    const timer = window.setTimeout(() => setWaitedOut(true), 4000);
    return () => window.clearTimeout(timer);
  }, [off, known]);
  const ready = off || known || waitedOut;

  // The phone's own count, read once mounted (the server has none). Bumped
  // with every round, so the page agrees with what was just written.
  const [device, setDevice] = React.useState<unknown>(null);
  React.useEffect(() => setDevice(readDevice(trainer)), [trainer]);

  // A new Kenyan day while the page is open: the count starts again.
  const [now, setNow] = React.useState(() => Date.now());
  React.useEffect(() => {
    const tick = () => setNow(Date.now());
    window.addEventListener("focus", tick);
    const timer = window.setInterval(tick, 60_000);
    return () => {
      window.removeEventListener("focus", tick);
      window.clearInterval(timer);
    };
  }, []);

  const used = Math.max(
    roundsToday(rounds, now),
    guest ? roundsToday(device, now) : 0,
  );
  const left = roundsLeft(used, !on);
  const limited = on && used >= FREE_SIGN_ROUNDS;

  // Stable, so the trainer's deep-link effect never starts a run twice;
  // it reads the latest values when called.
  const latest = React.useRef({ on, guest, rounds, save, start, trainer });
  React.useEffect(() => {
    latest.current = { on, guest, rounds, save, start, trainer };
  });
  const begin = React.useCallback((scope?: RunScope) => {
    const { on, guest, rounds, save, start, trainer } = latest.current;
    const at = Date.now();
    const here = readDevice(trainer);
    if (on) {
      const before = Math.max(
        roundsToday(rounds, at),
        guest ? roundsToday(here, at) : 0,
      );
      if (before >= FREE_SIGN_ROUNDS) return false;
    }
    // Counted for everyone, so the numbers are there if a pass ends. A
    // guest's higher count on the phone wins; signed in, the account's.
    const next = addRound(
      guest && roundsToday(here, at) > roundsToday(rounds, at) ? here : rounds,
      at,
    );
    save(next);
    writeDevice(trainer, next);
    latest.current = { ...latest.current, rounds: next };
    setDevice(next);
    setNow(at);
    start(scope);
    return true;
  }, []);

  return { on, used, left, limited, ready, begin };
}
