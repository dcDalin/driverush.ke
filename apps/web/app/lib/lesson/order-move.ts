/**
 * `<Order>`'s answer, kept by place, and where a step goes when it is
 * dropped (`components/lesson/kit/order.tsx`).
 */

/** One place per step: the step put there, or null while it is empty. */
export type Slots = (number | null)[];

/** Where a step is dropped: a place in the order, the pool, or nowhere. */
export type Target = number | "pool" | null;

/**
 * The order with `step` put at `to`: taken from wherever it was; dropped
 * on a step, it goes in that place and the steps from there to the
 * nearest empty place move along one (down if there is room below, up if
 * not), as cards make room in a row. Dropped on the pool, it goes back;
 * dropped nowhere, nothing changes.
 */
export function moveTo(seq: Slots, step: number, to: Target): Slots {
  if (to === null) return seq;
  const next = seq.map((v) => (v === step ? null : v));
  if (to === "pool") return next;
  if (next[to] === null) {
    next[to] = step;
    return next;
  }
  let gap = next.indexOf(null, to);
  if (gap !== -1) {
    for (let k = gap; k > to; k--) next[k] = next[k - 1] ?? null;
  } else {
    gap = next.lastIndexOf(null, to);
    if (gap === -1) return seq;
    for (let k = gap; k < to; k++) next[k] = next[k + 1] ?? null;
  }
  next[to] = step;
  return next;
}
