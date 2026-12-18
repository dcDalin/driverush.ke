/**
 * The board game's touch feel for its buttons (`~/lib/board/touch-feel`),
 * with the board's sound switch read from its store.
 *
 * One listener on the game's overlay (`onBoardClick`) gives every control a
 * tap without each one asking: a button, link, menu item or toggle that is
 * clicked plays what its `data-feel` says (`next`, `retry`, `show`, `done`,
 * `right`, `wrong`), a plain tap without one, and nothing with
 * `data-feel="none"` (an answer judged at once, which sounds its verdict
 * instead). React carries the click up through portals, so sheets and menus
 * opened from the game are heard too.
 */
import type * as React from "react";

import { type BoardFeel, boardFeelWith, feelOf } from "~/lib/board/touch-feel";
import { useBoardStore } from "~/lib/board-store";

export function boardFeel(kind: BoardFeel): void {
  boardFeelWith(kind, useBoardStore.getState().settings.sound);
}

const CONTROL =
  'button, a[href], [role="button"], [role="menuitem"], [role="menuitemradio"], [role="menuitemcheckbox"], [role="radio"], [role="switch"], [role="tab"], [data-feel]';

/** On the overlay's `onClickCapture`: the feel of whatever was clicked. */
export function onBoardClick(event: React.MouseEvent): void {
  const target = event.target;
  if (!(target instanceof Element)) return;
  const control = target.closest(CONTROL);
  if (!control) return;
  if (control.matches(":disabled, [aria-disabled='true']")) return;
  const asked = control.closest("[data-feel]")?.getAttribute("data-feel");
  const kind = feelOf(asked);
  if (kind) boardFeel(kind);
}
