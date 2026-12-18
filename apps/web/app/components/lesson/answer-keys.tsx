/**
 * Answers from the keyboard (owner, 2026-12-04): each answer wears its
 * letter (A, B, C…, `lesson-type.css` counts them per block), and on a
 * computer 1 to 9 or A to Z picks that answer of the step in play, as a
 * tap would. Never while typing, in a sheet, or with a modifier held.
 * Enter still presses the main button (`block-runner.tsx`).
 */
import * as React from "react";

function answers(): HTMLButtonElement[] {
  const block = document.querySelector('[data-block][data-status="active"]');
  if (!block) return [];
  return [
    ...block.querySelectorAll<HTMLButtonElement>("button[data-answer]"),
  ].filter((b) => b.getClientRects().length > 0);
}

/** Which answer a key means (0 first), or -1. */
export function answerIndex(key: string): number {
  if (/^[1-9]$/.test(key)) return Number(key) - 1;
  if (/^[a-z]$/i.test(key)) return key.toLowerCase().charCodeAt(0) - 97;
  return -1;
}

export function AnswerKeys({ off = false }: { off?: boolean }) {
  React.useEffect(() => {
    if (off) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.repeat || e.metaKey || e.ctrlKey || e.altKey) return;
      const target = e.target as HTMLElement | null;
      if (
        target?.closest(
          "input, textarea, select, [contenteditable], [role=dialog]",
        )
      ) {
        return;
      }
      const at = answerIndex(e.key);
      if (at < 0) return;
      const button = answers()[at];
      if (!button || button.disabled) return;
      e.preventDefault();
      button.click();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [off]);
  return null;
}
