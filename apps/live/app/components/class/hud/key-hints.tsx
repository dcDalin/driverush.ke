/**
 * The keys that matter now, along the board's bottom edge
 * (docs/live/game-ui.md, rule 12): dragging, something picked, a tool in
 * hand, nothing picked, or driving. In place of paragraphs of help.
 */
import { cn } from "@workspace/ui/lib/utils";

import { mayBuild, useClass } from "~/lib/class/store";

type Hint = [keys: string, does: string];

function hintsFor(s: {
  dragging: boolean;
  picked: boolean;
  tool: string;
  canBoard: boolean;
  driving: boolean;
  staff: boolean;
}): Hint[] {
  if (s.driving) {
    return [
      ["W A S D", "drive"],
      ["Let go", "slow down"],
    ];
  }
  if (s.dragging) {
    return [
      ["Let go", "on a road to put it down"],
      ["Esc", "cancel"],
    ];
  }
  if (s.picked && s.canBoard) {
    return [
      ["Drag", "move"],
      ["[ ]", "turn"],
      ["Right-click", "send it"],
      ["Del", "take off"],
      ["Esc", "let go"],
    ];
  }
  if (s.tool === "pointer") {
    return [
      ["Hold", "laser"],
      ["Tap", "ping"],
      ["/", "say it"],
      ["Esc", "back to Move"],
    ];
  }
  if (s.tool !== "move") {
    return [
      ["Drag", s.tool === "erase" ? "rub out" : "draw"],
      ["Right-drag", "pan"],
      ["Esc", "back to Move"],
    ];
  }
  if (s.canBoard && s.staff) {
    return [
      ["Drag from Build", "add"],
      ["Drag", "move or box-pick"],
      ["L", "pointer"],
      ["/", "say it at your pointer"],
    ];
  }
  if (s.canBoard) {
    return [
      ["Drag from Build", "add"],
      ["Drag", "move or box-pick"],
      ["Right-drag", "pan"],
      ["Wheel", "zoom"],
    ];
  }
  return [
    ["Drag", "look round"],
    ["F", "follow the instructor"],
    ["Click", "what a piece is"],
  ];
}

export function KeyHints({
  staff,
  className,
}: {
  staff: boolean;
  className?: string;
}) {
  const dragging = useClass((s) => s.dragging !== null);
  const picked = useClass((s) => Boolean(s.selected || s.group.length));
  const tool = useClass((s) => s.tool);
  const canBoard = useClass((s) => mayBuild(staff, s.room.people[s.me]?.perms));
  const driving = useClass(
    (s) => s.room.control.holder === s.me || (staff && s.hostDriving),
  );
  const hints = hintsFor({
    dragging,
    picked,
    tool,
    canBoard,
    driving,
    staff,
  });
  return (
    <p
      aria-live="polite"
      className={cn(
        "pointer-events-none flex flex-wrap items-center gap-x-3 gap-y-1 rounded-[4px] bg-[#0d0f13]/75 px-2.5 py-1.5 text-xs text-ink-2 ring-1 ring-white/10 backdrop-blur",
        className,
      )}
    >
      {hints.map(([keys, does]) => (
        <span
          key={keys}
          className="flex items-center gap-1.5 whitespace-nowrap"
        >
          <kbd className="rounded-[3px] border border-white/15 bg-white/[0.06] px-1.5 py-px font-sans text-[11px] font-semibold text-ink">
            {keys}
          </kbd>
          {does}
        </span>
      ))}
    </p>
  );
}
