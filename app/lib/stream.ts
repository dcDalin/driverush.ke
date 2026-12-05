/**
 * Streamed reads (owner, 2026-12-05: fast first loads). A loader awaits only
 * what draws the page's frame and hands the rest back as promises, which
 * React Router streams to the page; each part shows a skeleton until it
 * arrives (`<Streamed>`, `~/components/data/streamed`).
 *
 * Every streamed read goes through `stream()`: it never rejects, so an
 * error that comes before the page has taken the promise can never be an
 * unhandled rejection on the server (React Router's suspense guide, "early
 * rejections"). The error is kept and raised only where the answer is used
 * (`unwrap`), inside that part's own error state, never the whole page's.
 *
 *     return { school, students: stream(listStudents(supabase, id)) };
 *     <Streamed resolve={students} fallback={<SkeletonRows />}>
 *       {(rows) => <Roster rows={rows} />}
 *     </Streamed>
 */

export type Settled<T> = { ok: true; value: T } | { ok: false; error: unknown };

/** A read whose error is held, to be raised only if its answer is used. */
export function stream<T>(read: Promise<T>): Promise<Settled<T>> {
  return read.then(
    (value) => ({ ok: true as const, value }),
    (error: unknown) => ({ ok: false as const, error }),
  );
}

/** The answer, or the held error raised. */
export function unwrap<T>(read: Settled<T>): T {
  if (!read.ok) throw read.error;
  return read.value;
}

/** An answer already in hand, shaped like a streamed one (a client loader's). */
export function settled<T>(value: T): Promise<Settled<T>> {
  return Promise.resolve({ ok: true as const, value });
}

/** The answer, or `fallback` when the read failed. */
export function valueOr<T, F>(read: Settled<T>, fallback: F): T | F {
  return read.ok ? read.value : fallback;
}
