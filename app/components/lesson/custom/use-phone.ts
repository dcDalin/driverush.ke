/**
 * A phone-width screen (under Tailwind's `sm`, 640px): for a scene that
 * frames itself differently there (the labs' long roads turn into the
 * picture rather than lie across a thin strip). The server and the first
 * render say no, so a page hydrates as it was drawn.
 */
import * as React from "react";

const QUERY = "(max-width: 639px)";

function subscribe(changed: () => void) {
  const list = window.matchMedia(QUERY);
  list.addEventListener("change", changed);
  return () => list.removeEventListener("change", changed);
}

export function usePhone(): boolean {
  return React.useSyncExternalStore(
    subscribe,
    () => window.matchMedia(QUERY).matches,
    () => false,
  );
}
