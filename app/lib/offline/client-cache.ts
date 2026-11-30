/**
 * Dashboards keep their last answer for a dropped connection (owner,
 * 2026-11-30: offline first). A dashboard route adds
 * `clientLoader` that hands its arguments to `cachedClientLoader`: online, it reads the
 * server's loader and keeps a copy of the answer (in memory, by address, the
 * last 20); when that read fails for want of a network, the kept copy stands
 * in, so the page stays on screen instead of an error. With nothing kept,
 * the route's error boundary shows the offline screen (a 503 "offline").
 * `hydrate` stays false: the first paint is the server's page.
 */
import { data } from "react-router";

const KEPT = 20;
const kept = new Map<string, unknown>();

function remember(key: string, value: unknown) {
  kept.delete(key);
  kept.set(key, value);
  while (kept.size > KEPT) kept.delete(kept.keys().next().value as string);
}

/** A fetch that never reached the server (offline, a dead connection). */
export function isNetworkError(error: unknown): boolean {
  if (error instanceof TypeError) return true;
  return typeof navigator !== "undefined" && navigator.onLine === false;
}

export async function cachedClientLoader<T>({
  request,
  serverLoader,
}: {
  request: Request;
  serverLoader: () => Promise<T>;
}): Promise<T> {
  const url = new URL(request.url);
  const key = url.pathname + url.search;
  try {
    const answer = await serverLoader();
    remember(key, answer);
    return answer;
  } catch (error) {
    if (!isNetworkError(error)) throw error;
    if (kept.has(key)) return kept.get(key) as T;
    throw data({ offline: true }, { status: 503 });
  }
}

/** For tests. */
export function forgetKept() {
  kept.clear();
}
