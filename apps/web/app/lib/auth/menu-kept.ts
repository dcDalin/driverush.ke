/**
 * Last answers kept on this phone per person (owner, 2026-12-05: nothing in
 * the account menu, the bell's list or the leaderboards may shift as it
 * loads). Each draws them at once while the fresh ones load (the menu's
 * fetchers, `account-menu.tsx`; the bell's reads, `use-notifications.ts`;
 * the leaderboard's streamed board, `routes/leaderboard.tsx`), so only the
 * very first look on a phone waits, on skeletons sized from what is known.
 * Like the kept pass (`entitlement.ts`), keyed by the person; sign-out
 * forgets them (`clearAccountProgress`).
 */
import * as React from "react";

const PREFIX = "driverush:account-menu:";

/**
 * The reads kept: the menu's `/api/me/places` and `/api/me/school-invites`,
 * the bell's `/api/me/notifications` (one per school it is for), each
 * leaderboard (one per tab, period and school), the notifications page
 * (`inbox`, one per filter and page) and the invites page (`invites`).
 */
export type MenuPart =
  "places" | "schools" | "bell" | "leaderboard" | "inbox" | "invites";

const keyOf = (userId: string, part: MenuPart, scope?: string) =>
  `${PREFIX}${part}:${userId}${scope ? `:${scope}` : ""}`;

export function keptMenu<T>(
  userId: string,
  part: MenuPart,
  scope?: string,
): T | null {
  try {
    const raw = window.localStorage.getItem(keyOf(userId, part, scope));
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

export function keepMenu(
  userId: string,
  part: MenuPart,
  value: unknown,
  scope?: string,
) {
  try {
    window.localStorage.setItem(
      keyOf(userId, part, scope),
      JSON.stringify(value),
    );
  } catch {
    // Storage full or blocked: only this visit has it.
  }
}

/** After sign-out: the phone keeps nobody's schools or console. */
export function forgetMenus() {
  try {
    for (let i = window.localStorage.length - 1; i >= 0; i--) {
      const key = window.localStorage.key(i);
      if (key?.startsWith(PREFIX)) window.localStorage.removeItem(key);
    }
  } catch {
    // Blocked storage keeps nothing anyway.
  }
}

const noSubscribe = () => () => {};

/**
 * A kept answer for rendering: none on the server and while the page
 * hydrates (so the HTML matches), then the phone's; at once on a move
 * between pages.
 */
export function useKeptMenu<T>(
  userId: string | null | undefined,
  part: MenuPart,
  scope?: string,
): T | null {
  const raw = React.useSyncExternalStore(
    noSubscribe,
    () => {
      if (!userId) return null;
      try {
        return window.localStorage.getItem(keyOf(userId, part, scope));
      } catch {
        return null;
      }
    },
    () => null,
  );
  return React.useMemo(() => {
    if (!raw) return null;
    try {
      return JSON.parse(raw) as T;
    } catch {
      return null;
    }
  }, [raw]);
}

/** Keeps an answer once it is drawn (an effect, never during render). */
export function KeepMenu({
  userId,
  part,
  scope,
  value,
}: {
  userId: string | null | undefined;
  part: MenuPart;
  scope?: string;
  value: unknown;
}) {
  React.useEffect(() => {
    if (userId) keepMenu(userId, part, value, scope);
  }, [userId, part, scope, value]);
  return null;
}
