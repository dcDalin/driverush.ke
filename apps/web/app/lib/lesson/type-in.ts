/**
 * The rules of a typed answer (`<TypeIn>`), apart from React so they can be
 * tested: what counts as the same answer, which letters are wrong, and what
 * keyboard a phone should bring up.
 */

/** Longest answer a lesson may ask to be typed (`npm run lessons:check`). */
export const MAX_TYPED = 12;

/** Case, the spaces round it and doubled spaces inside do not count. */
export function normaliseTyped(text: string): string {
  return text.trim().replace(/\s+/g, " ").toLowerCase();
}

/** The answer and its `also` (comma separated), each as typed answers are compared. */
export function acceptedAnswers(answer: string, also?: string): string[] {
  const all = [answer, ...(also ? also.split(",") : [])].map(normaliseTyped);
  return [...new Set(all.filter((a) => a.length > 0))];
}

export function typedRight(
  typed: string,
  answer: string,
  also?: string,
): boolean {
  return acceptedAnswers(answer, also).includes(normaliseTyped(typed));
}

/** Each typed letter against the answer's letter in its place. */
export function letterMarks(
  typed: string,
  answer: string,
): ("right" | "wrong")[] {
  const want = normaliseTyped(answer);
  const got = typed.toLowerCase();
  return [...got].map((ch, i) => (want[i] === ch ? "right" : "wrong"));
}

/** A box not typed in yet, inside a typed answer. */
export const GAP = "\u0000";

/**
 * The letters already right, by their place: any try that had the
 * answer's letter in a place keeps it there (Gonasi locks them), so only
 * the rest is typed again.
 */
export function keptLetters(
  tries: readonly string[],
  answer: string,
): Record<number, string> {
  const want = answer.trim();
  const kept: Record<number, string> = {};
  for (const t of tries) {
    letterMarks(t, want).forEach((mark, i) => {
      if (mark === "right" && want[i] !== undefined) kept[i] = want[i];
    });
  }
  return kept;
}

/**
 * The answer as the boxes show it: the kept letters in their places and
 * what was typed in the boxes between them, in order (`GAP` where a box
 * before a kept letter is still empty).
 */
export function fillBoxes(
  free: string,
  kept: Readonly<Record<number, string>>,
  boxes: number,
): string {
  const out: string[] = [];
  let k = 0;
  for (let i = 0; i < boxes || k < free.length; i += 1) {
    const lock = kept[i];
    if (lock !== undefined) out.push(lock);
    else if (k < free.length) out.push(free[k++]!);
    else out.push(GAP);
  }
  // Nothing typed past the last kept letter: no empty boxes at the end.
  while (out.length > 0 && out.at(-1) === GAP) out.pop();
  return out.join("");
}

/** A number typed: the number pad, with a decimal point when it needs one. */
export function keyboardFor(answer: string): "numeric" | "decimal" | "text" {
  const a = answer.trim();
  if (/^\d+$/.test(a)) return "numeric";
  if (/^\d*[.,]\d+$/.test(a)) return "decimal";
  return "text";
}

/** Too high or too low, when both are numbers; otherwise nothing. */
export function numberHint(typed: string, answer: string): string | null {
  const got = Number(normaliseTyped(typed).replace(",", "."));
  const want = Number(normaliseTyped(answer).replace(",", "."));
  if (!Number.isFinite(got) || !Number.isFinite(want) || typed.trim() === "")
    return null;
  if (got > want) return "too high";
  if (got < want) return "too low";
  return null;
}
