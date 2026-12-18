/**
 * How the board game answers a touch, as the lesson player does
 * (`~/components/lesson/feel.ts`): a sound and a buzz in the same frame as
 * what is seen. A choice tapped ticks; moving on clicks and the next thing
 * arrives with a soft whoosh; a verdict sounds right or wrong.
 *
 * Sound follows the board's switch (`settings.sound`); the buzz does not,
 * since a phone on silent is exactly when a buzz is wanted.
 *
 * Kept free of the board's store, which plays its verdicts through here: the
 * buttons read the switch through `~/components/board/board-feel`.
 */
import { BUZZ, buzz, playSfx, type SfxName, warmSfx } from "~/lib/sounds";

export type BoardFeel =
  /** A choice tapped: a car, a pin, a way, a card back, a menu item. */
  | "tap"
  /** A pass, a pin found, a car home. */
  | "right"
  /** A mistake, a wrong pin. */
  | "wrong"
  /** Try again, Redo. */
  | "retry"
  /** Show me, watch the right way. */
  | "show"
  /** On to the next task, card or level: the click, then its arrival. */
  | "next"
  /** A round or a level finished. */
  | "done";

export const BOARD_SOUND: Record<BoardFeel, SfxName> = {
  tap: "tap",
  right: "correct",
  wrong: "wrong",
  retry: "retry",
  show: "show",
  next: "next",
  done: "complete",
};

export const BOARD_HAPTIC: Record<BoardFeel, number | number[]> = {
  tap: BUZZ.tap,
  right: BUZZ.right,
  wrong: BUZZ.miss,
  retry: BUZZ.tap,
  show: BUZZ.tap,
  next: BUZZ.tap,
  done: BUZZ.done,
};

/** After Continue's click, the next thing's arrival (as the lesson player). */
export const ARRIVAL_MS = 100;
const ARRIVAL_VOLUME = 0.2;

/** Everything the board plays, for warming. */
const BOARD_SFX: readonly SfxName[] = [
  ...new Set([...Object.values(BOARD_SOUND), "whoosh" as const]),
];

export function boardFeelWith(kind: BoardFeel, sound: boolean): void {
  if (sound) {
    playSfx(BOARD_SOUND[kind]);
    if (kind === "next") {
      window.setTimeout(() => playSfx("whoosh", ARRIVAL_VOLUME), ARRIVAL_MS);
    }
  }
  buzz(BOARD_HAPTIC[kind]);
}

/** Fetch and decode the board's sounds ahead, so the first is not late. */
export function warmBoardSounds(): void {
  warmSfx(BOARD_SFX);
}

const KINDS = new Set<string>(Object.keys(BOARD_SOUND));

/**
 * What a tapped control asks for (`data-feel` on it or around it): a feel,
 * nothing (`none`, when what it does makes its own sound), or a plain tap.
 */
export function feelOf(value: string | null | undefined): BoardFeel | null {
  if (value === "none") return null;
  return value && KINDS.has(value) ? (value as BoardFeel) : "tap";
}
