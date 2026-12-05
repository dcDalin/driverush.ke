/**
 * The account menu's last answers, kept on this phone per person (owner,
 * 2026-12-05: nothing in the menu may shift as it loads). The menu draws
 * them at once and its fetchers bring the fresh ones (`account-menu.tsx`),
 * so only the very first opening on a phone waits, on skeletons sized from
 * what is known (`MySchool`, `MyPlaces`). Like the kept pass
 * (`entitlement.ts`), keyed by the person; sign-out forgets them
 * (`clearAccountProgress`).
 */
const PREFIX = "driverush:account-menu:";

/** The two reads the menu makes: `/api/me/places`, `/api/me/school-invites`. */
export type MenuPart = "places" | "schools";

export function keptMenu<T>(userId: string, part: MenuPart): T | null {
  try {
    const raw = window.localStorage.getItem(`${PREFIX}${part}:${userId}`);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

export function keepMenu(userId: string, part: MenuPart, value: unknown) {
  try {
    window.localStorage.setItem(
      `${PREFIX}${part}:${userId}`,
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
