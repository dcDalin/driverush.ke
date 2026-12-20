/**
 * A piece as the menu shows it (its flat picture), and a menu item that can
 * be dragged onto the board (`@dnd-kit/core`; the board is the drop, in
 * `class-board.tsx`) or tapped to choose it for tapping onto the board.
 */
import { useDraggable } from "@dnd-kit/core";
import type { PieceKind } from "@workspace/live-protocol/board";
import { cn } from "@workspace/ui/lib/utils";
import type { ReactNode } from "react";

import { dragHint } from "~/lib/class/drag-hint";
import type { DragItem } from "~/lib/class/store";

import { PieceArt } from "./piece-art";

const VEHICLES: readonly PieceKind[] = ["car", "flipped-car", "broken-down"];

export function PieceIcon({
  kind,
  colour = "blue",
  className,
}: {
  kind: PieceKind;
  colour?: string;
  className?: string;
}) {
  return (
    <svg viewBox="-3 -3 6 6" className={cn("size-7", className)} aria-hidden>
      <g transform={VEHICLES.includes(kind) ? "scale(1.15)" : "scale(3)"}>
        <PieceArt kind={kind} colour={colour} />
      </g>
    </svg>
  );
}

/**
 * A tile that drags `item` onto the board. Dragging is the only way on
 * (owner, 2026-12-19: "it MUST be drag and drop"): a click says so.
 */
export function DragPiece({
  item,
  className,
  role,
  checked,
  children,
}: {
  item: DragItem;
  className?: string;
  /** "radio" in a choice of one (`checked` says if it is the one). */
  role?: "radio";
  checked?: boolean;
  children: ReactNode;
}) {
  const id =
    "kind" in item
      ? `piece:${item.kind}:${item.model ?? ""}`
      : `mark:${item.mark}`;
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({
    id,
    data: item,
  });
  return (
    <button
      ref={setNodeRef}
      type="button"
      {...attributes}
      {...(role ? { role, "aria-checked": checked ?? false } : {})}
      {...listeners}
      onClick={dragHint}
      className={cn(className, "cursor-grab", isDragging && "opacity-40")}
    >
      {children}
    </button>
  );
}
