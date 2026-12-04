/**
 * Glossary words added with the lessons of this part of the course
 * (merged into `GLOSSARY` in `../glossary.ts`; the same shape).
 */
import type { GlossaryTerm } from "../glossary";

export const TERMS = {
  // ---- The model town board (chapter 3) ----------------------------------
  "one-way-road": {
    term: "One-way road",
    short:
      "A road where every lane goes the same way. White lines split its lanes.",
    more: "On the board the main road is one-way, with a central reserve beside it. A yellow line down the middle means a two-way road instead.",
    art: { line: "white-broken" },
  },
  "central-reserve": {
    term: "Central reserve",
    short:
      "The strip down the middle of a main road that keeps the two directions apart.",
    more: "On the board, a gap in it is an exit from the main road, or a U-turn.",
    art: { board: "central-reserve" },
    source: "Learner Driver Handbook, p. 10",
  },
  "board-yellow-kerb": {
    term: "Yellow kerb (on the board)",
    short:
      "On the board, the yellow edge of the green field: no overlapping, no parking, no waiting, no stopping.",
    more: "Say all four to the examiner. On a real road the law still lets you stop beside one for traffic, to let someone in or out, or to load.",
    art: { board: "yellow-kerb" },
    source: "Traffic Signs Rules, r. 19",
  },
  "roundabout-island": {
    term: "Roundabout island",
    short:
      "The raised middle of a roundabout. You go round it clockwise, keeping it on your right.",
    more: "The lane beside it is the inside lane: it takes the long ways round.",
    art: { board: "island" },
  },
  "lane-numbers": {
    term: "Lane numbers",
    short:
      "At the board's roundabout, lanes count from the outside in: lane 1 is the left lane, by the kerb.",
    more: "The highest number runs beside the island: lane 4 on a four-lane road, lane 3 on a three-lane road.",
    art: { board: "lane-numbers" },
    source: "Learner Driver Handbook, p. 11",
  },
  "exit-angle": {
    term: "Angle (at the roundabout)",
    short:
      "How far your way out turns from the road you came in on: straight 0°, left or right 90°, back 180°.",
    more: "The two longest ways go once round the island first: then left is 270°, and straight is 360°. 'Lane 4, 270' is lane 4, once round, then left.",
    source: "Learner Driver Handbook, p. 13",
  },
  "lane-code": {
    term: "2.1.2.4 and 2.1.5",
    short:
      "The count of each lane's ways out at the board's roundabout, from lane 1 in.",
    more: "Four lanes: 2, 1, 2, 4. Three lanes: 2, 1, 5, because lane 3 also does lane 4's work. The outside lane takes the near exits, the inside lane the long ways round.",
    source: "Learner Driver Handbook, p. 13",
  },
  "angle-parking": {
    term: "Angle parking",
    short:
      "Bays that slant with the flow: small cars only, in forwards, out in reverse, from the far end.",
    more: "Also called controlled parking. The zone flows one way, with its own entrance and exit.",
    art: { board: "angle-parking" },
    source: "Learner Driver Handbook, p. 12",
  },
  "flush-parking": {
    term: "Flush parking",
    short:
      "Bays in a line along the left of the road: in by reverse, out forwards, from the far end.",
    more: "Also called parallel, or uncontrolled, parking. Any vehicle may use it except tractors and trailers.",
    art: { board: "flush-parking" },
    source: "Learner Driver Handbook, p. 12",
  },
  "correct-route": {
    term: "Correct route",
    short:
      "A route that keeps every lane, angle and roundabout rule. 'Shortest' and 'longest' always mean the correct one.",
    more: "The parking zones are not roads: a route goes through them only when there is no other way.",
    source: "Learner Driver Handbook, p. 12",
  },

  // ---- Junctions and overtaking (chapter 7) -------------------------------
  "junction-centre": {
    term: "Middle of the junction",
    short:
      "The point where the centre lines of the two roads meet. Turning right, you drive round it.",
    more: "Turn before it and you cut the corner, into the half of the side road meant for traffic coming out.",
    source: "Traffic Rules, r. 77",
  },
  "cutting-the-corner": {
    term: "Cutting the corner",
    short:
      "Turning right early, across the corner, so you arrive in the half of the side road meant for traffic coming out.",
    more: "You meet whoever is coming out nose to nose. Go on to the middle of the junction first, then turn.",
  },
  "lane-arrows": {
    term: "Lane arrows",
    short:
      "Arrows painted in a lane show which ways it may go. Where they are, they decide your lane.",
    more: "At a roundabout with arrows, you go only the way your lane's arrow allows, so choose the lane before the line.",
    source: "Traffic Rules, r. 78A(3)(a)",
  },
  "closing-speed": {
    term: "Closing speed",
    short:
      "How fast two vehicles coming towards each other get closer: add their speeds.",
    more: "You at 80 and a car coming at 80 close at 160 km/h, about 44 m every second. That is why overtaking needs so much clear road.",
  },
  "brow-of-a-hill": {
    term: "Brow of a hill",
    short:
      "The top of a rise, where you cannot see what is coming up the other side.",
    more: "Never overtake near one: whatever is coming is hidden until it is on you.",
    source: "Traffic Rules, r. 73(5)",
  },
  "hump-backed-bridge": {
    term: "Hump-backed bridge",
    short:
      "A narrow bridge that rises in the middle and hides the road beyond it.",
    more: "Never overtake on one: you cannot see what is coming over it.",
    source: "Traffic Rules, r. 73(5)",
  },
  "head-restraint": {
    term: "Head restraint",
    short: "The padded part on top of your seat back, just behind your head.",
    more: "When you reverse, turn your head to see past it, as well as using the mirrors.",
  },
  "u-turn": {
    term: "U-turn",
    short: "Turning your car right round to drive back the way you came.",
    more: "Only where you can see well both ways, other drivers can see you, and no sign forbids it.",
  },
  "level-crossing": {
    term: "Level crossing",
    short:
      "Where a road crosses a railway on the flat. Every vehicle gives way to any train on or near it.",
    more: "Some have barriers or flashing red lights; some have neither, and then only your own eyes stop you.",
    art: { sign: "rail-crossing-with-barrier" },
    source: "Traffic Signs Rules, Sch. W34, W35",
  },
} as const satisfies Record<string, GlossaryTerm>;
