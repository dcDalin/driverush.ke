/**
 * The rules of `<SignSprint>` (`app/components/lesson/kit/sign-sprint.tsx`),
 * apart from React so they are tested on their own: the pool, each round's
 * name and four signs, and the streak's flame.
 */
import { SIGN_PAGES, type SignPage } from "~/lib/road-sign-pages";

export const TILES = 4;
/** Points for a right answer, times the flame. */
export const POINTS = 10;
/** The pause after a right tap, before the next name. */
export const NEXT_MS = 320;
/**
 * After a wrong tap the right sign is lit and its name said; the next
 * round waits for the name to end, then this long, and never longer than
 * `WRONG_MAX_MS` (a clip that never ends). Without sound, `WRONG_MS`.
 */
export const AFTER_NAME_MS = 450;
export const WRONG_MS = 1300;
export const WRONG_MAX_MS = 4500;
/** A fresh round ignores taps this long: a double tap answers once. */
export const ARM_MS = 220;
/** The count before the clock starts, a beat each: 3, 2, 1. */
export const COUNT_FROM = 3;
export const COUNT_MS = 650;

/**
 * The sprint's clock: the time left, paused while a wrong answer is put
 * right, while the block is not the one in play and while the page is
 * hidden, so no second is lost to anything but answering.
 */
export type SprintClock = {
  left: (now: number) => number;
  pause: (now: number) => void;
  resume: (now: number) => void;
  paused: () => boolean;
};

export function sprintClock(totalMs: number, now: number): SprintClock {
  let left = totalMs;
  let since: number | null = now;
  const spend = (at: number) => {
    if (since === null) return;
    left = Math.max(0, left - (at - since));
    since = at;
  };
  return {
    left: (at) => {
      spend(at);
      return left;
    },
    pause: (at) => {
      spend(at);
      since = null;
    },
    resume: (at) => {
      if (since === null) since = at;
    },
    paused: () => since === null,
  };
}

export function sprintMultiplier(streak: number): 1 | 2 | 3 {
  return streak >= 6 ? 3 : streak >= 3 ? 2 : 1;
}

/** The sprint's pool: the signs named, then a class's, each once. */
export function sprintPool(
  signs: string | undefined,
  category: string | undefined,
): SignPage[] {
  const named = (signs ?? "")
    .split(",")
    .map((slug) => SIGN_PAGES.find((s) => s.slug === slug.trim()))
    .filter((sign): sign is SignPage => Boolean(sign));
  const ofClass = category
    ? SIGN_PAGES.filter((s) => s.category === category)
    : [];
  const seen = new Set<string>();
  return [...named, ...ofClass].filter((s) =>
    seen.has(s.slug) ? false : (seen.add(s.slug), true),
  );
}

function pickOf<T>(items: readonly T[]): T | undefined {
  return items[Math.floor(Math.random() * items.length)];
}

function shuffled<T>(items: readonly T[]): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [out[i], out[j]] = [out[j] as T, out[i] as T];
  }
  return out;
}

export type Round = {
  n: number;
  target: SignPage;
  tiles: SignPage[];
  picked: number | null;
};

/** A sign's name as heard: two signs that sound alike are one answer. */
export function heardAs(sign: SignPage): string {
  return sign.name.trim().toLowerCase();
}

/**
 * The next name and its four signs, never one of the last three names. No
 * two tiles share a name: the chart has seven "Route confirmatory sign"s,
 * and a voice cannot say which one it means.
 */
export function nextRound(
  pool: readonly SignPage[],
  recent: readonly string[],
  n: number,
): Round | null {
  const fresh = pool.filter((s) => !recent.includes(s.slug));
  const target = pickOf(fresh.length ? fresh : pool);
  if (!target) return null;
  const names = new Set([heardAs(target)]);
  const others: SignPage[] = [];
  for (const sign of shuffled(pool)) {
    if (others.length === TILES - 1) break;
    if (names.has(heardAs(sign))) continue;
    names.add(heardAs(sign));
    others.push(sign);
  }
  return { n, target, tiles: shuffled([target, ...others]), picked: null };
}
