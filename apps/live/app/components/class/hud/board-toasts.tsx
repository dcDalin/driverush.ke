/**
 * The board's alerts (docs/live/game-ui.md, rule 11): short lines at the
 * board's top left, an edge in the colour of what happened, gone after a
 * few seconds and never over the middle. Mounted by the game frame, which
 * takes the class's alerts while it is on screen (`claimAlerts`).
 */
import { useEffect } from "react";
import { Toaster } from "sonner";

import { BOARD_TOASTS, claimAlerts } from "~/lib/class/notify";

export function BoardToasts() {
  useEffect(() => claimAlerts(), []);
  return (
    <Toaster
      id={BOARD_TOASTS}
      position="top-left"
      // Under the top bar and the lesson's step, at the board's corner.
      offset={{ top: 96, left: 12 }}
      visibleToasts={4}
      expand
      gap={6}
      duration={5000}
      toastOptions={{
        unstyled: true,
        classNames: {
          toast:
            "dark flex w-[300px] items-start gap-2 rounded-[4px] border-l-[3px] border-route-cyan bg-[#0d0f13]/90 px-2.5 py-2 text-ink shadow-lg ring-1 ring-white/10 backdrop-blur",
          success: "border-kenya-green",
          error: "border-rush",
          icon: "mt-px shrink-0 text-ink-2 [&_svg]:size-4",
          title: "text-[13px] leading-snug font-semibold",
          description: "mt-0.5 text-xs leading-snug text-ink-3",
          actionButton:
            "ml-auto shrink-0 cursor-pointer self-center rounded-[3px] bg-route-cyan/15 px-2 py-1 text-xs font-semibold text-route-cyan hover:bg-route-cyan/25",
          cancelButton:
            "shrink-0 cursor-pointer self-center px-1 text-xs text-ink-3",
        },
      }}
    />
  );
}
