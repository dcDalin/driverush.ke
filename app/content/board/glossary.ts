/**
 * The board course's own words (owner, 2026-12-04: the board lessons play
 * as theory's do, words a tap away included). Merged into `GLOSSARY`
 * (`app/content/theory/glossary.ts`), the same shape, so `<Term id>` works
 * in either course. A word's picture is the real 3D table on that part
 * (`art: { board }`, a `features.ts` id, photographed by
 * `npm run board:stills`), never a flat drawing.
 *
 * The meanings are the board trainer's (`features.ts`, `board-rules.ts`),
 * said short.
 */
import type { GlossaryTerm } from "../theory/glossary";

export const TERMS = {
  "lane-options": {
    term: "Lane options",
    short:
      "What each lane may do at the roundabout: which ways out, at what angle, and the lane you leave in.",
    more: "Choose your lane where the lines are broken. By the continuous lines it is too late to change.",
    art: { board: "lane-arrows" },
  },
  "minus-one-rule": {
    term: "Minus 1 rule",
    short:
      "From lane 3 or 4 of the four-lane road onto the three-lane road, you leave one lane further out: 3 into 2, 4 into 3.",
    more: "Everywhere else you keep your lane to leave. Change lanes only further on, where the lines are broken.",
  },
  "q-turn": {
    term: "Q-turn (270°)",
    short:
      "Turning left the long way, from the innermost lane: past the left exit once, round the island, then off at it the second time.",
    more: "Only the innermost lane may make it, and only once round. A car never goes round twice.",
    art: { board: "island" },
  },
  "give-way-line": {
    term: "Give way line",
    short:
      "A broken white line across your side of the road. Slow down, stop if you need to, and go only when it is safe.",
    more: "On the board there is one where the street meets the dual carriageway, and one at each end of the parking aisle.",
    art: { board: "give-way-line" },
  },
  "double-yellow-line": {
    term: "Double yellow line",
    short:
      "Two yellow lines down the middle of the three-lane road. Stay on your side: never cross them to turn or overtake.",
    art: { board: "three-lane-road" },
  },
  "u-turn-gap": {
    term: "Gap in the central reserve",
    short:
      "A break in the reserve, for leaving the main road or a U-turn onto the other side.",
    more: "Be in the lane beside the reserve before the gap, and give way to traffic on the side you are joining.",
    art: { board: "u-turn-gap" },
  },
  "three-lane-road": {
    term: "Three-lane road",
    short:
      "The road across the board: three lanes each way, a double yellow line between them.",
    more: "Its lanes at the roundabout are 2.1.5: lane 3 also does the work of a fourth lane.",
    art: { board: "three-lane-road" },
  },
  "two-way-road": {
    term: "Two-way road",
    short:
      "One lane each way with a yellow line between. Continuous: no overtaking. Broken: you may, when it is clear.",
    more: "You join it at a stop line: stop every time, look right, left and right again.",
    art: { board: "two-way-road" },
  },
  "parking-aisle": {
    term: "Parking aisle",
    short:
      "The road through the angle parking: two-way, with a give way line at each end.",
    more: "Drive slowly. A car may pull out of a bay on either side.",
    art: { board: "parking-aisle" },
  },
  "shortest-route": {
    term: "Shortest route",
    short:
      "The correct route with the least driving to the green box. Shortest always means the shortest correct one.",
    more: "A longer correct way still passes, a star down. A way that breaks a rule never passes, however short.",
  },
  "longest-route": {
    term: "Longest route",
    short:
      "A correct route the long way round: when the examiner asks for it, or when the short way is blocked.",
    more: "It keeps every lane and roundabout rule too. Often it means a U-turn at a gap, or the Q-turn.",
  },
  "last-resort": {
    term: "Last resort (parking)",
    short:
      "The parking zones are not roads. A route goes through them only when no other way is open.",
    more: "Through the parking while a road is open is wrong, even if it is shorter.",
    art: { board: "angle-parking" },
  },
  "green-box": {
    term: "Green box",
    short:
      "Where the examiner wants you to stop. Stop with the whole car inside it: that is the end of the drive.",
    more: "Drive past it and the drive does not count. Ease off early as you reach it.",
  },
} as const satisfies Record<string, GlossaryTerm>;
