import { cn } from "@workspace/ui/lib/utils";
import { type PointerEvent, useRef } from "react";

import { capture } from "~/lib/class/capture";
import type { Stick } from "~/lib/class/use-drive";

/**
 * The drive stick (kept custom, as the board's own: docs/ui.md): a pad the
 * thumb pushes, forward to go, back to brake and reverse, sideways to
 * steer. It writes into `value` without redrawing, so the drive loop reads
 * it every frame; the knob moves by its own style.
 */
export function Joystick({
  value,
  className,
}: {
  value: { current: Stick };
  className?: string;
}) {
  const pad = useRef<HTMLDivElement>(null);
  const knob = useRef<HTMLDivElement>(null);
  const held = useRef<number | null>(null);

  const place = (x: number, y: number) => {
    value.current = { x, y: -y };
    if (knob.current) {
      knob.current.style.transform = `translate(${x * 34}px, ${y * 34}px)`;
    }
  };

  const move = (e: PointerEvent<HTMLDivElement>) => {
    if (held.current !== e.pointerId || !pad.current) return;
    const rect = pad.current.getBoundingClientRect();
    const r = rect.width / 2;
    let x = (e.clientX - rect.left - r) / (r * 0.72);
    let y = (e.clientY - rect.top - r) / (r * 0.72);
    const length = Math.hypot(x, y);
    if (length > 1) {
      x /= length;
      y /= length;
    }
    place(x, y);
  };

  const release = (e: PointerEvent<HTMLDivElement>) => {
    if (held.current !== e.pointerId) return;
    held.current = null;
    place(0, 0);
  };

  return (
    <div
      ref={pad}
      role="application"
      aria-label="Drive stick: push forward to go, back to brake, sideways to steer"
      className={cn(
        "relative grid size-32 touch-none place-items-center rounded-full border-2 border-paper/50 bg-ink/45 shadow-lg backdrop-blur-sm select-none",
        className,
      )}
      onPointerDown={(e) => {
        capture(e.currentTarget, e.pointerId);
        held.current = e.pointerId;
        move(e);
      }}
      onPointerMove={move}
      onPointerUp={release}
      onPointerCancel={release}
    >
      <span className="pointer-events-none absolute top-2 text-xs font-semibold tracking-wide text-paper/80 uppercase">
        Go
      </span>
      <span className="pointer-events-none absolute bottom-2 text-xs font-semibold tracking-wide text-paper/80 uppercase">
        Back
      </span>
      <div
        ref={knob}
        className="pointer-events-none size-14 rounded-full border-2 border-paper bg-rush shadow-md transition-transform duration-75"
      />
    </div>
  );
}
