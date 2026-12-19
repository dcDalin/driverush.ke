/**
 * Keep a pointer's moves on this element even when it leaves it. A touch
 * that already ended (a very quick tap) can't be captured: that is fine.
 */
export function capture(el: Element, pointerId: number) {
  try {
    el.setPointerCapture(pointerId);
  } catch {
    // Gone already: nothing to keep.
  }
}
