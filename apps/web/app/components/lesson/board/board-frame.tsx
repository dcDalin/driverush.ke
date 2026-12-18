/**
 * The 3D Model Town Board's place in a lesson step (owner, 2026-12-04: the
 * real table, never a flat top-down board): a slot the lesson's one table
 * moves into (`board-stage-host.tsx`), sized for a short phone
 * (`board-blocks.css`, `--lt-board-h`), and the box sums blocks use to tell
 * the camera where to look. What a block puts over the table (pins, a
 * chip, Undo) goes in as children, above the table.
 */
import "./board-blocks.css";

import { BOUNDS, type Box } from "@workspace/board-core/full-board";
import type { Vec } from "@workspace/board-core/geometry";
import { cn } from "@workspace/ui/lib/utils";
import type * as React from "react";

/** A box grown by `pad` metres on every side. */
export function padBox(box: Box, pad: number): Box {
  return {
    x0: box.x0 - pad,
    x1: box.x1 + pad,
    z0: box.z0 - pad,
    z1: box.z1 + pad,
  };
}

/** The smallest box round these points. */
export function boxAround(points: readonly Vec[]): Box {
  const xs = points.map((p) => p.x);
  const zs = points.map((p) => p.z);
  return {
    x0: Math.min(...xs),
    x1: Math.max(...xs),
    z0: Math.min(...zs),
    z1: Math.max(...zs),
  };
}

/** The smallest box round some boxes. */
export function boxOf(boxes: readonly Box[]): Box {
  return {
    x0: Math.min(...boxes.map((b) => b.x0)),
    x1: Math.max(...boxes.map((b) => b.x1)),
    z0: Math.min(...boxes.map((b) => b.z0)),
    z1: Math.max(...boxes.map((b) => b.z1)),
  };
}

/** The least of the table the camera frames, metres: a car stays a car. */
const CAMERA_MIN = 40;

/**
 * Where the camera looks to show these points: round them with room to
 * spare, never closer than `CAMERA_MIN`, and kept on the table.
 */
export function cameraOn(points: readonly Vec[], pad = 8): Box {
  const around = padBox(boxAround(points), pad);
  const cx = (around.x0 + around.x1) / 2;
  const cz = (around.z0 + around.z1) / 2;
  const w = Math.max(CAMERA_MIN, around.x1 - around.x0) / 2;
  const h = Math.max(CAMERA_MIN * 0.75, around.z1 - around.z0) / 2;
  return {
    x0: Math.max(BOUNDS.x0, cx - w),
    x1: Math.min(BOUNDS.x1, cx + w),
    z0: Math.max(BOUNDS.z0, cz - h),
    z1: Math.min(BOUNDS.z1, cz + h),
  };
}

/** The slot's shape: wide on a phone held upright, so a road reads. */
export const SLOT_RATIO = 4 / 3;

/** Where the lesson's 3D table goes while this block is on screen. */
export function BoardSlot({
  slotRef,
  label,
  children,
  className,
  waiting,
}: {
  slotRef: React.RefObject<HTMLDivElement | null>;
  /** What the picture shows, said for a screen reader. */
  label: string;
  /** Things over the table: pins, a chip, a button. */
  children?: React.ReactNode;
  className?: string;
  /** Asking the learner something: the frame glows amber (`scene-cue.css`). */
  waiting?: boolean;
}) {
  return (
    <div
      ref={slotRef}
      role="img"
      aria-label={label}
      data-waiting={waiting ? "" : undefined}
      className={cn("board-frame board-camera scene-frame", className)}
      style={{ "--board-ratio": SLOT_RATIO.toFixed(4) } as React.CSSProperties}
    >
      {children}
    </div>
  );
}
