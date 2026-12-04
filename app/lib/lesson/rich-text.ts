/**
 * The lessons' emphasis, as plain rules (owner, 2026-12-04: "highlight
 * keywords … not only in questions but also answers … 'MUST NOT' … a full
 * overhaul"). Applied when a question, an answer or its feedback is drawn
 * (`components/lesson/kit/rich.tsx`), never written into the lessons:
 * a block's revision is the hash of its source, so marking 700 prompts by
 * hand would reset learners' progress on every one.
 *
 *  - `no`: what you must not do ("must not", "never", "don't", "not"),
 *    small capitals with a red underline;
 *  - `stress`: the words that limit ("only", "every", "both", "at least"),
 *    small capitals;
 *  - `num`: a number with its unit ("30 km/h", "4 seconds", "KES 1,200"),
 *    on a plate, never split over two lines;
 *  - `mark`: `**words**` an author marked (in an attribute's text; in MDX
 *    it arrives as `<strong>`), a highlighter stroke.
 *
 * Capitals are for what is asked and answered, and for rules: a
 * question's situation (`caps: false`) keeps only numbers and marks, and
 * what happened ("did not", "does not") is told plainly.
 *
 * Plus the type a printer would set: curly quotes and apostrophes. Words
 * that start with a capital and run into another capital ("Do Not Enter",
 * "No U-turn") are names on signs and stay as written.
 */

export type RichKind = "text" | "no" | "stress" | "num" | "mark";
export type RichPiece = { kind: RichKind; text: string };

const APOS = "['’]";

/** What you must not do. Longest first, so "must not" wins over "not". */
const NEGATIVES = [
  "must not",
  "may not",
  "should not",
  "do not",
  "cannot",
  "can not",
  `can${APOS}t`,
  `don${APOS}t`,
  `mustn${APOS}t`,
  `shouldn${APOS}t`,
  `won${APOS}t`,
  "never",
  "not",
];

/** A "not" that tells what happened, not what to do: left as written. */
const TOLD = [
  "did not",
  "does not",
  "was not",
  "were not",
  "had not",
  "has not",
  "is not",
  "are not",
  `didn${APOS}t`,
  `doesn${APOS}t`,
  `wasn${APOS}t`,
  `isn${APOS}t`,
  `aren${APOS}t`,
];

/** The words that limit what counts. */
const LIMITS = [
  "at least",
  "at most",
  "no more than",
  "only",
  "every",
  "both",
  "none",
  "always",
  "first",
];

/** Not a limit, though it holds one of the words. */
const NOT_LIMITS = /^(first aid|first gear|first-aid)$/i;

const UNITS =
  "km\\/h|kph|km|metres?|meters?|m|cm|mm|seconds?|secs?|s|minutes?|mins?|hours?|hrs?|days?|weeks?|months?|years?|kg|tonnes?|litres?|%|percent|per cent|times";

const NUMBER = `\\d[\\d,]*(?:\\.\\d+)?`;

const PATTERN = new RegExp(
  [
    // KES 1,200, Ksh 50.
    `(?<money>\\b(?:KES|Ksh|KSh)\\s?${NUMBER})`,
    // 30 km/h, 4 seconds, 2.5 m, 60%, 24-hour (a number and a unit).
    `(?<num>\\b${NUMBER}(?:\\s?|-)(?:${UNITS})(?![A-Za-z]))`,
    // What happened, told plainly ("it did not", "it was not").
    `(?<told>\\b(?:${TOLD.join("|")})\\b)`,
    `(?<no>\\b(?:${NEGATIVES.join("|")})\\b)`,
    `(?<stress>\\b(?:${LIMITS.join("|")})\\b(?:\\s+(?:aid|gear))?)`,
  ].join("|"),
  "gi",
);

/** At most this many words set in capitals in one piece of text. */
const MAX_CAPS = 3;

