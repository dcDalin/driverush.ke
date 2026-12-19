/**
 * Dragging things onto the board (`@dnd-kit/core`), round the whole class
 * screen: the menus that hold pieces (the tool dock on the board, the
 * Build tab in the sidebar of the game frame) and the board itself, which
 * watches every drag (`useDndMonitor` in `class-board.tsx`) to show where
 * the piece would land and to put it down.
 */
import {
  DndContext,
  PointerSensor,
  useSensor,
  useSensors,
} from "@dnd-kit/core";
import type { ReactNode } from "react";

import { type DragItem, useClassStore } from "~/lib/class/store";

export function BoardDrag({ children }: { children: ReactNode }) {
  const store = useClassStore();
  const sensors = useSensors(
    // A click still clicks; a drag starts once the pointer has moved.
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
  );
  const stop = () => store.getState().setDragging(null);
  return (
    <DndContext
      sensors={sensors}
      autoScroll={false}
      onDragStart={(e) =>
        store
          .getState()
          .setDragging((e.active.data.current as DragItem | undefined) ?? null)
      }
      onDragEnd={stop}
      onDragCancel={stop}
    >
      {children}
    </DndContext>
  );
}
