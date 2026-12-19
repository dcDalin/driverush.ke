/**
 * The board's keys on a computer: pick a tool, turn or take off the piece
 * picked, undo. Letters are left alone while this person drives (W A S D
 * steer) and while they type.
 */
import type { Op } from "@workspace/live-protocol/board";
import { useEffect } from "react";

import { mayUse, type Tool, useClassStore } from "./store";

/** A quarter of a right angle per press: a piece turns in eight steps. */
const TURN = Math.PI / 12;

/** Letter to tool; shown in each tool's title. */
export const TOOL_KEYS: Partial<Record<string, Tool>> = {
  v: "move",
  p: "pen",
  r: "arrow",
  o: "circle",
  t: "label",
  e: "erase",
  l: "pointer",
};

/** The key for a tool, for its title ("Draw (P)"). */
export function keyOf(tool: Tool): string | null {
  const found = Object.entries(TOOL_KEYS).find(([, t]) => t === tool);
  return found ? found[0].toUpperCase() : null;
}

function typing(target: EventTarget | null): boolean {
  return (
    target instanceof HTMLElement &&
    (target.isContentEditable ||
      target.tagName === "INPUT" ||
      target.tagName === "TEXTAREA" ||
      target.tagName === "SELECT")
  );
}

export function useBoardKeys(staff: boolean) {
  const store = useClassStore();
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (typing(e.target) || e.altKey) return;
      const s = store.getState();
      const me = s.room.people[s.me];
      const driving =
        s.room.control.holder === s.me ||
        (s.hostDriving && s.room.control.holder === null);
      const op = (o: Op) =>
        s.send({ type: "op", clientOpId: crypto.randomUUID(), op: o });

      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "z") {
        if (e.shiftKey) return;
        e.preventDefault();
        s.undo();
        return;
      }
      if (e.metaKey || e.ctrlKey) return;

      if (e.key === "Escape") {
        if (s.selected) s.select(null);
        else if (s.tool !== "move") s.setTool("move");
        return;
      }

      const piece = s.selected
        ? s.room.board.pieces.find((p) => p.id === s.selected)
        : null;
      const canBoard = mayUse("piece", staff, me?.perms);
      if (piece && canBoard) {
        if (e.key === "Delete" || e.key === "Backspace") {
          e.preventDefault();
          if (piece.locked && !staff) return;
          op({ type: "piece.remove", id: piece.id });
          s.select(null);
          return;
        }
        if ((e.key === "[" || e.key === "]") && !piece.locked) {
          e.preventDefault();
          const by = e.key === "[" ? -TURN : TURN;
          op({
            type: "piece.move",
            id: piece.id,
            pose: { ...piece.pose, heading: piece.pose.heading + by },
          });
          return;
        }
      }

      // Letters steer while driving.
      if (driving || e.shiftKey) return;
      const tool = TOOL_KEYS[e.key.toLowerCase()];
      if (tool && mayUse(tool, staff, me?.perms)) {
        e.preventDefault();
        s.setTool(tool);
      }
    };
    window.addEventListener("keydown", down);
    return () => window.removeEventListener("keydown", down);
  }, [store, staff]);
}
