/**
 * What the idle nudge (`idle-nudge.tsx`) pulses: in a lesson, the active
 * block's waiting scene, its button once pressable, or every choice still
 * open; in the board game, the same from its cards and sheets.
 */
function onScreen(el: Element): boolean {
  const r = el.getBoundingClientRect();
  return (
    r.width > 0 &&
    r.height > 0 &&
    r.bottom > 0 &&
    r.top < window.innerHeight &&
    r.right > 0 &&
    r.left < window.innerWidth
  );
}

const usable = (el: Element | null | undefined): el is HTMLElement =>
  !!el &&
  el instanceof HTMLElement &&
  !el.closest("[inert]") &&
  !(el as HTMLButtonElement).disabled &&
  onScreen(el);

/** What to nudge now (see the list above), or nothing. */
export function nudgeTargets(root: ParentNode = document): HTMLElement[] {
  const block = root.querySelector('[data-block][data-status="active"]');
  if (!block) return [];
  const out: HTMLElement[] = [];
  const cue = block.querySelector(".scene-frame[data-waiting] .scene-cue");
  if (usable(cue)) out.push(cue);
  // The button to press: in the block's own strip, or the step bar's.
  const primary = [
    ...block.querySelectorAll("[data-primary][data-nudge]"),
    ...root.querySelectorAll(".step-bar [data-primary][data-nudge]"),
  ].find(usable);
  if (primary) out.push(primary);
  if (out.length) return out;
  // Every choice still open, never just one: a single one would read as
  // the answer.
  return [
    ...block.querySelectorAll('[data-answer="idle"], [data-nudge-target]'),
  ].filter(usable);
}

/**
 * What to nudge in the board game (`[data-board-game]`): the button that
 * moves on once it can be pressed, else every choice still open, together.
 */
export function boardNudgeTargets(root: ParentNode = document): HTMLElement[] {
  const game = root.querySelector("[data-board-game]");
  if (!game) return [];
  const primary = [...game.querySelectorAll("[data-primary][data-nudge]")].find(
    usable,
  );
  if (primary) return [primary];
  return [...game.querySelectorAll("[data-nudge-target]")].filter(usable);
}