/** Straight quotes to curly ones, as a printer sets them. */
export function curly(text: string): string {
  return text
    .replace(/(^|[\s([{—-])"/g, "$1“")
    .replace(/"/g, "”")
    .replace(/(^|[\s([{—-])'/g, "$1‘")
    .replace(/'/g, "’");
}

/** Whether `match` at `at` is part of a name on a sign ("Do Not Enter"). */
function signName(text: string, at: number, match: string): boolean {
  if (!/^[A-Z]/.test(match)) return false;
  const after = text.slice(at + match.length).match(/^\s+(\S)/);
  return Boolean(after && /[A-Z]/.test(after[1] ?? ""));
}

/**
 * One piece of text as its marked pieces. With `marks`, `**words**` in it
 * are an author's highlights (an attribute's text; MDX has its own).
 */
export function richPieces(
  source: string,
  { marks = false, caps = true }: { marks?: boolean; caps?: boolean } = {},
): RichPiece[] {
  const text = curly(source);
  const out: RichPiece[] = [];
  const parts = marks ? text.split(/\*\*(.+?)\*\*/g) : [text];
  let capsSet = 0;
  parts.forEach((part, i) => {
    if (!part) return;
    if (i % 2 === 1) {
      out.push({ kind: "mark", text: part });
      return;
    }
    let last = 0;
    for (const m of part.matchAll(PATTERN)) {
      const at = m.index ?? 0;
      const word = m[0];
      const g = m.groups ?? {};
      let kind: RichKind | null = null;
      if (g.money || g.num) kind = "num";
      else if (!caps) kind = null;
      else if (g.no && !signName(part, at, word) && capsSet < MAX_CAPS) {
        kind = "no";
      } else if (
        g.stress &&
        !NOT_LIMITS.test(word) &&
        !signName(part, at, word) &&
        capsSet < MAX_CAPS
      ) {
        kind = "stress";
      }
      // "First" limits only as the ask's last word ("what do you do
      // first?"), not "the first car".
      if (
        kind === "stress" &&
        /^first$/i.test(word) &&
        !/^[?.!,]|^$/.test(part.slice(at + word.length, at + word.length + 1))
      ) {
        kind = null;
      }
      if (!kind) continue;
      if (kind !== "num") capsSet += 1;
      if (at > last) out.push({ kind: "text", text: part.slice(last, at) });
      out.push({ kind, text: word });
      last = at + word.length;
    }
    if (last < part.length) out.push({ kind: "text", text: part.slice(last) });
  });
  return merge(out);
}

function merge(pieces: RichPiece[]): RichPiece[] {
  const out: RichPiece[] = [];
  for (const p of pieces) {
    const prev = out[out.length - 1];
    if (prev && prev.kind === "text" && p.kind === "text") prev.text += p.text;
    else out.push({ ...p });
  }
  return out;
}

/** Where a question's ask begins in its last sentence, or -1 (no split). */
const BOUNDARY = /[.!?][”’")]?\s+(?=[A-Z0-9“‘"(])/g;
const ASKS =
  /^(tap|pick|swipe|put|match|sort|choose|drag|order|fill|name|say|which|what|where|when|who|why|how|is|are|do|does|can|should|would|will|true or false)\b/i;

/**
 * Where to split a question into its situation and its ask: the index in
 * `text` where its asking sentences start (the run of questions and
 * "Tap…", "Pick…" at its end: "Allowed, or not? Swipe each one."), if a
 * sentence that sets the scene comes before them. Else -1.
 */
export function askStart(text: string): number {
  const starts = [
    0,
    ...[...text.matchAll(BOUNDARY)].map((m) => (m.index ?? 0) + m[0].length),
  ];
  let at = -1;
  for (let i = starts.length - 1; i >= 1; i -= 1) {
    const from = starts[i]!;
    const to = starts[i + 1] ?? text.length;
    if (!isAsk(text.slice(from, to))) break;
    at = from;
  }
  return at;
}

/** Whether a whole piece of text is an ask on its own. */
export function isAsk(text: string): boolean {
  const t = text.trim();
  return t.endsWith("?") || ASKS.test(t);
}
