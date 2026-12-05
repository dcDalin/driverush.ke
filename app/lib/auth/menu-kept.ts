/**
 * The top bar's last answers, kept on this phone per person (owner,
 * 2026-12-05: nothing in the account menu or the bell's list may shift as
 * it loads). Each draws them at once while the fresh ones load (the menu's
 * fetchers, `account-menu.tsx`; the bell's reads, `use-notifications.ts`),
 * so only the very first opening on a phone waits, on skeletons sized from
 * what is known. Like the kept pass (`entitlement.ts`), keyed by the
 * person; sign-out forgets them (`clearAccountProgress`).
 */
const PREFIX = "driverush:account-menu:";

/**
 * The reads kept: the menu's `/api/me/places` and `/api/me/school-invites`,
 * and the bell's `/api/me/notifications` (one per school it is for).
 */
export type MenuPart = "places" | "schools" | "bell";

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
