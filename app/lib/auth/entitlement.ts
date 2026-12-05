/**
 * What the signed-in learner gets (`my_entitlement()` in the database), from
 * the track they chose (owner, 2026-11-30: several passes at once, one
 * progress track each; the learner picks which one the app loads):
 *
 *   tier         whose cars they see
 *     school     the chosen track is a school's and its pass runs: that school's livery
 *     paid       the chosen track is their own and its pass runs: sponsor schools take turns
 *     free       the chosen track's pass is not running: sponsor schools take turns
 *   full_access  the chosen track's pass runs: the course past the free
 *                levels opens (`~/lib/board/paywall`)
 *   writable     the chosen track may be saved (an ended pass is read-only)
 *
 * `useTracks()` lists every track, for the pass switcher. Guests have no
 * entitlement (null): free, no pass. `hasFullAccess` is the one gate for
 * locked content.
 *
 * Offline first (owner, 2026-11-30): the last answer is kept on the phone per
 * learner (`driverush:entitlement:<id>`), so the app starts with it and a
 * running pass is never locked out without a connection. Kept past the
 * pass's end, it lapses on the phone too: the pass's locked content closes,
 * as the server would say.
 */
import * as React from "react";

import { getMyEntitlement } from "~/database/entitlement/get-my-entitlement";
import { listMyTracks } from "~/database/learner/tracks";
import type { Entitlement, Track } from "~/database/types";
import { useLearnerSnapshot } from "~/lib/progress/snapshot";

import { loadClient, useSession } from "./session";

const REFRESH_MS = 10 * 60 * 1000;
const KEPT_KEY = "driverush:entitlement:";

type Cached = {
  userId: string;
  value: Entitlement;
  tracks: Track[];
  at: number;
};

let cache: Cached | null = null;

/** The answer kept on this phone for this learner, if any. */
export function keptEntitlement(userId: string): Cached | null {
  try {
    const raw = window.localStorage.getItem(KEPT_KEY + userId);
    if (!raw) return null;
    const kept = JSON.parse(raw) as Cached;
    return kept.userId === userId && kept.value ? kept : null;
  } catch {
    return null;
  }
}

function keep(entry: Cached) {
  try {
    window.localStorage.setItem(KEPT_KEY + entry.userId, JSON.stringify(entry));
  } catch {
    // Storage full or blocked: only this visit has it.
  }
}

/**
 * A kept answer as it stands now: once the chosen pass's end has passed, it
 * no longer opens anything (the server would say the same).
 */
export function lapsed(value: Entitlement, now = Date.now()): Entitlement {
  const ends = value.pass_ends_at ? Date.parse(value.pass_ends_at) : NaN;
  if (!value.full_access || Number.isNaN(ends) || ends > now) return value;
  return {
    ...value,
    full_access: false,
    // An ended pass's track is read-only; the own track never is.
    writable: value.chosen_track_id === value.own_track_id,
    tier: "free",
  };
}
const listeners = new Set<() => void>();
let inFlight: Promise<void> | null = null;

async function fetchEntitlement(userId: string) {
  let value: Entitlement | null;
  let tracks: Track[];
  try {
    const client = await loadClient();
    [value, tracks] = await Promise.all([
      getMyEntitlement(client),
      listMyTracks(client),
    ]);
  } catch {
    return; // Offline or a hiccup: the next focus tries again.
  }
  if (!value) return;
  cache = { userId, value, tracks, at: Date.now() };
  keep(cache);
  for (const fn of listeners) fn();
}

/** Ask the database again (after accepting a school, say). */
export function refreshEntitlement(userId: string) {
  inFlight = fetchEntitlement(userId).finally(() => {
    inFlight = null;
  });
  return inFlight;
}

function subscribe(fn: () => void) {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

export function useEntitlement(): Entitlement | null {
  return useCachedEntitlement()?.value ?? null;
}

/** The learner's tracks (their own, one per school paid for); empty for guests. */
export function useTracks(): Track[] {
  return useCachedEntitlement()?.tracks ?? NO_TRACKS;
}

const NO_TRACKS: Track[] = [];

function useCachedEntitlement() {
  const session = useSession();
  // A learner page's snapshot (`~/lib/progress/snapshot`) carries the pass
  // from the server, so the page draws it before the browser's session is
  // read; once the session says signed out, there is none.
  const snap = useLearnerSnapshot();
  const userId =
    session.status === "signed-in"
      ? session.user.id
      : session.status === "loading"
        ? (snap?.userId ?? null)
        : null;
  const value = React.useSyncExternalStore(
    subscribe,
    () => cache,
    () => null,
  );

  React.useEffect(() => {
    if (!userId) return;
    // The server's answer, read with this page: kept as fresh.
    if (
      snap?.from === "account" &&
      snap.userId === userId &&
      snap.entitlement &&
      (!cache || cache.userId !== userId || cache.at === 0)
    ) {
      cache = {
        userId,
        value: snap.entitlement,
        tracks: snap.tracks,
        at: Date.now(),
      };
      keep(cache);
      for (const fn of listeners) fn();
    }
    // Start from what this phone kept, so an offline start has the pass.
    if (!cache || cache.userId !== userId) {
      const kept = keptEntitlement(userId);
      if (kept) {
        // Shown at once, but read again now: it may be minutes or weeks old
        // (a pass bought or ended since).
        cache = { ...kept, at: 0 };
        for (const fn of listeners) fn();
      }
    }
    const stale =
      !cache || cache.userId !== userId || Date.now() - cache.at > REFRESH_MS;
    if (stale && !inFlight) void refreshEntitlement(userId);
    const onFocus = () => {
      if (cache && Date.now() - cache.at > REFRESH_MS && !inFlight)
        void refreshEntitlement(userId);
    };
    window.addEventListener("focus", onFocus);
    window.addEventListener("online", onFocus);
    return () => {
      window.removeEventListener("focus", onFocus);
      window.removeEventListener("online", onFocus);
    };
  }, [userId, snap]);

  const current = React.useMemo(() => {
    const held =
      value && value.userId === userId
        ? value
        : snap?.entitlement && snap.userId === userId
          ? {
              userId: snap.userId,
              value: snap.entitlement,
              tracks: snap.tracks,
              at: 0,
            }
          : null;
    return held ? { ...held, value: lapsed(held.value) } : null;
  }, [value, snap, userId]);
  if (!userId || !current) return null;
  return current;
}

/** Whether locked content is open: the chosen track's pass is running. */
export function hasFullAccess(entitlement: Entitlement | null): boolean {
  return entitlement?.full_access === true;
}

/** What the board's cars wear for this entitlement. */
export type LiveryRule =
  | { kind: "rotate" }
  | { kind: "school"; sponsorId: string }
  | { kind: "plain" };

/**
 * Whose livery a learner sees (owner, 2026-12-03): on a running school
 * pass, that school's own, and no other school's; on their own paid pass,
 * DriveRush's plain cars (no promotions: part of what they paid for); with
 * no pass running, the exclusive liveries take turns (`promoSponsors`).
 */
export function liveryRule(entitlement: Entitlement | null): LiveryRule {
  if (entitlement?.tier === "school") {
    return entitlement.school_slug
      ? { kind: "school", sponsorId: entitlement.school_slug }
      : { kind: "plain" };
  }
  if (entitlement?.tier === "paid") return { kind: "plain" };
  return { kind: "rotate" };
}

/** Whether this learner is shown promotions at all (the free tier only). */
export function seesPromotions(entitlement: Entitlement | null): boolean {
  return liveryRule(entitlement).kind === "rotate";
}
