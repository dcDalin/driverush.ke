import * as React from "react";

/**
 * Every card marked `data-step` (one key a card, the same key wherever it
 * is drawn) glides from where it was drawn last to where it is now: from
 * a pool into a place, back again, or along as a row closes up
 * (`<Order>`, `<FillBlank>`). Places are kept from the block's own corner,
 * so scrolling the page moves nothing. The browser's own animations: no
 * library.
 */
export function useGlide<T extends HTMLElement>() {
  const root = React.useRef<T>(null);
  const last = React.useRef(new Map<string, DOMRect>());
  React.useLayoutEffect(() => {
    const box = root.current;
    if (!box) return;
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const origin = box.getBoundingClientRect();
    const next = new Map<string, DOMRect>();
    for (const el of box.querySelectorAll<HTMLElement>("[data-step]")) {
      // Caught mid-glide: it starts again from where it shows now.
      const moving = el.getAnimations().filter((a) => a.id === "glide");
      const seen = moving.length ? el.getBoundingClientRect() : null;
      for (const a of moving) a.cancel();
      const r = el.getBoundingClientRect();
      const now = new DOMRect(
        r.left - origin.left,
        r.top - origin.top,
        r.width,
        r.height,
      );
      const key = el.dataset.step ?? "";
      next.set(key, now);
      const was = seen
        ? new DOMRect(
            seen.left - origin.left,
            seen.top - origin.top,
            seen.width,
            seen.height,
          )
        : last.current.get(key);
      if (!was || still) continue;
      const dx = was.x + was.width / 2 - (now.x + now.width / 2);
      const dy = was.y + was.height / 2 - (now.y + now.height / 2);
      if (Math.abs(dx) < 1 && Math.abs(dy) < 1) continue;
      // A card that changes size keeps its shape: it grows or shrinks as
      // a whole, never stretched.
      const s = Math.min(1, Math.max(0.55, was.width / now.width));
      const far = Math.hypot(dx, dy) > 48;
      const glide = el.animate(
        far
          ? [
              { transform: `translate(${dx}px, ${dy}px) scale(${s})` },
              {
                transform: `translate(${dx * 0.4}px, ${dy * 0.4 - 14}px) scale(1.04) rotate(${dx > 0 ? -2 : 2}deg)`,
                offset: 0.45,
              },
              { transform: "none" },
            ]
          : [
              { transform: `translate(${dx}px, ${dy}px) scale(${s})` },
              { transform: "none" },
            ],
        {
          duration: far ? 420 : 280,
          easing: far
            ? "cubic-bezier(0.3, 0.7, 0.3, 1)"
            : "cubic-bezier(0.34, 1.3, 0.64, 1)",
        },
      );
      glide.id = "glide";
    }
    last.current = next;
  });
  return root;
}
