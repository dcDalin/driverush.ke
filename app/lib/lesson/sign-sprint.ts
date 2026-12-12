/**
 * The rules of `<SignSprint>` (`app/components/lesson/kit/sign-sprint.tsx`),
 * apart from React so they are tested on their own: the pool, each round's
 * name and four signs, and the streak's flame.
 */
import { SIGN_PAGES, type SignPage } from "~/lib/road-sign-pages";

export const TILES = 4;
/** Points for a right answer, times the flame. */
export const POINTS = 10;
/** The pause after a right tap, and after a wrong one (time to look). */
export const NEXT_MS = 320;
export const WRONG_MS = 1300;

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
