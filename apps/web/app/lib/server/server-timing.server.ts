/**
 * `Server-Timing` on every answer (owner, 2026-12-05: fast first loads), so
 * the browser's network panel and the first-load checks show where a
 * request's time went before its page started streaming:
 *
 *   gate   the sign-in wall (`gate.server.ts`): the session, the profile
 *   app    everything up to the first byte (middleware, loaders awaited,
 *          the page's frame rendered)
 *
 * Only durations and names, never anything about the person.
 */
import type { MiddlewareFunction } from "react-router";

const marks = new WeakMap<Request, { name: string; ms: number }[]>();

/** Adds one named duration to this request's timing. */
export function mark(request: Request, name: string, ms: number) {
  const list = marks.get(request) ?? [];
  list.push({ name, ms });
  marks.set(request, list);
}

/** Runs `work`, and marks how long it took. */
export async function timed<T>(
  request: Request,
  name: string,
  work: () => Promise<T>,
): Promise<T> {
  const start = performance.now();
  try {
    return await work();
  } finally {
    mark(request, name, performance.now() - start);
  }
}

export function timingHeader(
  list: readonly { name: string; ms: number }[],
): string {
  return list.map((m) => `${m.name};dur=${m.ms.toFixed(1)}`).join(", ");
}

/** The root middleware: the whole request's time, and every mark in it. */
export const serverTiming: MiddlewareFunction<Response> = async (
  { request },
  next,
) => {
  const start = performance.now();
  const response = await next();
  const list = [
    ...(marks.get(request) ?? []),
    { name: "app", ms: performance.now() - start },
  ];
  try {
    response.headers.append("Server-Timing", timingHeader(list));
  } catch {
    // A redirect or a fetched answer with headers that cannot change.
  }
  return response;
};
