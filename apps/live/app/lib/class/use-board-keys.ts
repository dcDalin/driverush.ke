/**
 * The board's keys on a computer: pick a tool, turn or take off the piece
 * picked, undo. Letters are left alone while this person drives (W A S D
 * steer) and while they type.
 */
import { useEffect } from "react";

import { commandsFor } from "./commands";
import { mayUse, type Tool, useClassStore } from "./store";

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

      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "z") {
        if (e.shiftKey) return;
        e.preventDefault();
        s.undo();
        return;
      }
      if (e.metaKey || e.ctrlKey) return;

      if (e.key === "Escape") {
        if (s.selected || s.group.length) s.select(null);
        else if (s.tool !== "move") s.setTool("move");
        return;
      }

      // What is picked answers its own keys (the console's list), else
      // the board's tools do. Letters are left alone while driving.
      const key = e.key.length === 1 ? e.key.toLowerCase() : e.key;
      const letter = /^[a-z]$/.test(key);
      if (!(letter && (driving || e.shiftKey))) {
        const command = commandsFor(s, staff).find(
          (c) =>
            c.run &&
            !c.disabled &&
            (c.key === key || (c.key === "Delete" && key === "Backspace")),
        );
        if (command?.run) {
          e.preventDefault();
          command.run();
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
