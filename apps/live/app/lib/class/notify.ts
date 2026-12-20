/**
 * The class's alerts (docs/live/game-ui.md, rule 11). In the game frame
 * they are short lines at the board's top left (its own toaster,
 * `BOARD_TOASTS`); elsewhere they are the site's toasts. The class calls
 * `toast` from here, never from sonner, so the frame can take them.
 */
import { type ExternalToast, toast as sonner } from "sonner";

/** The board's own toaster, mounted by the game frame. */
export const BOARD_TOASTS = "board";

let frames = 0;

/** The game frame is on screen: alerts go to the board's corner. */
export function claimAlerts(): () => void {
  frames += 1;
  return () => {
    frames -= 1;
  };
}

type Message = Parameters<typeof sonner>[0];

const where = (options?: ExternalToast): ExternalToast | undefined =>
  frames > 0 ? { ...options, toasterId: BOARD_TOASTS } : options;

export const toast = Object.assign(
  (message: Message, options?: ExternalToast) =>
    sonner(message, where(options)),
  {
    success: (message: Message, options?: ExternalToast) =>
      sonner.success(message, where(options)),
    error: (message: Message, options?: ExternalToast) =>
      sonner.error(message, where(options)),
  },
);
