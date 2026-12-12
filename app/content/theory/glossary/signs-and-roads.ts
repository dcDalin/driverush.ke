/**
 * Glossary words added with the lessons of this part of the course
 * (merged into `GLOSSARY` in `../glossary.ts`; the same shape).
 */
import type { GlossaryTerm } from "../glossary";

export const TERMS = {
  junction: {
    term: "Junction",
    short:
      "A place where two or more roads meet: a crossroads, a T-junction or a roundabout.",
    more: "The signs, lights and lines at a junction tell you who goes first.",
  },
  "dead-lights": {
    term: "Dead traffic lights",
    short:
      "Traffic lights that show nothing, often in a power cut. Nobody has a green.",
    more: "Stop at the junction, and go only once you know everyone else turning or coming has stopped: vehicles, bicycles and people on foot.",
  },
  "yellow-kerb": {
    term: "Yellow kerb line",
    short:
      "A continuous yellow line along the edge of the road: no parking and no waiting.",
    more: "You may stop beside it only while traffic holds you, to let someone get in or out, or to load or unload.",
    source: "Traffic Signs Rules, r. 19",
  },
  "warning-sign": {
    term: "Warning sign",
    short:
      "A triangle with a red rim, point up: a danger is ahead that you may not see yet.",
    more: "Slow down when you pass the sign, not when you see the danger.",
    art: { sign: "cattle-crossing-ahead" },
    source: "Traffic Signs Rules, Sch., Class B",
  },
  "regulatory-sign": {
    term: "Regulatory sign",
    short: "A sign that gives an order, most often a circle. You must obey it.",
    more: "A red ring forbids something; a blue circle tells you what you must do. Breaking either is an offence.",
    art: { sign: "no-entry" },
    source: "Traffic Signs Rules, r. 24",
  },
  "information-sign": {
    term: "Information sign",
    short:
      "A rectangle that tells you where roads go or what is ahead. It informs; it does not order.",
    more: "Use it to choose your way early, so you are in the right place before the turn. Green ones name trunk roads, white ones other roads, blue ones services and places.",
    art: { sign: "route-confirmatory-sign-1-15" },
  },
  "red-ring": {
    term: "Red ring",
    short:
      "A circle with a red ring forbids something: no entry, no U-turn, no faster than the number.",
    more: "Everything it does not name stays allowed.",
    art: { sign: "no-u-turn" },
    source: "Traffic Signs Rules, Sch., Class A",
  },
  "blue-circle": {
    term: "Blue circle",
    short:
      "A blue circle orders you to do one thing: go straight on, turn right, pass on the left.",
    more: "It is an order, not advice. Breaking it is an offence, as with a red ring.",
    art: { sign: "vehicles-travel-straight" },
    source: "Traffic Signs Rules, r. 24",
  },
  "end-of-restriction": {
    term: "Black stripes across a sign",
    short: "The order on that sign ends here, such as a speed limit.",
    more: "Only that sign's order ends. The general limits for the road still apply.",
    art: { sign: "end-of-speed-limit" },
    source: "Traffic Signs Rules, Sch., P30",
  },
  "traffic-island": {
    term: "Traffic island",
    short:
      "A raised patch in the middle of the road that splits the traffic, often with a sign on it.",
  },
  "no-through-road": {
    term: "No through road",
    short:
      "A road with no way out at its far end: you turn round and come back.",
    more: "You may drive in. It is only that there is no way on.",
    art: { sign: "no-through-road" },
  },
  "direction-sign": {
    term: "Advance direction sign",
    short:
      "A sign before a junction or roundabout that draws it, with where each road leads.",
    more: "Read it early and pick your lane before you get there. Green names a trunk road; white, a smaller one.",
    art: { sign: "advance-direction-sign-for-roundabout-junction" },
  },
  "route-confirmatory-sign": {
    term: "Route confirmatory sign",
    short:
      "A sign after a junction listing the towns ahead on this road, with the distance to each.",
    more: "It tells you that you took the right road, and how far you still have to go.",
    art: { sign: "route-confirmatory-sign-1-15" },
  },
  "chevron-board": {
    term: "Chevron board",
    short:
      "Yellow and black arrows on the outside of a very sharp bend, pointing the way the road turns.",
    more: "Slow down before it: the bend is sharper than it looks, above all at night.",
    art: {
      sign: "arrow-marking-for-an-extremely-dangerous-change-of-direction",
    },
  },
  plate: {
    term: "Plate under a sign",
    short:
      "A small rectangle under a sign that says when, how far or for whom its order applies.",
    more: "It is part of the order: inside its hours or its distance, obey the order in full.",
    art: { sign: "additional-panel-extra-detail" },
  },
  "officer-in-uniform": {
    term: "Police officer in uniform",
    short:
      "An officer directing traffic. His signals come before the traffic lights.",
    more: "A green light lets you go only if he does not stop you, and you must obey his directions.",
    source: "Traffic Signs Rules, r. 11(c); Traffic Act, s. 52(1)(a)",
  },
  "reversing-lights": {
    term: "Reversing lights",
    short: "White lamps at the back of a vehicle: it is about to reverse.",
    more: "Red lamps at the back that glow brighter mean it is braking.",
  },
} as const satisfies Record<string, GlossaryTerm>;
