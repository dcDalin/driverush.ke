/**
 * The promotions shown now, in the browser and in pages drawn on the
 * server, like the board's schools (`~/lib/board/school-catalog`): the root
 * loader reads them (`catalog.server.ts`, cached a few minutes) and the root
 * primes this store before anything renders. A page kept open for long
 * (the installed app) refreshes from `/api/promos` (`usePromosRefresh`).
 *
 *   const promos = usePromos();              // re-renders on a refresh
 *   exclusiveLiveries(promos)                // ~/lib/promos/types
 *   adsFor(promos, "billboard")
 *
 * Without Supabase the list is empty: no promotion anywhere.
 */
import * as React from "react";

import type { Promo } from "./types";

let list: readonly Promo[] = [];
const listeners = new Set<() => void>();

/**
 * Sets the promotions. The root calls it with its loader data during
 * render, before any child reads the list, so it tells no one; the
 * background refresh calls it with `{ announce: true }`.
 */
export function primePromos(
  next: readonly Promo[],
  { announce = false }: { announce?: boolean } = {},
) {
  if (next === list) return;
  list = next;
  if (announce) for (const listener of listeners) listener();
}

/** The promotions shown now (outside React). */
export function promos(): readonly Promo[] {
  return list;
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** The promotions shown now, re-rendering when the list changes. */
export function usePromos(): readonly Promo[] {
  return React.useSyncExternalStore(subscribe, promos, promos);
}

/** A page older than this asks /api/promos for the current list. */
const STALE_MS = 10 * 60_000;

/** Refreshes the list in the background when the page's copy is old. */
export function usePromosRefresh(loadedAt: number | null) {
  React.useEffect(() => {
    if (loadedAt === null || Date.now() - loadedAt < STALE_MS) return;
    const controller = new AbortController();
    // No cookies: the list is the same for everyone, and an answer to a
    // request with a session is never cached (`privateAnswers`). Without
    // them the CDN answers repeat loads instead of a function.
    fetch("/api/promos", {
      signal: controller.signal,
      credentials: "omit",
    })
      .then((response) => (response.ok ? response.json() : null))
      .then((body: { promos?: Promo[] } | null) => {
        if (body?.promos) primePromos(body.promos, { announce: true });
      })
      .catch(() => {});
    return () => controller.abort();
  }, [loadedAt]);
}
