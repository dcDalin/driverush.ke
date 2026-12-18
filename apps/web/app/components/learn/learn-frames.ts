/**
 * The course map's card frames and words, shared by the cards and their
 * skeletons (`learn-skeleton.tsx`) so the two cannot drift apart: a
 * skeleton is drawn the size of what replaces it (owner, 2026-12-05).
 */

/** The pass card's frame (`pass-status-card.tsx`); its look adds colours. */
export const PASS_SHELL =
  "relative grid gap-3 rounded-3xl border p-4 text-left shadow-[0_3px_0_0_var(--color-paper-lip)] sm:p-5";

/** The readiness card's frame (`readiness-overview.tsx`). */
export const READINESS_CARD =
  "grid gap-5 rounded-3xl border border-line bg-surface p-5 text-left shadow-[0_3px_0_0_var(--color-paper-lip)] sm:p-6";

/** The three parts the test asks about, in the readiness card's order. */
export const PART_NAMES = {
  board: "Model Town Board",
  signs: "Road signs",
  theory: "Driving theory",
} as const;

/** The readiness card's eyebrow. */
export const READINESS_EYEBROW = "Ready for your NTSA test?";
