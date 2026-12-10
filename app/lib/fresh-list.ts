/**
 * Keeps a list the root loader carries (the board's schools, the
 * promotions) fresh in the browser, asking for it at most once per
 * `STALE_MS` per phone (owner, 2026-12-10: Vercel's free plan counts every
 * request).
 *
 * A prerendered page carries the list as it was at the build, so from ten
 * minutes after a deploy every page load found it old and asked again.
 * Now the phone keeps the last answer (localStorage) and a page whose own
 * copy is old takes that one while it is young, asking only when it is old
 * too. Failing quietly keeps the list the page came with.
 */
import * as React from "react";

export const STALE_MS = 10 * 60_000;

type Kept<T> = { at: number; body: T };

function read<T>(key: string): Kept<T> | null {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return null;
    const kept = JSON.parse(raw) as Partial<Kept<T>>;
    return typeof kept.at === "number" && kept.body !== undefined
      ? (kept as Kept<T>)
      : null;
  } catch {
    return null;
  }
}

function keep<T>(key: string, body: T) {
  try {
    window.localStorage.setItem(key, JSON.stringify({ at: Date.now(), body }));
  } catch {
    // Full or blocked: the next old page asks again, as before.
  }
}

/**
 * What to do for a page whose list was read at `loadedAt`: nothing (the
 * page's own list is young), take the phone's kept answer, or ask.
 */
export function freshness(
  loadedAt: number | null,
  keptAt: number | null,
  now: number,
): "fresh" | "kept" | "ask" {
  if (loadedAt === null || now - loadedAt < STALE_MS) return "fresh";
  if (keptAt !== null && keptAt > loadedAt && now - keptAt < STALE_MS) {
    return "kept";
  }
  return "ask";
}

/**
 * Brings the page's list up to date: `url` answers `T`, `use` takes it (a
 * store's `prime…(…, { announce: true })`; a module function, so it never
 * changes). No cookies: the list is the
 * same for everyone, and an answer to a request with a session is never
 * cached (`privateAnswers`), so the CDN answers instead of a function.
 */
export function useFreshList<T>(
  url: string,
  loadedAt: number | null,
  use: (body: T) => void,
) {
  React.useEffect(() => {
    const key = `dr:list:${url}`;
    const kept = read<T>(key);
    const now = Date.now();
    const step = freshness(loadedAt, kept?.at ?? null, now);
    if (step === "fresh") return;
    if (step === "kept" && kept) {
      use(kept.body);
      return;
    }
    const controller = new AbortController();
    fetch(url, { signal: controller.signal, credentials: "omit" })
      .then((response) =>
        response.ok ? (response.json() as Promise<T>) : null,
      )
      .then((body) => {
        if (body === null) return;
        keep(key, body);
        use(body);
      })
      .catch(() => {});
    return () => controller.abort();
  }, [url, loadedAt, use]);
}
