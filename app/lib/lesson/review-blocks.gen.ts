// Written by `npm run catalog:build` from supabase/catalog/catalog.json.
// Every theory question a review may ask. Never edit by hand.
import type { ReviewBlock } from "./review";

export const REVIEW_BLOCKS: readonly ReviewBlock[] = [
  {
    "lesson": "stop-or-give-way",
    "block": "must-stop",
    "type": "Choice",
    "weight": 3,
    "hash": "bb2d8c6aeedf",
    "skills": [
      "stop-sign"
    ]
  },
  {
    "lesson": "stop-or-give-way",
    "block": "give-way",
    "type": "JunctionScene",
    "weight": 5,
    "hash": "66135dc2bad7",
    "skills": [
      "give-way-sign"
    ]
  },
  {
    "lesson": "stop-or-give-way",
    "block": "which-sign-swipe",
    "type": "Swipe",
    "weight": 4,
    "hash": "9a388f89cc00",
    "skills": [
      "stop-sign",
      "give-way-sign"
    ]
  },
  {
    "lesson": "stop-or-give-way",
    "block": "looks",
    "type": "Order",
    "weight": 4,
    "hash": "012c23c39fcc",
    "skills": [
      "look-right-left-right"
    ]
  },
  {
    "lesson": "stop-or-give-way",
    "block": "gap",
    "type": "JunctionScene",
    "weight": 5,
    "hash": "6eb53a0386ba",
    "skills": [
      "safe-gap"
    ]
  },
  {
    "lesson": "stop-or-give-way",
    "block": "test-stop",
    "type": "Choice",
    "weight": 3,
    "hash": "0128d86c9c26",
    "skills": [
      "stop-sign",
      "look-right-left-right"
    ]
  },
  {
    "lesson": "red-amber-green",
    "block": "sequence",
    "type": "Order",
    "weight": 4,
    "hash": "b33a525282d7",
    "skills": [
      "light-sequence"
    ]
  },
  {
    "lesson": "red-amber-green",
    "block": "before-green",
    "type": "SetLights",
    "weight": 3,
    "hash": "ef8c26f381f0",
    "skills": [
      "light-sequence",
      "traffic-lights"
    ]
  },
  {
    "lesson": "red-amber-green",
    "block": "amber-far",
    "type": "TrafficLights",
    "weight": 5,
    "hash": "0088ddd3d709",
    "skills": [
      "amber-light"
    ]
  },
  {
    "lesson": "red-amber-green",
    "block": "amber-too-close",
    "type": "TrafficLights",
    "weight": 5,
    "hash": "938b28fef3b4",
    "skills": [
      "amber-too-close"
    ]
  },
  {
    "lesson": "red-amber-green",
    "block": "stop-or-go-swipe",
    "type": "Swipe",
    "weight": 4,
    "hash": "503410699bac",
    "skills": [
      "traffic-lights",
      "amber-too-close"
    ]
  },
  {
    "lesson": "red-amber-green",
    "block": "test-amber",
    "type": "Choice",
    "weight": 3,
    "hash": "dfc259880c26",
    "skills": [
      "amber-light",
      "amber-too-close"
    ]
  },
  {
    "lesson": "lights-are-dead",
    "block": "looks-empty",
    "type": "DeadLights",
    "weight": 5,
    "hash": "e72be7e74144",
    "skills": [
      "dead-lights"
    ]
  },
  {
    "lesson": "lights-are-dead",
    "block": "steps",
    "type": "Order",
    "weight": 4,
    "hash": "9e3791ef6fc4",
    "skills": [
      "dead-lights"
    ]
  },
  {
    "lesson": "lights-are-dead",
    "block": "go",
    "type": "DeadLights",
    "weight": 5,
    "hash": "9261a970556d",
    "skills": [
      "dead-lights"
    ]
  },
  {
    "lesson": "lights-are-dead",
    "block": "wait-or-go-swipe",
    "type": "Swipe",
    "weight": 4,
    "hash": "a253e41b6a07",
    "skills": [
      "dead-lights"
    ]
  },
  {
    "lesson": "lights-are-dead",
    "block": "test-blackout",
    "type": "Choice",
    "weight": 3,
    "hash": "d171e8bfeb2b",
    "skills": [
      "dead-lights"
    ]
  },
  {
    "lesson": "keep-left-and-lines",
    "block": "which-side",
    "type": "Hotspot",
    "weight": 3,
    "hash": "faa95b8a8f13",
    "skills": [
      "keep-left"
    ]
  },
  {
    "lesson": "keep-left-and-lines",
    "block": "keep-left-or-not",
    "type": "Swipe",
    "weight": 4,
    "hash": "e4c972d7c5a8",
    "skills": [
      "keep-left"
    ]
  },
  {
    "lesson": "keep-left-and-lines",
    "block": "pass",
    "type": "OvertakeScene",
    "weight": 5,
    "hash": "d1ccdd73f151",
    "skills": [
      "centre-line",
      "safe-overtake"
    ]
  },
  {
    "lesson": "keep-left-and-lines",
    "block": "pass-or-stay",
    "type": "Sort",
    "weight": 4,
    "hash": "0c88eb9050a4",
    "skills": [
      "centre-line",
      "safe-overtake"
    ]
  },
  {
    "lesson": "keep-left-and-lines",
    "block": "test-line",
    "type": "Choice",
    "weight": 3,
    "hash": "814c8318c0d8",
    "skills": [
      "centre-line"
    ]
  },
  {
    "lesson": "keep-left-and-lines",
    "block": "which-line",
    "type": "Sort",
    "weight": 4,
    "hash": "24cd81601e88",
    "skills": [
      "lane-lines",
      "centre-line"
    ]
  },
  {
    "lesson": "crossings-and-kerbs",
    "block": "at-the-kerb-swipe",
    "type": "Swipe",
    "weight": 4,
    "hash": "e471aafe14dc",
    "skills": [
      "yellow-kerb"
    ]
  },
  {
    "lesson": "crossings-and-kerbs",
    "block": "test-kerb",
    "type": "Choice",
    "weight": 3,
    "hash": "1b0db4297b6f",
    "skills": [
      "yellow-kerb"
    ]
  },
  {
    "lesson": "crossings-and-kerbs",
    "block": "child",
    "type": "CrossingScene",
    "weight": 4,
    "hash": "c006f7513d4b",
    "skills": [
      "pedestrian-crossing"
    ]
  },
  {
    "lesson": "crossings-and-kerbs",
    "block": "queue",
    "type": "Hotspot",
    "weight": 3,
    "hash": "4bf1cf0fa97f",
    "skills": [
      "pedestrian-crossing",
      "keep-left"
    ]
  },
  {
    "lesson": "crossings-and-kerbs",
    "block": "marshal",
    "type": "Choice",
    "weight": 3,
    "hash": "6a1ad45e691a",
    "skills": [
      "pedestrian-crossing"
    ]
  },
  {
    "lesson": "crossings-and-kerbs",
    "block": "say-crossing",
    "type": "ExaminerAsks",
    "weight": 2,
    "hash": "02e57aabdc29",
    "skills": [
      "pedestrian-crossing"
    ]
  },
  {
    "lesson": "crossings-and-kerbs",
    "block": "not-here",
    "type": "Hotspot",
    "weight": 3,
    "hash": "ae024a6e03e4",
    "skills": [
      "yellow-kerb",
      "pedestrian-crossing"
    ]
  },
  {
    "lesson": "road-test-reading-the-road",
    "block": "rt-stop-clear",
    "type": "JunctionScene",
    "weight": 5,
    "hash": "926fdbcd623a",
    "skills": [
      "stop-sign"
    ]
  },
  {
    "lesson": "road-test-reading-the-road",
    "block": "rt-give-way-boda",
    "type": "Choice",
    "weight": 3,
    "hash": "a85fbdde676e",
    "skills": [
      "give-way-sign",
      "safe-gap"
    ]
  },
  {
    "lesson": "road-test-reading-the-road",
    "block": "rt-gap-matatu",
    "type": "Choice",
    "weight": 3,
    "hash": "1db520be33cc",
    "skills": [
      "safe-gap",
      "stop-sign"
    ]
  },
  {
    "lesson": "road-test-reading-the-road",
    "block": "rt-give-way-clear",
    "type": "TrueFalse",
    "weight": 2,
    "hash": "9b20e6586420",
    "skills": [
      "give-way-sign"
    ]
  },
  {
    "lesson": "road-test-reading-the-road",
    "block": "rt-look-right-first",
    "type": "TrueFalse",
    "weight": 2,
    "hash": "3752ed60551d",
    "skills": [
      "look-right-left-right"
    ]
  },
  {
    "lesson": "road-test-reading-the-road",
    "block": "rt-after-green",
    "type": "Choice",
    "weight": 3,
    "hash": "8418fd52665c",
    "skills": [
      "light-sequence"
    ]
  },
  {
    "lesson": "road-test-reading-the-road",
    "block": "rt-red-amber",
    "type": "TrueFalse",
    "weight": 2,
    "hash": "2bc13773ebc9",
    "skills": [
      "traffic-lights",
      "light-sequence"
    ]
  },
  {
    "lesson": "road-test-reading-the-road",
    "block": "rt-amber-close",
    "type": "TrueFalse",
    "weight": 2,
    "hash": "ccc0eb164280",
    "skills": [
      "amber-too-close",
      "amber-light"
    ]
  },
  {
    "lesson": "road-test-reading-the-road",
    "block": "rt-green-crossing",
    "type": "Choice",
    "weight": 3,
    "hash": "47657e8b9c4e",
    "skills": [
      "traffic-lights"
    ]
  },
  {
    "lesson": "road-test-reading-the-road",
    "block": "rt-blocked-green",
    "type": "Choice",
    "weight": 3,
    "hash": "42b803b0f068",
    "skills": [
      "traffic-lights"
    ]
  },
  {
    "lesson": "road-test-reading-the-road",
    "block": "rt-amber-where",
    "type": "FillBlank",
    "weight": 3,
    "hash": "e0534d88590e",
    "skills": [
      "amber-light"
    ]
  },
  {
    "lesson": "road-test-reading-the-road",
    "block": "rt-dead-cyclist",
    "type": "Choice",
    "weight": 3,
    "hash": "367f43fd16eb",
    "skills": [
      "dead-lights"
    ]
  },
  {
    "lesson": "road-test-reading-the-road",
    "block": "rt-dead-biggest",
    "type": "TrueFalse",
    "weight": 2,
    "hash": "9706cf49ed74",
    "skills": [
      "dead-lights"
    ]
  },
  {
    "lesson": "road-test-reading-the-road",
    "block": "rt-dead-officer",
    "type": "Choice",
    "weight": 3,
    "hash": "2f5af146885d",
    "skills": [
      "dead-lights"
    ]
  },
  {
    "lesson": "road-test-reading-the-road",
    "block": "rt-keep-left",
    "type": "TrueFalse",
    "weight": 2,
    "hash": "c49e852bae44",
    "skills": [
      "keep-left"
    ]
  },
  {
    "lesson": "road-test-reading-the-road",
    "block": "rt-keep-left-fill",
    "type": "FillBlank",
    "weight": 3,
    "hash": "bb2413ad179e",
    "skills": [
      "keep-left"
    ]
  },
  {
    "lesson": "road-test-reading-the-road",
    "block": "rt-back-left",
    "type": "Choice",
    "weight": 3,
    "hash": "461f2cf8f7d6",
    "skills": [
      "keep-left",
      "safe-overtake"
    ]
  },
  {
    "lesson": "road-test-reading-the-road",
    "block": "rt-white-stay",
    "type": "Choice",
    "weight": 3,
    "hash": "f4bbbc63aa43",
    "skills": [
      "lane-lines"
    ]
  },
  {
    "lesson": "road-test-reading-the-road",
    "block": "rt-broken-oncoming",
    "type": "OvertakeScene",
    "weight": 5,
    "hash": "ea50078458c2",
    "skills": [
      "safe-overtake",
      "centre-line"
    ]
  },
  {
    "lesson": "road-test-reading-the-road",
    "block": "rt-drop-off",
    "type": "Hotspot",
    "weight": 3,
    "hash": "b0b7220aab84",
    "skills": [
      "yellow-kerb",
      "pedestrian-crossing"
    ]
  },
  {
    "lesson": "road-test-reading-the-road",
    "block": "rt-crossing-waiting",
    "type": "Choice",
    "weight": 3,
    "hash": "cfc45d9233b3",
    "skills": [
      "pedestrian-crossing"
    ]
  },
  {
    "lesson": "sign-shapes",
    "block": "shape-job",
    "type": "Sort",
    "weight": 4,
    "hash": "074debe8e5ac",
    "skills": [
      "sign-shapes"
    ]
  },
  {
    "lesson": "sign-shapes",
    "block": "which-warns",
    "type": "Choice",
    "weight": 3,
    "hash": "5e9cf0d8699f",
    "skills": [
      "sign-shapes"
    ]
  },
  {
    "lesson": "sign-shapes",
    "block": "circle-is-order",
    "type": "Choice",
    "weight": 3,
    "hash": "55efadb1933a",
    "skills": [
      "sign-shapes",
      "regulatory-signs"
    ]
  },
  {
    "lesson": "sign-shapes",
    "block": "triangle-exception",
    "type": "TrueFalse",
    "weight": 2,
    "hash": "661aa0ff6d7d",
    "skills": [
      "sign-shapes",
      "give-way-sign"
    ]
  },
  {
    "lesson": "sign-shapes",
    "block": "stop-sides-type",
    "type": "TypeIn",
    "weight": 3,
    "hash": "43572c159f4e",
    "skills": [
      "stop-sign",
      "sign-shapes"
    ]
  },
  {
    "lesson": "sign-shapes",
    "block": "test-triangle",
    "type": "Choice",
    "weight": 3,
    "hash": "87f81fb0fbde",
    "skills": [
      "sign-shapes"
    ]
  },
  {
    "lesson": "must-and-must-not",
    "block": "must-or-not-swipe",
    "type": "Swipe",
    "weight": 4,
    "hash": "0c5cc765b93d",
    "skills": [
      "mandatory-vs-prohibitory"
    ]
  },
  {
    "lesson": "must-and-must-not",
    "block": "pass-left",
    "type": "Choice",
    "weight": 3,
    "hash": "204c935146b6",
    "skills": [
      "mandatory-vs-prohibitory",
      "regulatory-signs"
    ]
  },
  {
    "lesson": "must-and-must-not",
    "block": "road-closed",
    "type": "Choice",
    "weight": 3,
    "hash": "3bf7392b480d",
    "skills": [
      "regulatory-signs",
      "mandatory-vs-prohibitory"
    ]
  },
  {
    "lesson": "must-and-must-not",
    "block": "foot-path",
    "type": "Choice",
    "weight": 3,
    "hash": "5b179b3ae001",
    "skills": [
      "mandatory-vs-prohibitory",
      "regulatory-signs"
    ]
  },
  {
    "lesson": "must-and-must-not",
    "block": "blue-is-advice",
    "type": "TrueFalse",
    "weight": 2,
    "hash": "6d6f52c98b03",
    "skills": [
      "mandatory-vs-prohibitory",
      "regulatory-signs"
    ]
  },
  {
    "lesson": "must-and-must-not",
    "block": "end-of-limit",
    "type": "Choice",
    "weight": 3,
    "hash": "91cf225bcb6c",
    "skills": [
      "regulatory-signs"
    ]
  },
  {
    "lesson": "warning-signs",
    "block": "wait-to-see",
    "type": "TrueFalse",
    "weight": 2,
    "hash": "79b35ad110a3",
    "skills": [
      "act-early"
    ]
  },
  {
    "lesson": "warning-signs",
    "block": "what-it-warns",
    "type": "Match",
    "weight": 4,
    "hash": "1cdd55ba3ffe",
    "skills": [
      "warning-signs"
    ]
  },
  {
    "lesson": "warning-signs",
    "block": "tap-cattle",
    "type": "HazardTap",
    "weight": 5,
    "hash": "7821e4d56e92",
    "skills": [
      "act-early",
      "warning-signs"
    ]
  },
  {
    "lesson": "warning-signs",
    "block": "what-to-look-for",
    "type": "Sort",
    "weight": 4,
    "hash": "bbdbbc3b511a",
    "skills": [
      "warning-signs"
    ]
  },
  {
    "lesson": "warning-signs",
    "block": "rail",
    "type": "Choice",
    "weight": 3,
    "hash": "7c35fd0291f0",
    "skills": [
      "warning-signs"
    ]
  },
  {
    "lesson": "warning-signs",
    "block": "test-rocks",
    "type": "Choice",
    "weight": 3,
    "hash": "a62f75dee0ea",
    "skills": [
      "warning-signs",
      "act-early"
    ]
  },
  {
    "lesson": "information-signs",
    "block": "no-through-end",
    "type": "Choice",
    "weight": 3,
    "hash": "165d0b34c82d",
    "skills": [
      "information-signs"
    ]
  },
  {
    "lesson": "information-signs",
    "block": "no-through-right",
    "type": "Choice",
    "weight": 3,
    "hash": "7820a1950324",
    "skills": [
      "information-signs"
    ]
  },
  {
    "lesson": "information-signs",
    "block": "plate-time",
    "type": "Choice",
    "weight": 3,
    "hash": "b68e828364bd",
    "skills": [
      "information-signs",
      "regulatory-signs"
    ]
  },
  {
    "lesson": "information-signs",
    "block": "plate-distance",
    "type": "Choice",
    "weight": 3,
    "hash": "a3643a417bfd",
    "skills": [
      "information-signs"
    ]
  },
  {
    "lesson": "information-signs",
    "block": "choose-or-obey",
    "type": "Swipe",
    "weight": 4,
    "hash": "02720fa25c9c",
    "skills": [
      "information-signs",
      "regulatory-signs"
    ]
  },
  {
    "lesson": "who-wins",
    "block": "green-palm",
    "type": "Choice",
    "weight": 3,
    "hash": "a939e11252b5",
    "skills": [
      "signal-precedence",
      "police-signals"
    ]
  },
  {
    "lesson": "who-wins",
    "block": "line-officer",
    "type": "Choice",
    "weight": 3,
    "hash": "d6b5ba64059f",
    "skills": [
      "signal-precedence",
      "lane-lines"
    ]
  },
  {
    "lesson": "who-wins",
    "block": "whose-signal",
    "type": "Swipe",
    "weight": 4,
    "hash": "60c949905811",
    "skills": [
      "signal-precedence",
      "marshal-signals"
    ]
  },
  {
    "lesson": "who-wins",
    "block": "ambulance",
    "type": "Choice",
    "weight": 3,
    "hash": "ace18d446348",
    "skills": [
      "priority-vehicles"
    ]
  },
  {
    "lesson": "who-wins",
    "block": "motorcade",
    "type": "Choice",
    "weight": 3,
    "hash": "ae16c6c52404",
    "skills": [
      "priority-vehicles",
      "signal-precedence"
    ]
  },
  {
    "lesson": "arms-and-lights",
    "block": "which-way",
    "type": "Sort",
    "weight": 4,
    "hash": "5d293930a248",
    "skills": [
      "hand-signals"
    ]
  },
  {
    "lesson": "arms-and-lights",
    "block": "palm",
    "type": "Choice",
    "weight": 3,
    "hash": "68a0acc7fbf9",
    "skills": [
      "police-signals"
    ]
  },
  {
    "lesson": "arms-and-lights",
    "block": "marshal-ready",
    "type": "Choice",
    "weight": 3,
    "hash": "129a0b4798be",
    "skills": [
      "marshal-signals",
      "pedestrian-crossing"
    ]
  },
  {
    "lesson": "arms-and-lights",
    "block": "what-the-lamps-say",
    "type": "Match",
    "weight": 4,
    "hash": "340eb12fadab",
    "skills": [
      "vehicle-lights"
    ]
  },
  {
    "lesson": "arms-and-lights",
    "block": "indicator",
    "type": "Choice",
    "weight": 3,
    "hash": "167bcde49c86",
    "skills": [
      "vehicle-lights"
    ]
  },
  {
    "lesson": "arms-and-lights",
    "block": "mix-boda",
    "type": "PredictScene",
    "weight": 5,
    "hash": "d7e669c0ed7b",
    "skills": [
      "hand-signals"
    ]
  },
  {
    "lesson": "road-test-signs-and-signals",
    "block": "rt-order-shape",
    "type": "Choice",
    "weight": 3,
    "hash": "97631d9fb9b3",
    "skills": [
      "sign-shapes"
    ]
  },
  {
    "lesson": "road-test-signs-and-signals",
    "block": "rt-rectangle",
    "type": "TrueFalse",
    "weight": 2,
    "hash": "f2665bad98dc",
    "skills": [
      "sign-shapes",
      "information-signs"
    ]
  },
  {
    "lesson": "road-test-signs-and-signals",
    "block": "rt-turn-right",
    "type": "Choice",
    "weight": 3,
    "hash": "25469fb596b4",
    "skills": [
      "mandatory-vs-prohibitory",
      "regulatory-signs"
    ]
  },
  {
    "lesson": "road-test-signs-and-signals",
    "block": "rt-no-overtaking",
    "type": "Choice",
    "weight": 3,
    "hash": "ad3a285edf6f",
    "skills": [
      "regulatory-signs",
      "mandatory-vs-prohibitory"
    ]
  },
  {
    "lesson": "road-test-signs-and-signals",
    "block": "rt-must-sort",
    "type": "Sort",
    "weight": 4,
    "hash": "aed953aa73c5",
    "skills": [
      "mandatory-vs-prohibitory"
    ]
  },
  {
    "lesson": "road-test-signs-and-signals",
    "block": "rt-circles",
    "type": "Match",
    "weight": 4,
    "hash": "a8c007415f77",
    "skills": [
      "regulatory-signs",
      "mandatory-vs-prohibitory"
    ]
  },
  {
    "lesson": "road-test-signs-and-signals",
    "block": "rt-barrier",
    "type": "Choice",
    "weight": 3,
    "hash": "5a24b334dfde",
    "skills": [
      "warning-signs"
    ]
  },
  {
    "lesson": "road-test-signs-and-signals",
    "block": "rt-road-works",
    "type": "Choice",
    "weight": 3,
    "hash": "6d969635cbd2",
    "skills": [
      "warning-signs",
      "act-early"
    ]
  },
  {
    "lesson": "road-test-signs-and-signals",
    "block": "rt-zebra-sign",
    "type": "PredictScene",
    "weight": 5,
    "hash": "53b955b22133",
    "skills": [
      "act-early",
      "warning-signs"
    ]
  },
  {
    "lesson": "road-test-signs-and-signals",
    "block": "rt-tap-school",
    "type": "HazardTap",
    "weight": 5,
    "hash": "0a747ae468ba",
    "skills": [
      "act-early"
    ]
  },
  {
    "lesson": "road-test-signs-and-signals",
    "block": "rt-plate-distance",
    "type": "Choice",
    "weight": 3,
    "hash": "280364a8d3a3",
    "skills": [
      "information-signs",
      "regulatory-signs"
    ]
  },
  {
    "lesson": "road-test-signs-and-signals",
    "block": "rt-officer-green",
    "type": "Choice",
    "weight": 3,
    "hash": "0976e9415a6b",
    "skills": [
      "signal-precedence",
      "police-signals"
    ]
  },
  {
    "lesson": "road-test-signs-and-signals",
    "block": "rt-line-officer",
    "type": "TrueFalse",
    "weight": 2,
    "hash": "8d8e576fac59",
    "skills": [
      "signal-precedence"
    ]
  },
  {
    "lesson": "road-test-signs-and-signals",
    "block": "rt-officer-stop",
    "type": "Choice",
    "weight": 3,
    "hash": "91d1c18b8a58",
    "skills": [
      "signal-precedence",
      "police-signals"
    ]
  },
  {
    "lesson": "road-test-signs-and-signals",
    "block": "rt-arm-straight",
    "type": "Choice",
    "weight": 3,
    "hash": "bf57cd55dc59",
    "skills": [
      "hand-signals"
    ]
  },
  {
    "lesson": "road-test-signs-and-signals",
    "block": "rt-cyclist",
    "type": "Choice",
    "weight": 3,
    "hash": "dfbd3bc7bb3c",
    "skills": [
      "hand-signals"
    ]
  },
  {
    "lesson": "road-test-signs-and-signals",
    "block": "rt-brake-lights",
    "type": "Choice",
    "weight": 3,
    "hash": "d66882b5d100",
    "skills": [
      "vehicle-lights"
    ]
  },
  {
    "lesson": "road-test-signs-and-signals",
    "block": "rt-ambulance",
    "type": "Choice",
    "weight": 3,
    "hash": "62698d470380",
    "skills": [
      "priority-vehicles"
    ]
  },
  {
    "lesson": "road-test-signs-and-signals",
    "block": "rt-marshal-stop",
    "type": "Choice",
    "weight": 3,
    "hash": "07f1bb0b3c11",
    "skills": [
      "marshal-signals"
    ]
  },
  {
    "lesson": "board-features",
    "block": "one-or-two",
    "type": "Swipe",
    "weight": 4,
    "hash": "663e3f758ec8",
    "skills": [
      "one-way-two-way"
    ]
  },
  {
    "lesson": "board-features",
    "block": "reserve-gap",
    "type": "Choice",
    "weight": 3,
    "hash": "ad6a376d6e5a",
    "skills": [
      "board-features"
    ]
  },
  {
    "lesson": "board-features",
    "block": "kerb-name",
    "type": "FillBlank",
    "weight": 3,
    "hash": "6f08a42d6870",
    "skills": [
      "board-features",
      "yellow-kerb"
    ]
  },
  {
    "lesson": "board-features",
    "block": "kerb-answer",
    "type": "Choice",
    "weight": 3,
    "hash": "b5b0d6a40728",
    "skills": [
      "yellow-kerb",
      "board-features"
    ]
  },
  {
    "lesson": "board-features",
    "block": "parking-types",
    "type": "Choice",
    "weight": 3,
    "hash": "2ce1e23476ec",
    "skills": [
      "board-features"
    ]
  },
  {
    "lesson": "board-features",
    "block": "test-feature-pick",
    "type": "Choice",
    "weight": 3,
    "hash": "100998bef34f",
    "skills": [
      "board-features"
    ]
  },
  {
    "lesson": "lanes-and-angles",
    "block": "beside-island",
    "type": "Choice",
    "weight": 3,
    "hash": "f32c2bced683",
    "skills": [
      "roundabout-lanes"
    ]
  },
  {
    "lesson": "lanes-and-angles",
    "block": "keep-left-round",
    "type": "Swipe",
    "weight": 4,
    "hash": "4e7067da8e61",
    "skills": [
      "roundabout-lanes",
      "keep-left"
    ]
  },
  {
    "lesson": "lanes-and-angles",
    "block": "lane-angle-way",
    "type": "Match",
    "weight": 4,
    "hash": "472d0bcf1d7c",
    "skills": [
      "exit-angles",
      "roundabout-lanes"
    ]
  },
  {
    "lesson": "lanes-and-angles",
    "block": "full-circle",
    "type": "TypeIn",
    "weight": 3,
    "hash": "6e053cc46707",
    "skills": [
      "exit-angles"
    ]
  },
  {
    "lesson": "lanes-and-angles",
    "block": "no-circle-outer",
    "type": "TrueFalse",
    "weight": 2,
    "hash": "4018c75ce6ba",
    "skills": [
      "roundabout-lanes"
    ]
  },
  {
    "lesson": "lanes-and-angles",
    "block": "test-inner-three",
    "type": "Choice",
    "weight": 3,
    "hash": "18bc03377b00",
    "skills": [
      "roundabout-lanes"
    ]
  },
  {
    "lesson": "four-lane-code",
    "block": "lane-2",
    "type": "BoardLanes",
    "weight": 4,
    "hash": "e8c7b6d4f4df",
    "skills": [
      "four-lane-options"
    ]
  },
  {
    "lesson": "four-lane-code",
    "block": "lane-3",
    "type": "BoardLanes",
    "weight": 4,
    "hash": "1bd225aec140",
    "skills": [
      "four-lane-options"
    ]
  },
  {
    "lesson": "four-lane-code",
    "block": "lane-4",
    "type": "BoardLanes",
    "weight": 4,
    "hash": "aef8d576fb40",
    "skills": [
      "four-lane-options"
    ]
  },
  {
    "lesson": "four-lane-code",
    "block": "code",
    "type": "TypeIn",
    "weight": 3,
    "hash": "91ab0f1c041e",
    "skills": [
      "four-lane-options"
    ]
  },
  {
    "lesson": "four-lane-code",
    "block": "which-lane",
    "type": "Sort",
    "weight": 4,
    "hash": "731472ae6f0e",
    "skills": [
      "four-lane-options"
    ]
  },
  {
    "lesson": "four-lane-code",
    "block": "test-turn-right",
    "type": "Choice",
    "weight": 3,
    "hash": "7adcd50c22d2",
    "skills": [
      "four-lane-options"
    ]
  },
  {
    "lesson": "three-lane-code",
    "block": "lane-1",
    "type": "BoardLanes",
    "weight": 4,
    "hash": "0ff7043a0381",
    "skills": [
      "three-lane-options"
    ]
  },
  {
    "lesson": "three-lane-code",
    "block": "lane-2",
    "type": "BoardLanes",
    "weight": 4,
    "hash": "853fe3ccc275",
    "skills": [
      "three-lane-options"
    ]
  },
  {
    "lesson": "three-lane-code",
    "block": "lane-3",
    "type": "BoardLanes",
    "weight": 4,
    "hash": "e6ae6f9ee3f2",
    "skills": [
      "three-lane-options"
    ]
  },
  {
    "lesson": "three-lane-code",
    "block": "lane-3-sources",
    "type": "Sort",
    "weight": 4,
    "hash": "b8be3d4d91c4",
    "skills": [
      "three-lane-options"
    ]
  },
  {
    "lesson": "three-lane-code",
    "block": "four-or-three",
    "type": "Match",
    "weight": 4,
    "hash": "72ba74abcde9",
    "skills": [
      "three-lane-options",
      "four-lane-options"
    ]
  },
  {
    "lesson": "angle-and-flush",
    "block": "angle-steps",
    "type": "Order",
    "weight": 4,
    "hash": "a91fd8d6df18",
    "skills": [
      "angle-parking"
    ]
  },
  {
    "lesson": "angle-and-flush",
    "block": "first-bay",
    "type": "TrueFalse",
    "weight": 2,
    "hash": "4dfa11cc3e2b",
    "skills": [
      "angle-parking"
    ]
  },
  {
    "lesson": "angle-and-flush",
    "block": "test-angle-who",
    "type": "Swipe",
    "weight": 4,
    "hash": "5e18b100beb9",
    "skills": [
      "angle-parking"
    ]
  },
  {
    "lesson": "angle-and-flush",
    "block": "flush-in",
    "type": "Choice",
    "weight": 3,
    "hash": "f1c538617318",
    "skills": [
      "flush-parking"
    ]
  },
  {
    "lesson": "angle-and-flush",
    "block": "lorry",
    "type": "Choice",
    "weight": 3,
    "hash": "eef10567249b",
    "skills": [
      "flush-parking",
      "angle-parking"
    ]
  },
  {
    "lesson": "angle-and-flush",
    "block": "which-zone",
    "type": "Sort",
    "weight": 4,
    "hash": "fc2a42b3dba2",
    "skills": [
      "angle-parking",
      "flush-parking"
    ]
  },
  {
    "lesson": "shortest-longest",
    "block": "through-parking",
    "type": "Choice",
    "weight": 3,
    "hash": "e75cc8c30f79",
    "skills": [
      "route-rules"
    ]
  },
  {
    "lesson": "shortest-longest",
    "block": "last-resort",
    "type": "Swipe",
    "weight": 4,
    "hash": "c3abed904478",
    "skills": [
      "route-rules"
    ]
  },
  {
    "lesson": "shortest-longest",
    "block": "mistakes",
    "type": "Choice",
    "weight": 3,
    "hash": "cee3b295a400",
    "skills": [
      "roundabout-rules"
    ]
  },
  {
    "lesson": "shortest-longest",
    "block": "rules-aloud",
    "type": "ExaminerAsks",
    "weight": 2,
    "hash": "0cd50ff75028",
    "skills": [
      "roundabout-rules"
    ]
  },
  {
    "lesson": "shortest-longest",
    "block": "test-keep-lane",
    "type": "Choice",
    "weight": 3,
    "hash": "2062ff53318a",
    "skills": [
      "roundabout-rules"
    ]
  },
  {
    "lesson": "road-test-model-town-board",
    "block": "rt-lane-3",
    "type": "BoardLanes",
    "weight": 4,
    "hash": "92294db5e40a",
    "skills": [
      "four-lane-options"
    ]
  },
  {
    "lesson": "road-test-model-town-board",
    "block": "rt-three-lane-3",
    "type": "BoardLanes",
    "weight": 4,
    "hash": "eb0a56b3c572",
    "skills": [
      "three-lane-options"
    ]
  },
  {
    "lesson": "road-test-model-town-board",
    "block": "rt-four-lane-1",
    "type": "BoardLanes",
    "weight": 4,
    "hash": "89cdd1a0b025",
    "skills": [
      "four-lane-options"
    ]
  },
  {
    "lesson": "road-test-model-town-board",
    "block": "rt-back",
    "type": "Choice",
    "weight": 3,
    "hash": "f4bf5c8b3397",
    "skills": [
      "four-lane-options",
      "exit-angles"
    ]
  },
  {
    "lesson": "road-test-model-town-board",
    "block": "rt-system-215",
    "type": "Choice",
    "weight": 3,
    "hash": "90a688606fc0",
    "skills": [
      "three-lane-options"
    ]
  },
  {
    "lesson": "road-test-model-town-board",
    "block": "rt-270-three",
    "type": "Choice",
    "weight": 3,
    "hash": "b2c61eb9fbd5",
    "skills": [
      "three-lane-options"
    ]
  },
  {
    "lesson": "road-test-model-town-board",
    "block": "rt-lane-1-island",
    "type": "TrueFalse",
    "weight": 2,
    "hash": "309106399b13",
    "skills": [
      "roundabout-lanes"
    ]
  },
  {
    "lesson": "road-test-model-town-board",
    "block": "rt-right-angle",
    "type": "FillBlank",
    "weight": 3,
    "hash": "95aad20d2a57",
    "skills": [
      "exit-angles"
    ]
  },
  {
    "lesson": "road-test-model-town-board",
    "block": "rt-four-lane-2",
    "type": "Choice",
    "weight": 3,
    "hash": "5f0b9a7bd0b0",
    "skills": [
      "four-lane-options"
    ]
  },
  {
    "lesson": "road-test-model-town-board",
    "block": "rt-road-kinds",
    "type": "Swipe",
    "weight": 4,
    "hash": "b68f77e3e8ae",
    "skills": [
      "one-way-two-way"
    ]
  },
  {
    "lesson": "road-test-model-town-board",
    "block": "rt-leave-angle",
    "type": "Choice",
    "weight": 3,
    "hash": "c640113a1cac",
    "skills": [
      "angle-parking"
    ]
  },
  {
    "lesson": "road-test-model-town-board",
    "block": "rt-flush-lorry",
    "type": "TrueFalse",
    "weight": 2,
    "hash": "6352fb5f1c83",
    "skills": [
      "flush-parking"
    ]
  },
  {
    "lesson": "road-test-model-town-board",
    "block": "rt-parking-route",
    "type": "Choice",
    "weight": 3,
    "hash": "e0340f15e827",
    "skills": [
      "route-rules"
    ]
  },
  {
    "lesson": "road-test-model-town-board",
    "block": "rt-overtake",
    "type": "Choice",
    "weight": 3,
    "hash": "0251a4f0fb55",
    "skills": [
      "roundabout-rules"
    ]
  },
  {
    "lesson": "road-test-model-town-board",
    "block": "rt-stop-two-way",
    "type": "TrueFalse",
    "weight": 2,
    "hash": "37835a48798e",
    "skills": [
      "board-features",
      "stop-sign"
    ]
  },
  {
    "lesson": "road-test-model-town-board",
    "block": "rt-parking-aloud",
    "type": "Choice",
    "weight": 3,
    "hash": "6c08dae8fb7d",
    "skills": [
      "angle-parking",
      "flush-parking"
    ]
  },
  {
    "lesson": "road-test-model-town-board",
    "block": "rt-one-way-lines",
    "type": "Choice",
    "weight": 3,
    "hash": "9f284005d7b6",
    "skills": [
      "one-way-two-way",
      "lane-lines"
    ]
  },
  {
    "lesson": "road-test-model-town-board",
    "block": "rt-keep-left-two-way",
    "type": "Choice",
    "weight": 3,
    "hash": "8c7b1424589c",
    "skills": [
      "keep-left",
      "one-way-two-way"
    ]
  },
  {
    "lesson": "read-the-road-ahead",
    "block": "clue-or-not",
    "type": "Swipe",
    "weight": 4,
    "hash": "5ddfb3fb9ccf",
    "skills": [
      "predict-hazards"
    ]
  },
  {
    "lesson": "read-the-road-ahead",
    "block": "boda",
    "type": "PredictScene",
    "weight": 5,
    "hash": "0e1e71d9cbaa",
    "skills": [
      "predict-hazards"
    ]
  },
  {
    "lesson": "read-the-road-ahead",
    "block": "one-second",
    "type": "Estimate",
    "weight": 3,
    "hash": "604cae43b459",
    "skills": [
      "predict-hazards"
    ]
  },
  {
    "lesson": "read-the-road-ahead",
    "block": "tap-ball",
    "type": "HazardTap",
    "weight": 5,
    "hash": "b39535dabaf5",
    "skills": [
      "predict-hazards"
    ]
  },
  {
    "lesson": "read-the-road-ahead",
    "block": "test-ball",
    "type": "Choice",
    "weight": 3,
    "hash": "f25f9190b781",
    "skills": [
      "predict-hazards"
    ]
  },
  {
    "lesson": "read-the-road-ahead",
    "block": "eyes",
    "type": "Choice",
    "weight": 3,
    "hash": "36e055c4545a",
    "skills": [
      "scan-ahead"
    ]
  },
  {
    "lesson": "child-behind-the-matatu",
    "block": "where-from",
    "type": "Choice",
    "weight": 3,
    "hash": "09b617564fcc",
    "skills": [
      "hidden-hazards",
      "pedestrians"
    ]
  },
  {
    "lesson": "child-behind-the-matatu",
    "block": "runner",
    "type": "PredictScene",
    "weight": 5,
    "hash": "902fb0b719b2",
    "skills": [
      "pedestrians",
      "predict-hazards"
    ]
  },
  {
    "lesson": "child-behind-the-matatu",
    "block": "tap-child",
    "type": "HazardTap",
    "weight": 5,
    "hash": "b9cac96610aa",
    "skills": [
      "pedestrians",
      "hidden-hazards"
    ]
  },
  {
    "lesson": "child-behind-the-matatu",
    "block": "pass-stage",
    "type": "PredictScene",
    "weight": 5,
    "hash": "fcc646e5ee6b",
    "skills": [
      "hidden-hazards",
      "pedestrians"
    ]
  },
  {
    "lesson": "child-behind-the-matatu",
    "block": "hoot-past",
    "type": "TrueFalse",
    "weight": 2,
    "hash": "5c6f7727f89e",
    "skills": [
      "pedestrians",
      "hidden-hazards"
    ]
  },
  {
    "lesson": "child-behind-the-matatu",
    "block": "test-bus",
    "type": "Choice",
    "weight": 3,
    "hash": "8cb775f32e5a",
    "skills": [
      "hidden-hazards",
      "pedestrians"
    ]
  },
  {
    "lesson": "boda-in-the-gap",
    "block": "where-bodas",
    "type": "Choice",
    "weight": 3,
    "hash": "c130e952284c",
    "skills": [
      "motorcyclists"
    ]
  },
  {
    "lesson": "boda-in-the-gap",
    "block": "tap-boda",
    "type": "HazardTap",
    "weight": 5,
    "hash": "5ac86d6e1e46",
    "skills": [
      "motorcyclists",
      "predict-hazards"
    ]
  },
  {
    "lesson": "boda-in-the-gap",
    "block": "left-turn",
    "type": "Order",
    "weight": 4,
    "hash": "be9edcc489b5",
    "skills": [
      "motorcyclists"
    ]
  },
  {
    "lesson": "boda-in-the-gap",
    "block": "right-turn",
    "type": "PredictScene",
    "weight": 5,
    "hash": "b7554282c5fd",
    "skills": [
      "motorcyclists"
    ]
  },
  {
    "lesson": "boda-in-the-gap",
    "block": "mix-gap",
    "type": "Choice",
    "weight": 3,
    "hash": "e387b19134ee",
    "skills": [
      "safe-gap",
      "motorcyclists"
    ]
  },
  {
    "lesson": "boda-in-the-gap",
    "block": "change-lane",
    "type": "Choice",
    "weight": 3,
    "hash": "409c90acfd9e",
    "skills": [
      "motorcyclists"
    ]
  },
  {
    "lesson": "stops-anywhere",
    "block": "read-the-matatu",
    "type": "Swipe",
    "weight": 4,
    "hash": "bde3c015bccc",
    "skills": [
      "psv-behaviour",
      "predict-hazards"
    ]
  },
  {
    "lesson": "stops-anywhere",
    "block": "tap-pull-out",
    "type": "HazardTap",
    "weight": 5,
    "hash": "f8de63aaaa90",
    "skills": [
      "psv-behaviour",
      "predict-hazards"
    ]
  },
  {
    "lesson": "stops-anywhere",
    "block": "brake",
    "type": "PredictScene",
    "weight": 5,
    "hash": "65271f89d81e",
    "skills": [
      "psv-behaviour"
    ]
  },
  {
    "lesson": "stops-anywhere",
    "block": "mix-lights",
    "type": "TrueFalse",
    "weight": 2,
    "hash": "f0f8edddfaec",
    "skills": [
      "vehicle-lights",
      "psv-behaviour"
    ]
  },
  {
    "lesson": "stops-anywhere",
    "block": "pull-out",
    "type": "PredictScene",
    "weight": 5,
    "hash": "0c238b8fc58e",
    "skills": [
      "psv-behaviour"
    ]
  },
  {
    "lesson": "stops-anywhere",
    "block": "why-gap",
    "type": "Choice",
    "weight": 3,
    "hash": "9b5516ec9a25",
    "skills": [
      "psv-behaviour"
    ]
  },
  {
    "lesson": "doors-animals-potholes",
    "block": "tap-cows",
    "type": "HazardTap",
    "weight": 5,
    "hash": "514af8734846",
    "skills": [
      "other-road-users",
      "predict-hazards"
    ]
  },
  {
    "lesson": "doors-animals-potholes",
    "block": "which-side",
    "type": "Choice",
    "weight": 3,
    "hash": "3bbfbef5a318",
    "skills": [
      "other-road-users"
    ]
  },
  {
    "lesson": "doors-animals-potholes",
    "block": "tap-door",
    "type": "HazardTap",
    "weight": 5,
    "hash": "2c331ea4060b",
    "skills": [
      "other-road-users"
    ]
  },
  {
    "lesson": "doors-animals-potholes",
    "block": "empty-cars",
    "type": "TrueFalse",
    "weight": 2,
    "hash": "81909f93e1f5",
    "skills": [
      "other-road-users"
    ]
  },
  {
    "lesson": "doors-animals-potholes",
    "block": "puddle",
    "type": "Choice",
    "weight": 3,
    "hash": "0cc11c58dbde",
    "skills": [
      "road-surface"
    ]
  },
  {
    "lesson": "doors-animals-potholes",
    "block": "what-to-do",
    "type": "Sort",
    "weight": 4,
    "hash": "586aabf67fc1",
    "skills": [
      "other-road-users",
      "road-surface"
    ]
  },
  {
    "lesson": "commentary-drive",
    "block": "first-commentary",
    "type": "Order",
    "weight": 4,
    "hash": "754e8cec4bf7",
    "skills": [
      "commentary"
    ]
  },
  {
    "lesson": "commentary-drive",
    "block": "which-part",
    "type": "Sort",
    "weight": 4,
    "hash": "2e67b5102694",
    "skills": [
      "commentary"
    ]
  },
  {
    "lesson": "commentary-drive",
    "block": "see-might",
    "type": "Match",
    "weight": 4,
    "hash": "c9bafd259433",
    "skills": [
      "commentary",
      "predict-hazards",
      "hidden-hazards"
    ]
  },
  {
    "lesson": "commentary-drive",
    "block": "tap-centre",
    "type": "HazardTap",
    "weight": 5,
    "hash": "58d17b02be7b",
    "skills": [
      "commentary",
      "motorcyclists"
    ]
  },
  {
    "lesson": "commentary-drive",
    "block": "so-i",
    "type": "Choice",
    "weight": 3,
    "hash": "50043e451554",
    "skills": [
      "commentary"
    ]
  },
  {
    "lesson": "commentary-drive",
    "block": "test-scene",
    "type": "PredictScene",
    "weight": 5,
    "hash": "51c94f1ea681",
    "skills": [
      "pedestrians",
      "hidden-hazards"
    ]
  },
  {
    "lesson": "road-test-what-happens-next",
    "block": "rt-dusk",
    "type": "HazardTap",
    "weight": 5,
    "hash": "8c3b2f680d89",
    "skills": [
      "pedestrians",
      "predict-hazards"
    ]
  },
  {
    "lesson": "road-test-what-happens-next",
    "block": "rt-dusk-child",
    "type": "PredictScene",
    "weight": 5,
    "hash": "6bad753e6f95",
    "skills": [
      "pedestrians",
      "predict-hazards"
    ]
  },
  {
    "lesson": "road-test-what-happens-next",
    "block": "rt-overtaker",
    "type": "HazardTap",
    "weight": 5,
    "hash": "7647114634e5",
    "skills": [
      "predict-hazards"
    ]
  },
  {
    "lesson": "road-test-what-happens-next",
    "block": "rt-wrong-way",
    "type": "HazardTap",
    "weight": 5,
    "hash": "84b106e61f81",
    "skills": [
      "motorcyclists",
      "predict-hazards"
    ]
  },
  {
    "lesson": "road-test-what-happens-next",
    "block": "rt-stage",
    "type": "HazardTap",
    "weight": 5,
    "hash": "5e351d125dd5",
    "skills": [
      "hidden-hazards",
      "pedestrians"
    ]
  },
  {
    "lesson": "road-test-what-happens-next",
    "block": "rt-herd",
    "type": "HazardTap",
    "weight": 5,
    "hash": "0c36a5d0ef36",
    "skills": [
      "other-road-users"
    ]
  },
  {
    "lesson": "road-test-what-happens-next",
    "block": "rt-boda-left",
    "type": "PredictScene",
    "weight": 5,
    "hash": "72876a1029dd",
    "skills": [
      "motorcyclists"
    ]
  },
  {
    "lesson": "road-test-what-happens-next",
    "block": "rt-full",
    "type": "PredictScene",
    "weight": 5,
    "hash": "23988ddee6c2",
    "skills": [
      "psv-behaviour"
    ]
  },
  {
    "lesson": "road-test-what-happens-next",
    "block": "rt-school",
    "type": "Choice",
    "weight": 3,
    "hash": "40bfd4cc3b3d",
    "skills": [
      "pedestrians",
      "hidden-hazards"
    ]
  },
  {
    "lesson": "road-test-what-happens-next",
    "block": "rt-queue",
    "type": "TrueFalse",
    "weight": 2,
    "hash": "8c1f4a69f8f7",
    "skills": [
      "motorcyclists"
    ]
  },
  {
    "lesson": "road-test-what-happens-next",
    "block": "rt-hooted",
    "type": "Choice",
    "weight": 3,
    "hash": "4e01d8e0fd01",
    "skills": [
      "hidden-hazards",
      "psv-behaviour"
    ]
  },
  {
    "lesson": "road-test-what-happens-next",
    "block": "rt-commentary",
    "type": "Order",
    "weight": 4,
    "hash": "d9deee011dab",
    "skills": [
      "commentary"
    ]
  },
  {
    "lesson": "road-test-what-happens-next",
    "block": "rt-puddle",
    "type": "Choice",
    "weight": 3,
    "hash": "0922c55c5638",
    "skills": [
      "road-surface"
    ]
  },
  {
    "lesson": "road-test-what-happens-next",
    "block": "rt-doors",
    "type": "TrueFalse",
    "weight": 2,
    "hash": "c03837595e1c",
    "skills": [
      "other-road-users"
    ]
  },
  {
    "lesson": "road-test-what-happens-next",
    "block": "rt-quiet-road",
    "type": "TrueFalse",
    "weight": 2,
    "hash": "c1adec6b9a00",
    "skills": [
      "scan-ahead"
    ]
  },
  {
    "lesson": "road-test-what-happens-next",
    "block": "rt-special-care-swipe",
    "type": "Swipe",
    "weight": 4,
    "hash": "daf367d54536",
    "skills": [
      "pedestrians",
      "other-road-users"
    ]
  },
  {
    "lesson": "road-test-what-happens-next",
    "block": "rt-cut-in",
    "type": "TrueFalse",
    "weight": 2,
    "hash": "2a92d2d1bd68",
    "skills": [
      "psv-behaviour",
      "keep-left"
    ]
  },
  {
    "lesson": "find-it-without-looking",
    "block": "hand-or-foot",
    "type": "Swipe",
    "weight": 4,
    "hash": "8c1c27c183cd",
    "skills": [
      "controls"
    ]
  },
  {
    "lesson": "find-it-without-looking",
    "block": "clutch",
    "type": "FillBlank",
    "weight": 3,
    "hash": "807bccb0bf55",
    "skills": [
      "controls",
      "six-main-parts"
    ]
  },
  {
    "lesson": "find-it-without-looking",
    "block": "slope",
    "type": "Choice",
    "weight": 3,
    "hash": "aecda117fbbf",
    "skills": [
      "controls",
      "six-main-parts"
    ]
  },
  {
    "lesson": "find-it-without-looking",
    "block": "side-mirror",
    "type": "Choice",
    "weight": 3,
    "hash": "95f16e948561",
    "skills": [
      "controls",
      "six-main-parts"
    ]
  },
  {
    "lesson": "find-it-without-looking",
    "block": "one-job",
    "type": "Match",
    "weight": 4,
    "hash": "bcef7be20fb2",
    "skills": [
      "controls",
      "six-main-parts"
    ]
  },
  {
    "lesson": "find-it-without-looking",
    "block": "control-or-instrument",
    "type": "Sort",
    "weight": 4,
    "hash": "c57fc6e9e348",
    "skills": [
      "controls"
    ]
  },
  {
    "lesson": "find-it-without-looking",
    "block": "test-six",
    "type": "ExaminerAsks",
    "weight": 2,
    "hash": "b0a3e128f294",
    "skills": [
      "six-main-parts",
      "controls"
    ]
  },
  {
    "lesson": "cockpit-drill",
    "block": "seat",
    "type": "Choice",
    "weight": 3,
    "hash": "1e4cb3c563ba",
    "skills": [
      "cockpit-drill"
    ]
  },
  {
    "lesson": "cockpit-drill",
    "block": "drill",
    "type": "Order",
    "weight": 4,
    "hash": "2540eef42502",
    "skills": [
      "cockpit-drill"
    ]
  },
  {
    "lesson": "cockpit-drill",
    "block": "mirror-when",
    "type": "Choice",
    "weight": 3,
    "hash": "e7bab5b2205a",
    "skills": [
      "cockpit-drill"
    ]
  },
  {
    "lesson": "cockpit-drill",
    "block": "short-trip",
    "type": "TrueFalse",
    "weight": 2,
    "hash": "4df67567c110",
    "skills": [
      "cockpit-drill"
    ]
  },
  {
    "lesson": "cockpit-drill",
    "block": "hands",
    "type": "Choice",
    "weight": 3,
    "hash": "a14693e030f3",
    "skills": [
      "hand-position"
    ]
  },
  {
    "lesson": "cockpit-drill",
    "block": "turning",
    "type": "Order",
    "weight": 4,
    "hash": "54b5a23f04aa",
    "skills": [
      "hand-position"
    ]
  },
  {
    "lesson": "warning-lights",
    "block": "hot-or-not",
    "type": "Swipe",
    "weight": 4,
    "hash": "28a4e5c9adb2",
    "skills": [
      "temperature-gauge"
    ]
  },
  {
    "lesson": "warning-lights",
    "block": "split-hose",
    "type": "Choice",
    "weight": 3,
    "hash": "bba7674abcee",
    "skills": [
      "temperature-gauge"
    ]
  },
  {
    "lesson": "warning-lights",
    "block": "needle-high",
    "type": "Order",
    "weight": 4,
    "hash": "931b3c8514f1",
    "skills": [
      "temperature-gauge"
    ]
  },
  {
    "lesson": "warning-lights",
    "block": "brake-light-cause",
    "type": "Choice",
    "weight": 3,
    "hash": "25fb34c26639",
    "skills": [
      "warning-lights"
    ]
  },
  {
    "lesson": "warning-lights",
    "block": "brakes-feel-fine",
    "type": "TrueFalse",
    "weight": 2,
    "hash": "d4121f66ed8a",
    "skills": [
      "warning-lights"
    ]
  },
  {
    "lesson": "warning-lights",
    "block": "which-one",
    "type": "Sort",
    "weight": 4,
    "hash": "26f34278a319",
    "skills": [
      "warning-lights",
      "temperature-gauge"
    ]
  },
  {
    "lesson": "moving-off",
    "block": "start",
    "type": "Order",
    "weight": 4,
    "hash": "07d958ae32c1",
    "skills": [
      "moving-off"
    ]
  },
  {
    "lesson": "moving-off",
    "block": "move-off",
    "type": "Order",
    "weight": 4,
    "hash": "f2ff6d0deef7",
    "skills": [
      "moving-off"
    ]
  },
  {
    "lesson": "moving-off",
    "block": "signal-first",
    "type": "TrueFalse",
    "weight": 2,
    "hash": "c5750fc10c0d",
    "skills": [
      "moving-off"
    ]
  },
  {
    "lesson": "moving-off",
    "block": "pull-away",
    "type": "PredictScene",
    "weight": 5,
    "hash": "6fa30e2dbdf9",
    "skills": [
      "moving-off",
      "safe-gap"
    ]
  },
  {
    "lesson": "moving-off",
    "block": "bite",
    "type": "FillBlank",
    "weight": 3,
    "hash": "1804c02314ea",
    "skills": [
      "biting-point"
    ]
  },
  {
    "lesson": "moving-off",
    "block": "feet",
    "type": "Choice",
    "weight": 3,
    "hash": "8094cd727460",
    "skills": [
      "biting-point"
    ]
  },
  {
    "lesson": "stopping-and-parking",
    "block": "test-slow-first",
    "type": "Choice",
    "weight": 3,
    "hash": "96eaee58c8e5",
    "skills": [
      "stopping"
    ]
  },
  {
    "lesson": "stopping-and-parking",
    "block": "covering",
    "type": "Choice",
    "weight": 3,
    "hash": "c3c5bae43d1d",
    "skills": [
      "kerb-parking"
    ]
  },
  {
    "lesson": "stopping-and-parking",
    "block": "clutch-metres",
    "type": "TypeIn",
    "weight": 3,
    "hash": "d59a9d08008e",
    "skills": [
      "stopping"
    ]
  },
  {
    "lesson": "stopping-and-parking",
    "block": "stop",
    "type": "Order",
    "weight": 4,
    "hash": "1533ce5c3687",
    "skills": [
      "stopping"
    ]
  },
  {
    "lesson": "stopping-and-parking",
    "block": "before-or-after",
    "type": "Swipe",
    "weight": 4,
    "hash": "f22a2184581d",
    "skills": [
      "stopping",
      "kerb-parking"
    ]
  },
  {
    "lesson": "stopping-and-parking",
    "block": "indicator",
    "type": "Choice",
    "weight": 3,
    "hash": "fc7d9df7307f",
    "skills": [
      "kerb-parking"
    ]
  },
  {
    "lesson": "the-right-gear",
    "block": "lower-or-higher",
    "type": "Swipe",
    "weight": 4,
    "hash": "f892d1f47c8c",
    "skills": [
      "gears",
      "gear-hills"
    ]
  },
  {
    "lesson": "the-right-gear",
    "block": "steep-descent",
    "type": "Choice",
    "weight": 3,
    "hash": "6cc15cddb6b7",
    "skills": [
      "gear-hills",
      "warning-signs"
    ]
  },
  {
    "lesson": "the-right-gear",
    "block": "town",
    "type": "Choice",
    "weight": 3,
    "hash": "afbd717baa71",
    "skills": [
      "gears"
    ]
  },
  {
    "lesson": "the-right-gear",
    "block": "move-off-downhill",
    "type": "Choice",
    "weight": 3,
    "hash": "8a09ef137dd9",
    "skills": [
      "gears",
      "gear-hills"
    ]
  },
  {
    "lesson": "the-right-gear",
    "block": "bend",
    "type": "Choice",
    "weight": 3,
    "hash": "ad6d72e8d46e",
    "skills": [
      "gears",
      "act-early"
    ]
  },
  {
    "lesson": "the-right-gear",
    "block": "downhill-stop",
    "type": "TrueFalse",
    "weight": 2,
    "hash": "227572c6ebd5",
    "skills": [
      "gear-hills"
    ]
  },
  {
    "lesson": "road-test-drivers-seat",
    "block": "rt-handbrake",
    "type": "Choice",
    "weight": 3,
    "hash": "dd2db15651aa",
    "skills": [
      "controls",
      "six-main-parts"
    ]
  },
  {
    "lesson": "road-test-drivers-seat",
    "block": "rt-accelerator",
    "type": "Choice",
    "weight": 3,
    "hash": "3afebe44fc3c",
    "skills": [
      "controls",
      "six-main-parts"
    ]
  },
  {
    "lesson": "road-test-drivers-seat",
    "block": "rt-inside-mirror",
    "type": "TrueFalse",
    "weight": 2,
    "hash": "b0da01bcca7a",
    "skills": [
      "controls"
    ]
  },
  {
    "lesson": "road-test-drivers-seat",
    "block": "rt-clutch-accelerator",
    "type": "Choice",
    "weight": 3,
    "hash": "7a71aa0ff563",
    "skills": [
      "six-main-parts"
    ]
  },
  {
    "lesson": "road-test-drivers-seat",
    "block": "rt-drill",
    "type": "Order",
    "weight": 4,
    "hash": "a16a4384d5c2",
    "skills": [
      "cockpit-drill"
    ]
  },
  {
    "lesson": "road-test-drivers-seat",
    "block": "rt-hands",
    "type": "Choice",
    "weight": 3,
    "hash": "176c09e208ce",
    "skills": [
      "hand-position"
    ]
  },
  {
    "lesson": "road-test-drivers-seat",
    "block": "rt-mirror-moving",
    "type": "TrueFalse",
    "weight": 2,
    "hash": "7534db77485e",
    "skills": [
      "cockpit-drill"
    ]
  },
  {
    "lesson": "road-test-drivers-seat",
    "block": "rt-temp-cause",
    "type": "Choice",
    "weight": 3,
    "hash": "8c84284eac0a",
    "skills": [
      "temperature-gauge"
    ]
  },
  {
    "lesson": "road-test-drivers-seat",
    "block": "rt-brake-light",
    "type": "Choice",
    "weight": 3,
    "hash": "b0f6a896f797",
    "skills": [
      "warning-lights"
    ]
  },
  {
    "lesson": "road-test-drivers-seat",
    "block": "rt-neutral-typed",
    "type": "TypeIn",
    "weight": 3,
    "hash": "b2ea400ae65a",
    "skills": [
      "moving-off"
    ]
  },
  {
    "lesson": "road-test-drivers-seat",
    "block": "rt-move-off",
    "type": "Order",
    "weight": 4,
    "hash": "d93cf40036f7",
    "skills": [
      "moving-off",
      "biting-point"
    ]
  },
  {
    "lesson": "road-test-drivers-seat",
    "block": "rt-stop-behind",
    "type": "PredictScene",
    "weight": 5,
    "hash": "ab79db21a6ab",
    "skills": [
      "stopping"
    ]
  },
  {
    "lesson": "road-test-drivers-seat",
    "block": "rt-pull-round",
    "type": "PredictScene",
    "weight": 5,
    "hash": "3ee5963854a4",
    "skills": [
      "moving-off"
    ]
  },
  {
    "lesson": "road-test-drivers-seat",
    "block": "rt-park-clutch",
    "type": "Choice",
    "weight": 3,
    "hash": "9762555bdd77",
    "skills": [
      "stopping",
      "kerb-parking"
    ]
  },
  {
    "lesson": "road-test-drivers-seat",
    "block": "rt-indicator",
    "type": "TrueFalse",
    "weight": 2,
    "hash": "9d5ab384fbfc",
    "skills": [
      "kerb-parking"
    ]
  },
  {
    "lesson": "road-test-drivers-seat",
    "block": "rt-downhill",
    "type": "Choice",
    "weight": 3,
    "hash": "0bf4ee7706a4",
    "skills": [
      "gear-hills"
    ]
  },
  {
    "lesson": "road-test-drivers-seat",
    "block": "rt-bend-brake",
    "type": "Choice",
    "weight": 3,
    "hash": "07bed447af31",
    "skills": [
      "gears"
    ]
  },
  {
    "lesson": "road-test-drivers-seat",
    "block": "rt-first-band",
    "type": "Choice",
    "weight": 3,
    "hash": "2fb9aa757569",
    "skills": [
      "gears"
    ]
  },
  {
    "lesson": "road-test-drivers-seat",
    "block": "rt-both-hands",
    "type": "TrueFalse",
    "weight": 2,
    "hash": "0e3a9a782ba2",
    "skills": [
      "controls",
      "hand-position"
    ]
  },
  {
    "lesson": "road-test-drivers-seat",
    "block": "rt-fan-belt",
    "type": "Choice",
    "weight": 3,
    "hash": "a13e0343e975",
    "skills": [
      "temperature-gauge"
    ]
  },
  {
    "lesson": "road-test-drivers-seat",
    "block": "rt-no-bite",
    "type": "Choice",
    "weight": 3,
    "hash": "c76bd434f5aa",
    "skills": [
      "biting-point"
    ]
  },
  {
    "lesson": "road-test-drivers-seat",
    "block": "rt-slow-traffic",
    "type": "FillBlank",
    "weight": 3,
    "hash": "b65066192168",
    "skills": [
      "gears"
    ]
  },
  {
    "lesson": "road-test-drivers-seat",
    "block": "rt-scan",
    "type": "Choice",
    "weight": 3,
    "hash": "4fcf8d5bb15e",
    "skills": [
      "scan-ahead",
      "temperature-gauge"
    ]
  },
  {
    "lesson": "mirror-signal-manoeuvre",
    "block": "msm-order",
    "type": "Order",
    "weight": 4,
    "hash": "d73db1ddeb60",
    "skills": [
      "msm"
    ]
  },
  {
    "lesson": "mirror-signal-manoeuvre",
    "block": "when-msm",
    "type": "Choice",
    "weight": 3,
    "hash": "665353f8a4f2",
    "skills": [
      "msm"
    ]
  },
  {
    "lesson": "mirror-signal-manoeuvre",
    "block": "delay",
    "type": "TrueFalse",
    "weight": 2,
    "hash": "58ba39c90b7c",
    "skills": [
      "msm"
    ]
  },
  {
    "lesson": "mirror-signal-manoeuvre",
    "block": "turn-msm",
    "type": "PredictScene",
    "weight": 5,
    "hash": "6fcc1f62a7cc",
    "skills": [
      "msm"
    ]
  },
  {
    "lesson": "mirror-signal-manoeuvre",
    "block": "tailgater",
    "type": "Choice",
    "weight": 3,
    "hash": "e373adae343f",
    "skills": [
      "msm"
    ]
  },
  {
    "lesson": "mirror-signal-manoeuvre",
    "block": "fast-behind",
    "type": "Choice",
    "weight": 3,
    "hash": "8d4c1962dfc5",
    "skills": [
      "msm"
    ]
  },
  {
    "lesson": "mirrors-and-blind-spots",
    "block": "centre-or-door",
    "type": "Swipe",
    "weight": 4,
    "hash": "babdbea89f73",
    "skills": [
      "mirrors"
    ]
  },
  {
    "lesson": "mirrors-and-blind-spots",
    "block": "closer",
    "type": "Choice",
    "weight": 3,
    "hash": "3a32c638b449",
    "skills": [
      "mirrors"
    ]
  },
  {
    "lesson": "mirrors-and-blind-spots",
    "block": "which-shows-car",
    "type": "MirrorView",
    "weight": 3,
    "hash": "f477f821ee95",
    "skills": [
      "mirrors"
    ]
  },
  {
    "lesson": "mirrors-and-blind-spots",
    "block": "turn-left",
    "type": "PredictScene",
    "weight": 5,
    "hash": "9063725d3208",
    "skills": [
      "blind-spot",
      "mirrors",
      "motorcyclists"
    ]
  },
  {
    "lesson": "mirrors-and-blind-spots",
    "block": "tap-kerb",
    "type": "HazardTap",
    "weight": 5,
    "hash": "374e8acd1f31",
    "skills": [
      "blind-spot"
    ]
  },
  {
    "lesson": "mirrors-and-blind-spots",
    "block": "boda-beside",
    "type": "MirrorView",
    "weight": 3,
    "hash": "0ab8786803b4",
    "skills": [
      "blind-spot",
      "motorcyclists"
    ]
  },
  {
    "lesson": "signal-timing",
    "block": "timing",
    "type": "Sort",
    "weight": 4,
    "hash": "8d1c260a5c33",
    "skills": [
      "signal-timing"
    ]
  },
  {
    "lesson": "signal-timing",
    "block": "late",
    "type": "TrueFalse",
    "weight": 2,
    "hash": "4339e775de49",
    "skills": [
      "signal-timing"
    ]
  },
  {
    "lesson": "signal-timing",
    "block": "park-after",
    "type": "Choice",
    "weight": 3,
    "hash": "493d9c523afa",
    "skills": [
      "signal-timing"
    ]
  },
  {
    "lesson": "signal-timing",
    "block": "check-again",
    "type": "TypeIn",
    "weight": 3,
    "hash": "ca8cbbbedf75",
    "skills": [
      "msm",
      "signal-timing"
    ]
  },
  {
    "lesson": "signal-timing",
    "block": "hand-signal",
    "type": "Choice",
    "weight": 3,
    "hash": "9296f6a9ef22",
    "skills": [
      "hand-signals",
      "signal-timing"
    ]
  },
  {
    "lesson": "signal-timing",
    "block": "read-signal",
    "type": "PredictScene",
    "weight": 5,
    "hash": "4d05be819867",
    "skills": [
      "signal-timing",
      "vehicle-lights",
      "safe-gap"
    ]
  },
  {
    "lesson": "horn-and-headlights",
    "block": "hoot-or-dont",
    "type": "Swipe",
    "weight": 4,
    "hash": "c44adfb7d6aa",
    "skills": [
      "horn"
    ]
  },
  {
    "lesson": "horn-and-headlights",
    "block": "green-hoot",
    "type": "TrueFalse",
    "weight": 2,
    "hash": "d569e454d5ac",
    "skills": [
      "horn"
    ]
  },
  {
    "lesson": "horn-and-headlights",
    "block": "dip-metres",
    "type": "TypeIn",
    "weight": 3,
    "hash": "32f44f2e8b23",
    "skills": [
      "dipping"
    ]
  },
  {
    "lesson": "horn-and-headlights",
    "block": "following",
    "type": "Choice",
    "weight": 3,
    "hash": "e0f3674d22e9",
    "skills": [
      "dipping"
    ]
  },
  {
    "lesson": "horn-and-headlights",
    "block": "dazzle",
    "type": "Choice",
    "weight": 3,
    "hash": "dc111ada193c",
    "skills": [
      "dipping"
    ]
  },
  {
    "lesson": "horn-and-headlights",
    "block": "hilltop",
    "type": "Choice",
    "weight": 3,
    "hash": "f87f9fea639f",
    "skills": [
      "dipping"
    ]
  },
  {
    "lesson": "who-you-give-way-to",
    "block": "must-you-give-way",
    "type": "Swipe",
    "weight": 4,
    "hash": "52d633fc5563",
    "skills": [
      "give-way-to",
      "emergency-vehicles",
      "priority-vehicles"
    ]
  },
  {
    "lesson": "who-you-give-way-to",
    "block": "marshal",
    "type": "TrueFalse",
    "weight": 2,
    "hash": "1d27c51b477e",
    "skills": [
      "give-way-to"
    ]
  },
  {
    "lesson": "who-you-give-way-to",
    "block": "siren",
    "type": "Choice",
    "weight": 3,
    "hash": "4a9955006573",
    "skills": [
      "emergency-vehicles",
      "keep-left"
    ]
  },
  {
    "lesson": "who-you-give-way-to",
    "block": "mix-msm",
    "type": "Order",
    "weight": 4,
    "hash": "e998f2a231da",
    "skills": [
      "msm",
      "emergency-vehicles"
    ]
  },
  {
    "lesson": "who-you-give-way-to",
    "block": "zebra",
    "type": "CrossingScene",
    "weight": 4,
    "hash": "4da7438d2014",
    "skills": [
      "pedestrian-crossing",
      "give-way-to"
    ]
  },
  {
    "lesson": "who-you-give-way-to",
    "block": "hill",
    "type": "Choice",
    "weight": 3,
    "hash": "b99f7e130240",
    "skills": [
      "give-way-to"
    ]
  },
  {
    "lesson": "who-you-give-way-to",
    "block": "name-them",
    "type": "ExaminerAsks",
    "weight": 2,
    "hash": "217e3f940613",
    "skills": [
      "give-way-to",
      "emergency-vehicles"
    ]
  },
  {
    "lesson": "road-test-talking-to-the-road",
    "block": "rt-move-off",
    "type": "PredictScene",
    "weight": 5,
    "hash": "8c82fdf23538",
    "skills": [
      "blind-spot",
      "msm"
    ]
  },
  {
    "lesson": "road-test-talking-to-the-road",
    "block": "rt-filter",
    "type": "PredictScene",
    "weight": 5,
    "hash": "bbd13d83ca4f",
    "skills": [
      "blind-spot",
      "motorcyclists"
    ]
  },
  {
    "lesson": "road-test-talking-to-the-road",
    "block": "rt-early",
    "type": "PredictScene",
    "weight": 5,
    "hash": "cb246dea400a",
    "skills": [
      "signal-timing"
    ]
  },
  {
    "lesson": "road-test-talking-to-the-road",
    "block": "rt-flat",
    "type": "Choice",
    "weight": 3,
    "hash": "b9a99994136b",
    "skills": [
      "mirrors"
    ]
  },
  {
    "lesson": "road-test-talking-to-the-road",
    "block": "rt-msm-slow",
    "type": "TrueFalse",
    "weight": 2,
    "hash": "67a7cf389161",
    "skills": [
      "msm"
    ]
  },
  {
    "lesson": "road-test-talking-to-the-road",
    "block": "rt-mirror-order",
    "type": "Choice",
    "weight": 3,
    "hash": "2aae42e1f403",
    "skills": [
      "msm",
      "mirrors"
    ]
  },
  {
    "lesson": "road-test-talking-to-the-road",
    "block": "rt-when-blind",
    "type": "Choice",
    "weight": 3,
    "hash": "b068e14019bf",
    "skills": [
      "blind-spot"
    ]
  },
  {
    "lesson": "road-test-talking-to-the-road",
    "block": "rt-follow-metres",
    "type": "TypeIn",
    "weight": 3,
    "hash": "1cb9d4c2e234",
    "skills": [
      "dipping"
    ]
  },
  {
    "lesson": "road-test-talking-to-the-road",
    "block": "rt-school-horn",
    "type": "Choice",
    "weight": 3,
    "hash": "f5b737c2f514",
    "skills": [
      "horn"
    ]
  },
  {
    "lesson": "road-test-talking-to-the-road",
    "block": "rt-stationary",
    "type": "TrueFalse",
    "weight": 2,
    "hash": "b9117fdb3bd5",
    "skills": [
      "horn"
    ]
  },
  {
    "lesson": "road-test-talking-to-the-road",
    "block": "rt-junction-siren",
    "type": "Choice",
    "weight": 3,
    "hash": "ded353e8138c",
    "skills": [
      "emergency-vehicles",
      "keep-left"
    ]
  },
  {
    "lesson": "road-test-talking-to-the-road",
    "block": "rt-who",
    "type": "Sort",
    "weight": 4,
    "hash": "3cb3b6124ac5",
    "skills": [
      "give-way-to"
    ]
  },
  {
    "lesson": "road-test-talking-to-the-road",
    "block": "rt-hilltop",
    "type": "Choice",
    "weight": 3,
    "hash": "c8d66571423e",
    "skills": [
      "dipping"
    ]
  },
  {
    "lesson": "road-test-talking-to-the-road",
    "block": "rt-delay",
    "type": "Choice",
    "weight": 3,
    "hash": "45ffc657b350",
    "skills": [
      "msm",
      "signal-timing"
    ]
  },
  {
    "lesson": "road-test-talking-to-the-road",
    "block": "rt-nearside",
    "type": "FillBlank",
    "weight": 3,
    "hash": "c83800374428",
    "skills": [
      "mirrors"
    ]
  },
  {
    "lesson": "road-test-talking-to-the-road",
    "block": "rt-no-signal",
    "type": "TrueFalse",
    "weight": 2,
    "hash": "d0a152220712",
    "skills": [
      "signal-timing",
      "msm"
    ]
  },
  {
    "lesson": "turning-at-junctions",
    "block": "which-half",
    "type": "Choice",
    "weight": 3,
    "hash": "84a2695a7105",
    "skills": [
      "turning-right"
    ]
  },
  {
    "lesson": "turning-at-junctions",
    "block": "boda-left",
    "type": "PredictScene",
    "weight": 5,
    "hash": "aeff0333f0eb",
    "skills": [
      "turning-left",
      "motorcyclists"
    ]
  },
  {
    "lesson": "turning-at-junctions",
    "block": "left-or-right",
    "type": "Swipe",
    "weight": 4,
    "hash": "f31c4607e575",
    "skills": [
      "turning-left",
      "turning-right"
    ]
  },
  {
    "lesson": "turning-at-junctions",
    "block": "msm",
    "type": "Order",
    "weight": 4,
    "hash": "1c853928c239",
    "skills": [
      "turning-left",
      "turning-right",
      "msm"
    ]
  },
  {
    "lesson": "turning-at-junctions",
    "block": "tap-walker",
    "type": "HazardTap",
    "weight": 5,
    "hash": "898926ea64cf",
    "skills": [
      "turning-left",
      "pedestrians"
    ]
  },
  {
    "lesson": "turning-at-junctions",
    "block": "test-out-right",
    "type": "Choice",
    "weight": 3,
    "hash": "2830b2241b7d",
    "skills": [
      "turning-right"
    ]
  },
  {
    "lesson": "real-roundabouts",
    "block": "who-first",
    "type": "Choice",
    "weight": 3,
    "hash": "d0cd71cfb9b3",
    "skills": [
      "roundabout-give-way"
    ]
  },
  {
    "lesson": "real-roundabouts",
    "block": "gap-behind",
    "type": "Choice",
    "weight": 3,
    "hash": "79fb4a513525",
    "skills": [
      "roundabout-give-way",
      "safe-gap"
    ]
  },
  {
    "lesson": "real-roundabouts",
    "block": "jammed",
    "type": "TrueFalse",
    "weight": 2,
    "hash": "ffee2aa73e3d",
    "skills": [
      "roundabout-give-way",
      "roundabout-rules"
    ]
  },
  {
    "lesson": "real-roundabouts",
    "block": "lane-3",
    "type": "LaneRoutes",
    "weight": 4,
    "hash": "e9f7617f9831",
    "skills": [
      "roundabout-real"
    ]
  },
  {
    "lesson": "real-roundabouts",
    "block": "arrows",
    "type": "Choice",
    "weight": 3,
    "hash": "c2d8d31e99e7",
    "skills": [
      "roundabout-real"
    ]
  },
  {
    "lesson": "real-roundabouts",
    "block": "on-it",
    "type": "Swipe",
    "weight": 4,
    "hash": "26f27ec8b8c7",
    "skills": [
      "roundabout-rules",
      "keep-left"
    ]
  },
  {
    "lesson": "overtaking",
    "block": "see-what",
    "type": "Choice",
    "weight": 3,
    "hash": "878bd424fbdd",
    "skills": [
      "overtaking"
    ]
  },
  {
    "lesson": "overtaking",
    "block": "never-or-may",
    "type": "Swipe",
    "weight": 4,
    "hash": "509ebf5ce380",
    "skills": [
      "overtaking",
      "centre-line"
    ]
  },
  {
    "lesson": "overtaking",
    "block": "test-fork",
    "type": "Choice",
    "weight": 3,
    "hash": "a0db767279da",
    "skills": [
      "overtaking"
    ]
  },
  {
    "lesson": "overtaking",
    "block": "pass",
    "type": "OvertakeScene",
    "weight": 5,
    "hash": "f391eb3bf9c4",
    "skills": [
      "overtaking",
      "safe-overtake"
    ]
  },
  {
    "lesson": "overtaking",
    "block": "overtaken",
    "type": "PredictScene",
    "weight": 5,
    "hash": "0e4a456bf76c",
    "skills": [
      "being-overtaken"
    ]
  },
  {
    "lesson": "overtaking",
    "block": "slow-queue",
    "type": "TrueFalse",
    "weight": 2,
    "hash": "ca03bf3b5957",
    "skills": [
      "being-overtaken"
    ]
  },
  {
    "lesson": "bends-and-hills",
    "block": "test-why-before",
    "type": "Choice",
    "weight": 3,
    "hash": "641241136cf2",
    "skills": [
      "bends"
    ]
  },
  {
    "lesson": "bends-and-hills",
    "block": "bend-steps",
    "type": "Order",
    "weight": 4,
    "hash": "eb7ce1934134",
    "skills": [
      "bends",
      "msm"
    ]
  },
  {
    "lesson": "bends-and-hills",
    "block": "how-sharp",
    "type": "Choice",
    "weight": 3,
    "hash": "5e876b82ed6e",
    "skills": [
      "bends"
    ]
  },
  {
    "lesson": "bends-and-hills",
    "block": "blind-bend",
    "type": "Choice",
    "weight": 3,
    "hash": "ca812cd1cd04",
    "skills": [
      "bends",
      "hidden-hazards"
    ]
  },
  {
    "lesson": "bends-and-hills",
    "block": "up-or-down",
    "type": "Swipe",
    "weight": 4,
    "hash": "5c8f84822213",
    "skills": [
      "hills"
    ]
  },
  {
    "lesson": "bends-and-hills",
    "block": "steep",
    "type": "Choice",
    "weight": 3,
    "hash": "37071a721381",
    "skills": [
      "hills",
      "gear-hills"
    ]
  },
  {
    "lesson": "reversing-and-turns",
    "block": "rear-left",
    "type": "Swipe",
    "weight": 4,
    "hash": "2a0fdf741b7b",
    "skills": [
      "reversing"
    ]
  },
  {
    "lesson": "reversing-and-turns",
    "block": "head-turn",
    "type": "TrueFalse",
    "weight": 2,
    "hash": "1191ce57bc67",
    "skills": [
      "reversing"
    ]
  },
  {
    "lesson": "reversing-and-turns",
    "block": "mix-market",
    "type": "Choice",
    "weight": 3,
    "hash": "c6e9735568e1",
    "skills": [
      "reversing",
      "pedestrians"
    ]
  },
  {
    "lesson": "reversing-and-turns",
    "block": "far-back",
    "type": "TrueFalse",
    "weight": 2,
    "hash": "954b6c1a9b81",
    "skills": [
      "reversing"
    ]
  },
  {
    "lesson": "reversing-and-turns",
    "block": "where-u",
    "type": "Choice",
    "weight": 3,
    "hash": "30f150cfcd74",
    "skills": [
      "u-turn"
    ]
  },
  {
    "lesson": "crossings-and-hill-parking",
    "block": "signs",
    "type": "Choice",
    "weight": 3,
    "hash": "078381cd4410",
    "skills": [
      "level-crossings"
    ]
  },
  {
    "lesson": "crossings-and-hill-parking",
    "block": "wait-or-cross",
    "type": "Swipe",
    "weight": 4,
    "hash": "e994cbde4332",
    "skills": [
      "level-crossings"
    ]
  },
  {
    "lesson": "crossings-and-hill-parking",
    "block": "still-flashing",
    "type": "TrueFalse",
    "weight": 2,
    "hash": "bc6e891624df",
    "skills": [
      "level-crossings"
    ]
  },
  {
    "lesson": "crossings-and-hill-parking",
    "block": "leave-car",
    "type": "Order",
    "weight": 4,
    "hash": "04f8fd20f695",
    "skills": [
      "hill-parking",
      "stopping"
    ]
  },
  {
    "lesson": "crossings-and-hill-parking",
    "block": "wheels",
    "type": "Choice",
    "weight": 3,
    "hash": "188ad1f6e3b3",
    "skills": [
      "hill-parking"
    ]
  },
  {
    "lesson": "crossings-and-hill-parking",
    "block": "handbrake",
    "type": "Choice",
    "weight": 3,
    "hash": "3a014e317501",
    "skills": [
      "hill-parking"
    ]
  },
  {
    "lesson": "road-test-junctions-and-overtaking",
    "block": "rt-cut",
    "type": "PredictScene",
    "weight": 5,
    "hash": "dfe1fb422879",
    "skills": [
      "turning-right"
    ]
  },
  {
    "lesson": "road-test-junctions-and-overtaking",
    "block": "rt-left-close",
    "type": "TrueFalse",
    "weight": 2,
    "hash": "8e60e3be866d",
    "skills": [
      "turning-left"
    ]
  },
  {
    "lesson": "road-test-junctions-and-overtaking",
    "block": "rt-cross-oncoming",
    "type": "Choice",
    "weight": 3,
    "hash": "dd21dafc8b89",
    "skills": [
      "turning-right"
    ]
  },
  {
    "lesson": "road-test-junctions-and-overtaking",
    "block": "rt-lane-1",
    "type": "BoardLanes",
    "weight": 4,
    "hash": "cd6ac69134a0",
    "skills": [
      "roundabout-real"
    ]
  },
  {
    "lesson": "road-test-junctions-and-overtaking",
    "block": "rt-give-way",
    "type": "Choice",
    "weight": 3,
    "hash": "9d0a58f7333c",
    "skills": [
      "roundabout-give-way"
    ]
  },
  {
    "lesson": "road-test-junctions-and-overtaking",
    "block": "rt-roundabout-never",
    "type": "Swipe",
    "weight": 4,
    "hash": "97de9c859474",
    "skills": [
      "roundabout-rules"
    ]
  },
  {
    "lesson": "road-test-junctions-and-overtaking",
    "block": "rt-solid",
    "type": "OvertakeScene",
    "weight": 5,
    "hash": "42fbd9a9c7d3",
    "skills": [
      "overtaking"
    ]
  },
  {
    "lesson": "road-test-junctions-and-overtaking",
    "block": "rt-pass-side",
    "type": "TypeIn",
    "weight": 3,
    "hash": "4ba519759d0c",
    "skills": [
      "overtaking"
    ]
  },
  {
    "lesson": "road-test-junctions-and-overtaking",
    "block": "rt-hump",
    "type": "Choice",
    "weight": 3,
    "hash": "73eb31426b27",
    "skills": [
      "overtaking"
    ]
  },
  {
    "lesson": "road-test-junctions-and-overtaking",
    "block": "rt-overtaken",
    "type": "FillBlank",
    "weight": 3,
    "hash": "174801acbaa6",
    "skills": [
      "being-overtaken"
    ]
  },
  {
    "lesson": "road-test-junctions-and-overtaking",
    "block": "rt-gear-bend",
    "type": "Choice",
    "weight": 3,
    "hash": "60ff38c00921",
    "skills": [
      "bends"
    ]
  },
  {
    "lesson": "road-test-junctions-and-overtaking",
    "block": "rt-uphill",
    "type": "Choice",
    "weight": 3,
    "hash": "c7f1e2d621af",
    "skills": [
      "hills"
    ]
  },
  {
    "lesson": "road-test-junctions-and-overtaking",
    "block": "rt-narrow-hill",
    "type": "Choice",
    "weight": 3,
    "hash": "db33e6958311",
    "skills": [
      "hills"
    ]
  },
  {
    "lesson": "road-test-junctions-and-overtaking",
    "block": "rt-reverse-far",
    "type": "TrueFalse",
    "weight": 2,
    "hash": "26ae725ece83",
    "skills": [
      "reversing"
    ]
  },
  {
    "lesson": "road-test-junctions-and-overtaking",
    "block": "rt-turns",
    "type": "Sort",
    "weight": 4,
    "hash": "8398b9f2988b",
    "skills": [
      "u-turn",
      "reversing"
    ]
  },
  {
    "lesson": "road-test-junctions-and-overtaking",
    "block": "rt-no-u",
    "type": "Choice",
    "weight": 3,
    "hash": "3cfdda16bbff",
    "skills": [
      "u-turn"
    ]
  },
  {
    "lesson": "road-test-junctions-and-overtaking",
    "block": "rt-lights-flashing",
    "type": "Choice",
    "weight": 3,
    "hash": "48a4c85908bd",
    "skills": [
      "level-crossings"
    ]
  },
  {
    "lesson": "road-test-junctions-and-overtaking",
    "block": "rt-kerb",
    "type": "Choice",
    "weight": 3,
    "hash": "f81e54b3197f",
    "skills": [
      "hill-parking"
    ]
  },
  {
    "lesson": "speed-limits",
    "block": "town-psv-typed",
    "type": "TypeIn",
    "weight": 3,
    "hash": "e7489a5332ea",
    "skills": [
      "speed-limits"
    ]
  },
  {
    "lesson": "speed-limits",
    "block": "dual",
    "type": "Choice",
    "weight": 3,
    "hash": "992ba0d2d454",
    "skills": [
      "speed-limits"
    ]
  },
  {
    "lesson": "speed-limits",
    "block": "limits-match",
    "type": "Match",
    "weight": 4,
    "hash": "8fe5247fdd1d",
    "skills": [
      "speed-limits"
    ]
  },
  {
    "lesson": "speed-limits",
    "block": "fines",
    "type": "Sort",
    "weight": 4,
    "hash": "3f48b7694f9b",
    "skills": [
      "speeding-fines"
    ]
  },
  {
    "lesson": "speed-limits",
    "block": "target",
    "type": "TrueFalse",
    "weight": 2,
    "hash": "11f789aeb01b",
    "skills": [
      "speed-limits"
    ]
  },
  {
    "lesson": "speed-limits",
    "block": "tap-boda",
    "type": "HazardTap",
    "weight": 5,
    "hash": "570eee422d26",
    "skills": [
      "motorcyclists",
      "predict-hazards"
    ]
  },
  {
    "lesson": "thirty-or-fifty",
    "block": "grew-most",
    "type": "Choice",
    "weight": 3,
    "hash": "2faaa0885ecd",
    "skills": [
      "stopping-distance",
      "speed-and-pedestrians"
    ]
  },
  {
    "lesson": "thirty-or-fifty",
    "block": "little-longer",
    "type": "TrueFalse",
    "weight": 2,
    "hash": "5c1f5a1d88c5",
    "skills": [
      "speed-and-pedestrians",
      "stopping-distance"
    ]
  },
  {
    "lesson": "thirty-or-fifty",
    "block": "slow-swipe",
    "type": "Swipe",
    "weight": 4,
    "hash": "45fded647abe",
    "skills": [
      "speed-and-pedestrians"
    ]
  },
  {
    "lesson": "thirty-or-fifty",
    "block": "tap-ball",
    "type": "HazardTap",
    "weight": 5,
    "hash": "91a5188ef7e8",
    "skills": [
      "predict-hazards",
      "speed-and-pedestrians"
    ]
  },
  {
    "lesson": "thirty-or-fifty",
    "block": "wet-15",
    "type": "StoppingDistanceLab",
    "weight": 5,
    "hash": "207e462ef006",
    "skills": [
      "speed-and-pedestrians",
      "stopping-distance"
    ]
  },
  {
    "lesson": "thirty-or-fifty",
    "block": "stage",
    "type": "PredictScene",
    "weight": 5,
    "hash": "a007fbe771c5",
    "skills": [
      "speed-and-pedestrians",
      "pedestrians"
    ]
  },
  {
    "lesson": "stopping-distance",
    "block": "grey-part",
    "type": "Choice",
    "weight": 3,
    "hash": "01f2cf352a1a",
    "skills": [
      "thinking-distance"
    ]
  },
  {
    "lesson": "stopping-distance",
    "block": "test-new-brakes",
    "type": "Choice",
    "weight": 3,
    "hash": "3980b8a6a49f",
    "skills": [
      "stopping-distance",
      "thinking-distance"
    ]
  },
  {
    "lesson": "stopping-distance",
    "block": "which-part",
    "type": "Choice",
    "weight": 3,
    "hash": "83e6b9e914ef",
    "skills": [
      "braking-distance"
    ]
  },
  {
    "lesson": "stopping-distance",
    "block": "bigger-part",
    "type": "Choice",
    "weight": 3,
    "hash": "e560b87bdfed",
    "skills": [
      "stopping-distance",
      "braking-distance"
    ]
  },
  {
    "lesson": "stopping-distance",
    "block": "what-lengthens",
    "type": "Sort",
    "weight": 4,
    "hash": "4b9ab8bbab38",
    "skills": [
      "thinking-distance",
      "braking-distance"
    ]
  },
  {
    "lesson": "stopping-distance",
    "block": "challenge",
    "type": "StoppingDistanceLab",
    "weight": 5,
    "hash": "3604874599bf",
    "skills": [
      "braking-distance",
      "stopping-distance"
    ]
  },
  {
    "lesson": "four-second-rule",
    "block": "gap-at-80",
    "type": "Estimate",
    "weight": 3,
    "hash": "78939b09a24c",
    "skills": [
      "four-second-rule"
    ]
  },
  {
    "lesson": "four-second-rule",
    "block": "faster-count",
    "type": "Choice",
    "weight": 3,
    "hash": "9efe8a387d22",
    "skills": [
      "four-second-rule"
    ]
  },
  {
    "lesson": "four-second-rule",
    "block": "steps",
    "type": "Order",
    "weight": 4,
    "hash": "2e6d87acef6a",
    "skills": [
      "four-second-rule"
    ]
  },
  {
    "lesson": "four-second-rule",
    "block": "rain",
    "type": "FollowingGapLab",
    "weight": 5,
    "hash": "d0034a768d2c",
    "skills": [
      "four-second-rule",
      "gap-in-rain-and-fog"
    ]
  },
  {
    "lesson": "four-second-rule",
    "block": "enough-swipe",
    "type": "Swipe",
    "weight": 4,
    "hash": "cf6c26b949b7",
    "skills": [
      "four-second-rule",
      "gap-in-rain-and-fog"
    ]
  },
  {
    "lesson": "four-second-rule",
    "block": "test-wet-100",
    "type": "Choice",
    "weight": 3,
    "hash": "2c3f9f9b3558",
    "skills": [
      "four-second-rule",
      "gap-in-rain-and-fog"
    ]
  },
  {
    "lesson": "coasting",
    "block": "fuel",
    "type": "TrueFalse",
    "weight": 2,
    "hash": "4c10f8b879f8",
    "skills": [
      "coasting"
    ]
  },
  {
    "lesson": "coasting",
    "block": "coasting-swipe",
    "type": "Swipe",
    "weight": 4,
    "hash": "da6ba2f52f8c",
    "skills": [
      "coasting"
    ]
  },
  {
    "lesson": "coasting",
    "block": "creep",
    "type": "Choice",
    "weight": 3,
    "hash": "2f6fa3587aef",
    "skills": [
      "coasting",
      "stopping-distance"
    ]
  },
  {
    "lesson": "coasting",
    "block": "test-risks",
    "type": "Choice",
    "weight": 3,
    "hash": "fa12e9b914ba",
    "skills": [
      "coasting"
    ]
  },
  {
    "lesson": "coasting",
    "block": "front-work",
    "type": "Choice",
    "weight": 3,
    "hash": "caa9c3e8065b",
    "skills": [
      "brakes"
    ]
  },
  {
    "lesson": "coasting",
    "block": "handbrake-typed",
    "type": "TypeIn",
    "weight": 3,
    "hash": "321692065bad",
    "skills": [
      "brakes"
    ]
  },
  {
    "lesson": "space-around-you",
    "block": "open-closed",
    "type": "Sort",
    "weight": 4,
    "hash": "12777c372ac9",
    "skills": [
      "space-management"
    ]
  },
  {
    "lesson": "space-around-you",
    "block": "flow",
    "type": "TrueFalse",
    "weight": 2,
    "hash": "41b1874d1df3",
    "skills": [
      "space-management"
    ]
  },
  {
    "lesson": "space-around-you",
    "block": "matatu-stops",
    "type": "PredictScene",
    "weight": 5,
    "hash": "07d7b7d2e2fc",
    "skills": [
      "space-management",
      "psv-behaviour"
    ]
  },
  {
    "lesson": "space-around-you",
    "block": "test-squeezed",
    "type": "Choice",
    "weight": 3,
    "hash": "4b9c53903e11",
    "skills": [
      "space-management"
    ]
  },
  {
    "lesson": "space-around-you",
    "block": "behind-lorry",
    "type": "Choice",
    "weight": 3,
    "hash": "307ca3545dce",
    "skills": [
      "see-and-be-seen",
      "space-management"
    ]
  },
  {
    "lesson": "space-around-you",
    "block": "tap-door",
    "type": "HazardTap",
    "weight": 5,
    "hash": "b253d101bd81",
    "skills": [
      "space-management",
      "predict-hazards"
    ]
  },
  {
    "lesson": "space-around-you",
    "block": "types",
    "type": "ExaminerAsks",
    "weight": 2,
    "hash": "974a43b83b4f",
    "skills": [
      "brakes"
    ]
  },
  {
    "lesson": "road-test-speed-and-space",
    "block": "rt-two-parts",
    "type": "FillBlank",
    "weight": 3,
    "hash": "600943f22198",
    "skills": [
      "stopping-distance"
    ]
  },
  {
    "lesson": "road-test-speed-and-space",
    "block": "rt-faster-both",
    "type": "Choice",
    "weight": 3,
    "hash": "cba976428545",
    "skills": [
      "thinking-distance",
      "braking-distance"
    ]
  },
  {
    "lesson": "road-test-speed-and-space",
    "block": "rt-what-grows",
    "type": "Sort",
    "weight": 4,
    "hash": "90c71338ed0b",
    "skills": [
      "thinking-distance",
      "braking-distance"
    ]
  },
  {
    "lesson": "road-test-speed-and-space",
    "block": "rt-rain-thinking",
    "type": "TrueFalse",
    "weight": 2,
    "hash": "fd7ce7ba883e",
    "skills": [
      "thinking-distance",
      "braking-distance"
    ]
  },
  {
    "lesson": "road-test-speed-and-space",
    "block": "rt-rain-stop",
    "type": "StoppingDistanceLab",
    "weight": 5,
    "hash": "7cbfa4e1f5cd",
    "skills": [
      "braking-distance",
      "stopping-distance"
    ]
  },
  {
    "lesson": "road-test-speed-and-space",
    "block": "rt-school",
    "type": "StoppingDistanceLab",
    "weight": 5,
    "hash": "6d7a379b7d82",
    "skills": [
      "speed-and-pedestrians",
      "stopping-distance"
    ]
  },
  {
    "lesson": "road-test-speed-and-space",
    "block": "rt-see-be-seen",
    "type": "Choice",
    "weight": 3,
    "hash": "ee12b0aec63d",
    "skills": [
      "see-and-be-seen"
    ]
  },
  {
    "lesson": "road-test-speed-and-space",
    "block": "rt-market",
    "type": "Choice",
    "weight": 3,
    "hash": "144cece87c4b",
    "skills": [
      "speed-and-pedestrians"
    ]
  },
  {
    "lesson": "road-test-speed-and-space",
    "block": "rt-fog-three",
    "type": "TrueFalse",
    "weight": 2,
    "hash": "5e438af7b638",
    "skills": [
      "gap-in-rain-and-fog"
    ]
  },
  {
    "lesson": "road-test-speed-and-space",
    "block": "rt-landmark",
    "type": "Choice",
    "weight": 3,
    "hash": "4a42c5cefbfd",
    "skills": [
      "four-second-rule"
    ]
  },
  {
    "lesson": "road-test-speed-and-space",
    "block": "rt-count-two",
    "type": "Choice",
    "weight": 3,
    "hash": "6c295f9acea6",
    "skills": [
      "four-second-rule"
    ]
  },
  {
    "lesson": "road-test-speed-and-space",
    "block": "rt-same-metres",
    "type": "TrueFalse",
    "weight": 2,
    "hash": "5afbd41b084b",
    "skills": [
      "four-second-rule"
    ]
  },
  {
    "lesson": "road-test-speed-and-space",
    "block": "rt-why-seconds",
    "type": "Choice",
    "weight": 3,
    "hash": "f94a69cbf2af",
    "skills": [
      "four-second-rule"
    ]
  },
  {
    "lesson": "road-test-speed-and-space",
    "block": "rt-night-rain",
    "type": "Choice",
    "weight": 3,
    "hash": "eb66ac1de613",
    "skills": [
      "gap-in-rain-and-fog",
      "four-second-rule"
    ]
  },
  {
    "lesson": "road-test-speed-and-space",
    "block": "rt-single",
    "type": "Choice",
    "weight": 3,
    "hash": "3d3b0f27550e",
    "skills": [
      "speed-limits"
    ]
  },
  {
    "lesson": "road-test-speed-and-space",
    "block": "rt-psv",
    "type": "FillBlank",
    "weight": 3,
    "hash": "e1ea6c5461d2",
    "skills": [
      "speed-limits"
    ]
  },
  {
    "lesson": "road-test-speed-and-space",
    "block": "rt-trailer",
    "type": "TrueFalse",
    "weight": 2,
    "hash": "4796d748c206",
    "skills": [
      "speed-limits"
    ]
  },
  {
    "lesson": "road-test-speed-and-space",
    "block": "rt-fine-64",
    "type": "Choice",
    "weight": 3,
    "hash": "9b0d41597a53",
    "skills": [
      "speeding-fines"
    ]
  },
  {
    "lesson": "road-test-speed-and-space",
    "block": "rt-fine-60",
    "type": "Choice",
    "weight": 3,
    "hash": "1caea2d5a991",
    "skills": [
      "speeding-fines",
      "speed-limits"
    ]
  },
  {
    "lesson": "road-test-speed-and-space",
    "block": "rt-thirty-fifty",
    "type": "Choice",
    "weight": 3,
    "hash": "73642d4f3a58",
    "skills": [
      "speed-and-pedestrians",
      "stopping-distance"
    ]
  },
  {
    "lesson": "road-test-speed-and-space",
    "block": "rt-coast-control",
    "type": "TrueFalse",
    "weight": 2,
    "hash": "45485707a63a",
    "skills": [
      "coasting"
    ]
  },
  {
    "lesson": "road-test-speed-and-space",
    "block": "rt-handbrake",
    "type": "TrueFalse",
    "weight": 2,
    "hash": "6ed5bfa36d65",
    "skills": [
      "brakes"
    ]
  },
  {
    "lesson": "road-test-speed-and-space",
    "block": "rt-closed",
    "type": "Choice",
    "weight": 3,
    "hash": "36b91f89d2fa",
    "skills": [
      "space-management"
    ]
  },
  {
    "lesson": "road-test-speed-and-space",
    "block": "rt-cut-in",
    "type": "Choice",
    "weight": 3,
    "hash": "b5984709c8e2",
    "skills": [
      "four-second-rule"
    ]
  },
  {
    "lesson": "road-test-speed-and-space",
    "block": "rt-trailer-typed",
    "type": "TypeIn",
    "weight": 3,
    "hash": "b9a56d033f8e",
    "skills": [
      "speed-limits"
    ]
  },
  {
    "lesson": "tired-eyes",
    "block": "mix-thinking",
    "type": "Choice",
    "weight": 3,
    "hash": "c22259530c0c",
    "skills": [
      "thinking-distance",
      "fatigue"
    ]
  },
  {
    "lesson": "tired-eyes",
    "block": "asleep-metres",
    "type": "Estimate",
    "weight": 3,
    "hash": "7223b255ff0d",
    "skills": [
      "fatigue"
    ]
  },
  {
    "lesson": "tired-eyes",
    "block": "yawning",
    "type": "Choice",
    "weight": 3,
    "hash": "a87e96d55eb0",
    "skills": [
      "fatigue"
    ]
  },
  {
    "lesson": "tired-eyes",
    "block": "causes-cures",
    "type": "Sort",
    "weight": 4,
    "hash": "21be5e1f0dfc",
    "skills": [
      "fatigue"
    ]
  },
  {
    "lesson": "tired-eyes",
    "block": "night-roads",
    "type": "TrueFalse",
    "weight": 2,
    "hash": "ed7c4412b91a",
    "skills": [
      "fatigue"
    ]
  },
  {
    "lesson": "tired-eyes",
    "block": "drowsy-exhaust",
    "type": "Choice",
    "weight": 3,
    "hash": "02a2a51a97f4",
    "skills": [
      "carbon-monoxide"
    ]
  },
  {
    "lesson": "the-phone",
    "block": "glance",
    "type": "PredictScene",
    "weight": 5,
    "hash": "d96c95b14b4e",
    "skills": [
      "distractions",
      "psv-behaviour"
    ]
  },
  {
    "lesson": "the-phone",
    "block": "mix-distance",
    "type": "TrueFalse",
    "weight": 2,
    "hash": "ce5680c048b8",
    "skills": [
      "thinking-distance",
      "distractions"
    ]
  },
  {
    "lesson": "the-phone",
    "block": "eyes-up",
    "type": "HazardTap",
    "weight": 5,
    "hash": "048f4acb82cd",
    "skills": [
      "distractions",
      "predict-hazards"
    ]
  },
  {
    "lesson": "the-phone",
    "block": "fine-swipe",
    "type": "Swipe",
    "weight": 4,
    "hash": "8789c366e537",
    "skills": [
      "distractions"
    ]
  },
  {
    "lesson": "the-phone",
    "block": "fine-typed",
    "type": "TypeIn",
    "weight": 3,
    "hash": "7d194467dc2c",
    "skills": [
      "phone-law"
    ]
  },
  {
    "lesson": "the-phone",
    "block": "test-jam",
    "type": "Choice",
    "weight": 3,
    "hash": "1411dded0e45",
    "skills": [
      "phone-law"
    ]
  },
  {
    "lesson": "alcohol-and-drugs",
    "block": "mix-thinking",
    "type": "Choice",
    "weight": 3,
    "hash": "124b328dbd05",
    "skills": [
      "alcohol",
      "thinking-distance"
    ]
  },
  {
    "lesson": "alcohol-and-drugs",
    "block": "mix-boda",
    "type": "Choice",
    "weight": 3,
    "hash": "bf62f1b58953",
    "skills": [
      "alcohol",
      "motorcyclists"
    ]
  },
  {
    "lesson": "alcohol-and-drugs",
    "block": "limit-typed",
    "type": "TypeIn",
    "weight": 3,
    "hash": "02555a69a646",
    "skills": [
      "alcohol"
    ]
  },
  {
    "lesson": "alcohol-and-drugs",
    "block": "who-zero",
    "type": "Sort",
    "weight": 4,
    "hash": "f94b90e67888",
    "skills": [
      "alcohol"
    ]
  },
  {
    "lesson": "alcohol-and-drugs",
    "block": "test-roadblock",
    "type": "Choice",
    "weight": 3,
    "hash": "85a2332ce5f7",
    "skills": [
      "alcohol"
    ]
  },
  {
    "lesson": "alcohol-and-drugs",
    "block": "drowsy-label",
    "type": "Choice",
    "weight": 3,
    "hash": "b6bf78fc63cf",
    "skills": [
      "drugs-medicine"
    ]
  },
  {
    "lesson": "belts-and-children",
    "block": "matatu",
    "type": "Choice",
    "weight": 3,
    "hash": "f68306698bc4",
    "skills": [
      "seat-belts"
    ]
  },
  {
    "lesson": "belts-and-children",
    "block": "fine",
    "type": "FillBlank",
    "weight": 3,
    "hash": "69fe5bf8d269",
    "skills": [
      "seat-belts"
    ]
  },
  {
    "lesson": "belts-and-children",
    "block": "fasten",
    "type": "Choice",
    "weight": 3,
    "hash": "78cb5515b7f4",
    "skills": [
      "seat-belts"
    ]
  },
  {
    "lesson": "belts-and-children",
    "block": "seat-swipe",
    "type": "Swipe",
    "weight": 4,
    "hash": "0ed3604cdd2f",
    "skills": [
      "child-restraints"
    ]
  },
  {
    "lesson": "belts-and-children",
    "block": "child-law",
    "type": "TrueFalse",
    "weight": 2,
    "hash": "9b189f9495dc",
    "skills": [
      "child-restraints",
      "seat-belts"
    ]
  },
  {
    "lesson": "belts-and-children",
    "block": "test-taxi-back",
    "type": "Choice",
    "weight": 3,
    "hash": "3d35d0857afe",
    "skills": [
      "seat-belts"
    ]
  },
  {
    "lesson": "road-rage",
    "block": "let-go-swipe",
    "type": "Swipe",
    "weight": 4,
    "hash": "59f2a835066a",
    "skills": [
      "road-rage"
    ]
  },
  {
    "lesson": "road-rage",
    "block": "hooted-at",
    "type": "Choice",
    "weight": 3,
    "hash": "2668d6ad0eb2",
    "skills": [
      "road-rage",
      "speed-limits"
    ]
  },
  {
    "lesson": "road-rage",
    "block": "horn",
    "type": "Choice",
    "weight": 3,
    "hash": "5de3dbc2f9f8",
    "skills": [
      "road-rage",
      "horn"
    ]
  },
  {
    "lesson": "road-rage",
    "block": "bumped",
    "type": "Choice",
    "weight": 3,
    "hash": "92785a1f1e16",
    "skills": [
      "road-rage"
    ]
  },
  {
    "lesson": "road-rage",
    "block": "courtesy-weak",
    "type": "TrueFalse",
    "weight": 2,
    "hash": "1c84ba56cf0c",
    "skills": [
      "courtesy"
    ]
  },
  {
    "lesson": "road-rage",
    "block": "three-elements",
    "type": "ExaminerAsks",
    "weight": 2,
    "hash": "8d75546bd4e1",
    "skills": [
      "courtesy"
    ]
  },
  {
    "lesson": "road-rage",
    "block": "test-patience",
    "type": "Choice",
    "weight": 3,
    "hash": "192cb8c85132",
    "skills": [
      "courtesy",
      "pedestrians"
    ]
  },
  {
    "lesson": "road-test-you-the-driver",
    "block": "rt-fatigue-causes",
    "type": "Sort",
    "weight": 4,
    "hash": "e54a4c4774f9",
    "skills": [
      "fatigue"
    ]
  },
  {
    "lesson": "road-test-you-the-driver",
    "block": "rt-sleepy-stop",
    "type": "TrueFalse",
    "weight": 2,
    "hash": "56176ae4b011",
    "skills": [
      "fatigue"
    ]
  },
  {
    "lesson": "road-test-you-the-driver",
    "block": "rt-co",
    "type": "Choice",
    "weight": 3,
    "hash": "8f49e852fba7",
    "skills": [
      "carbon-monoxide"
    ]
  },
  {
    "lesson": "road-test-you-the-driver",
    "block": "rt-gps",
    "type": "Choice",
    "weight": 3,
    "hash": "0af0f6a33414",
    "skills": [
      "distractions"
    ]
  },
  {
    "lesson": "road-test-you-the-driver",
    "block": "rt-radio",
    "type": "TrueFalse",
    "weight": 2,
    "hash": "cd591bd4c593",
    "skills": [
      "distractions"
    ]
  },
  {
    "lesson": "road-test-you-the-driver",
    "block": "rt-phone-rule",
    "type": "FillBlank",
    "weight": 3,
    "hash": "cd4db8eaad61",
    "skills": [
      "phone-law"
    ]
  },
  {
    "lesson": "road-test-you-the-driver",
    "block": "rt-alcohol-effects",
    "type": "Choice",
    "weight": 3,
    "hash": "613b1793222c",
    "skills": [
      "alcohol"
    ]
  },
  {
    "lesson": "road-test-you-the-driver",
    "block": "rt-zero",
    "type": "Choice",
    "weight": 3,
    "hash": "a2b9b21fa217",
    "skills": [
      "alcohol"
    ]
  },
  {
    "lesson": "road-test-you-the-driver",
    "block": "rt-penalty",
    "type": "Choice",
    "weight": 3,
    "hash": "e7893ed17b0f",
    "skills": [
      "alcohol"
    ]
  },
  {
    "lesson": "road-test-you-the-driver",
    "block": "rt-medicine",
    "type": "Sort",
    "weight": 4,
    "hash": "ce9cacaee16e",
    "skills": [
      "drugs-medicine"
    ]
  },
  {
    "lesson": "road-test-you-the-driver",
    "block": "rt-phone",
    "type": "PredictScene",
    "weight": 5,
    "hash": "65fd8f59e069",
    "skills": [
      "distractions"
    ]
  },
  {
    "lesson": "road-test-you-the-driver",
    "block": "rt-cut-in",
    "type": "PredictScene",
    "weight": 5,
    "hash": "4e8dfc56ea36",
    "skills": [
      "road-rage"
    ]
  },
  {
    "lesson": "road-test-you-the-driver",
    "block": "rt-bhang",
    "type": "TrueFalse",
    "weight": 2,
    "hash": "87f5b0f97ab7",
    "skills": [
      "drugs-medicine"
    ]
  },
  {
    "lesson": "road-test-you-the-driver",
    "block": "rt-back-belt",
    "type": "TrueFalse",
    "weight": 2,
    "hash": "b58588e3d70e",
    "skills": [
      "seat-belts"
    ]
  },
  {
    "lesson": "road-test-you-the-driver",
    "block": "rt-booster",
    "type": "Choice",
    "weight": 3,
    "hash": "26644d0d2168",
    "skills": [
      "child-restraints"
    ]
  },
  {
    "lesson": "road-test-you-the-driver",
    "block": "rt-provoked",
    "type": "Choice",
    "weight": 3,
    "hash": "8eaf84a6c88f",
    "skills": [
      "road-rage"
    ]
  },
  {
    "lesson": "road-test-you-the-driver",
    "block": "rt-horn",
    "type": "FillBlank",
    "weight": 3,
    "hash": "0cb2dbfa57d1",
    "skills": [
      "courtesy",
      "road-rage"
    ]
  },
  {
    "lesson": "road-test-you-the-driver",
    "block": "rt-name-effects",
    "type": "Choice",
    "weight": 3,
    "hash": "c0a72e03918b",
    "skills": [
      "alcohol"
    ]
  },
  {
    "lesson": "road-test-you-the-driver",
    "block": "rt-enclosed",
    "type": "Choice",
    "weight": 3,
    "hash": "fb017681a8f4",
    "skills": [
      "carbon-monoxide"
    ]
  },
  {
    "lesson": "road-test-you-the-driver",
    "block": "rt-blood",
    "type": "TrueFalse",
    "weight": 2,
    "hash": "465f96fe8908",
    "skills": [
      "alcohol"
    ]
  },
  {
    "lesson": "road-test-you-the-driver",
    "block": "rt-driver-checks",
    "type": "TrueFalse",
    "weight": 2,
    "hash": "1a25d1617ed0",
    "skills": [
      "seat-belts",
      "cockpit-drill"
    ]
  },
  {
    "lesson": "road-test-you-the-driver",
    "block": "rt-penalties",
    "type": "Match",
    "weight": 4,
    "hash": "2533d461d892",
    "skills": [
      "alcohol",
      "phone-law",
      "seat-belts"
    ]
  },
  {
    "lesson": "night-driving",
    "block": "see-40",
    "type": "Choice",
    "weight": 3,
    "hash": "097840011bac",
    "skills": [
      "stopping-distance",
      "night-driving"
    ]
  },
  {
    "lesson": "night-driving",
    "block": "dip-swipe",
    "type": "Swipe",
    "weight": 4,
    "hash": "aed45d1e943a",
    "skills": [
      "dazzle",
      "night-driving"
    ]
  },
  {
    "lesson": "night-driving",
    "block": "dazzled",
    "type": "Choice",
    "weight": 3,
    "hash": "6a468d62d3ef",
    "skills": [
      "dazzle"
    ]
  },
  {
    "lesson": "night-driving",
    "block": "reflective",
    "type": "TrueFalse",
    "weight": 2,
    "hash": "9d902cd6450e",
    "skills": [
      "night-driving"
    ]
  },
  {
    "lesson": "night-driving",
    "block": "sunglasses",
    "type": "Choice",
    "weight": 3,
    "hash": "7b2a57bfe3ec",
    "skills": [
      "night-driving"
    ]
  },
  {
    "lesson": "night-driving",
    "block": "dipped-speed",
    "type": "HeadlightReach",
    "weight": 4,
    "hash": "e3b0e5700411",
    "skills": [
      "night-driving",
      "stopping-distance"
    ]
  },
  {
    "lesson": "rain-and-aquaplaning",
    "block": "rain-gap",
    "type": "FollowingGapLab",
    "weight": 5,
    "hash": "956abd0bb040",
    "skills": [
      "four-second-rule",
      "gap-in-rain-and-fog"
    ]
  },
  {
    "lesson": "rain-and-aquaplaning",
    "block": "what-is",
    "type": "Choice",
    "weight": 3,
    "hash": "e721a7f8dfb9",
    "skills": [
      "aquaplaning"
    ]
  },
  {
    "lesson": "rain-and-aquaplaning",
    "block": "floating",
    "type": "Choice",
    "weight": 3,
    "hash": "97d49283432e",
    "skills": [
      "aquaplaning"
    ]
  },
  {
    "lesson": "rain-and-aquaplaning",
    "block": "puddles",
    "type": "Choice",
    "weight": 3,
    "hash": "76c99f66e73b",
    "skills": [
      "rain"
    ]
  },
  {
    "lesson": "rain-and-aquaplaning",
    "block": "prevent-swipe",
    "type": "Swipe",
    "weight": 4,
    "hash": "85ed61e8a438",
    "skills": [
      "aquaplaning",
      "rain"
    ]
  },
  {
    "lesson": "rain-and-aquaplaning",
    "block": "smooth",
    "type": "TrueFalse",
    "weight": 2,
    "hash": "bb568f51cba8",
    "skills": [
      "rain"
    ]
  },
  {
    "lesson": "fog-dust-mud",
    "block": "fog-do",
    "type": "Sort",
    "weight": 4,
    "hash": "9a5dc09bf1d8",
    "skills": [
      "fog",
      "gap-in-rain-and-fog"
    ]
  },
  {
    "lesson": "fog-dust-mud",
    "block": "test-fog",
    "type": "Choice",
    "weight": 3,
    "hash": "f22f4635c87f",
    "skills": [
      "fog"
    ]
  },
  {
    "lesson": "fog-dust-mud",
    "block": "cant-see",
    "type": "Order",
    "weight": 4,
    "hash": "d5084180017f",
    "skills": [
      "fog",
      "rain"
    ]
  },
  {
    "lesson": "fog-dust-mud",
    "block": "parked-hit",
    "type": "TrueFalse",
    "weight": 2,
    "hash": "d0571aecaead",
    "skills": [
      "see-and-be-seen",
      "fog"
    ]
  },
  {
    "lesson": "fog-dust-mud",
    "block": "murram",
    "type": "Choice",
    "weight": 3,
    "hash": "1dde05e856e3",
    "skills": [
      "dust"
    ]
  },
  {
    "lesson": "fog-dust-mud",
    "block": "ninety-typed",
    "type": "TypeIn",
    "weight": 3,
    "hash": "0e9a1aac3cb0",
    "skills": [
      "dust"
    ]
  },
  {
    "lesson": "skids",
    "block": "mix-mid-bend",
    "type": "Choice",
    "weight": 3,
    "hash": "4d2227057e4c",
    "skills": [
      "bends",
      "skids"
    ]
  },
  {
    "lesson": "skids",
    "block": "front-rear-swipe",
    "type": "Swipe",
    "weight": 4,
    "hash": "6deaa86aada7",
    "skills": [
      "skids"
    ]
  },
  {
    "lesson": "skids",
    "block": "wet-turn",
    "type": "PredictScene",
    "weight": 5,
    "hash": "2e18ca8b6cdf",
    "skills": [
      "skids",
      "bends"
    ]
  },
  {
    "lesson": "skids",
    "block": "recover",
    "type": "Order",
    "weight": 4,
    "hash": "1f013f2312ac",
    "skills": [
      "skids"
    ]
  },
  {
    "lesson": "skids",
    "block": "look",
    "type": "Choice",
    "weight": 3,
    "hash": "2c99d14fde98",
    "skills": [
      "skids"
    ]
  },
  {
    "lesson": "skids",
    "block": "test-skid",
    "type": "Choice",
    "weight": 3,
    "hash": "e25df1fce633",
    "skills": [
      "skids"
    ]
  },
  {
    "lesson": "braking-hard",
    "block": "test-abs",
    "type": "Choice",
    "weight": 3,
    "hash": "6fc051170e78",
    "skills": [
      "abs"
    ]
  },
  {
    "lesson": "braking-hard",
    "block": "abs-swipe",
    "type": "Swipe",
    "weight": 4,
    "hash": "d370a72df12c",
    "skills": [
      "abs",
      "threshold-braking"
    ]
  },
  {
    "lesson": "braking-hard",
    "block": "locked",
    "type": "Choice",
    "weight": 3,
    "hash": "4be04252e0a9",
    "skills": [
      "threshold-braking"
    ]
  },
  {
    "lesson": "braking-hard",
    "block": "heel",
    "type": "Choice",
    "weight": 3,
    "hash": "a341bfc7beff",
    "skills": [
      "threshold-braking"
    ]
  },
  {
    "lesson": "braking-hard",
    "block": "steer-speed-typed",
    "type": "TypeIn",
    "weight": 3,
    "hash": "b20aa983f7b3",
    "skills": [
      "evasive-steering"
    ]
  },
  {
    "lesson": "braking-hard",
    "block": "push-pull",
    "type": "Choice",
    "weight": 3,
    "hash": "ef83adb19388",
    "skills": [
      "evasive-steering"
    ]
  },
  {
    "lesson": "when-the-car-fails",
    "block": "blowout",
    "type": "Choice",
    "weight": 3,
    "hash": "48125ff6436a",
    "skills": [
      "tyre-blowout"
    ]
  },
  {
    "lesson": "when-the-car-fails",
    "block": "brakes-fail",
    "type": "Order",
    "weight": 4,
    "hash": "c278de9493ce",
    "skills": [
      "brake-failure"
    ]
  },
  {
    "lesson": "when-the-car-fails",
    "block": "drive-on",
    "type": "TrueFalse",
    "weight": 2,
    "hash": "0c9d60aa9b89",
    "skills": [
      "brake-failure"
    ]
  },
  {
    "lesson": "when-the-car-fails",
    "block": "mix-pump",
    "type": "Choice",
    "weight": 3,
    "hash": "f6b6092d896c",
    "skills": [
      "brake-failure",
      "abs"
    ]
  },
  {
    "lesson": "when-the-car-fails",
    "block": "test-off-tarmac",
    "type": "Choice",
    "weight": 3,
    "hash": "bf9a67408dc5",
    "skills": [
      "off-tarmac"
    ]
  },
  {
    "lesson": "when-the-car-fails",
    "block": "which-match",
    "type": "Match",
    "weight": 4,
    "hash": "83347cf3623f",
    "skills": [
      "brake-failure",
      "tyre-blowout",
      "off-tarmac"
    ]
  },
  {
    "lesson": "stuck-and-in-the-dark",
    "block": "gear-typed",
    "type": "TypeIn",
    "weight": 3,
    "hash": "eaac084518da",
    "skills": [
      "stuck-in-mud"
    ]
  },
  {
    "lesson": "stuck-and-in-the-dark",
    "block": "test-mud",
    "type": "Choice",
    "weight": 3,
    "hash": "f4b61b36f385",
    "skills": [
      "stuck-in-mud"
    ]
  },
  {
    "lesson": "stuck-and-in-the-dark",
    "block": "rock",
    "type": "Order",
    "weight": 4,
    "hash": "02a3288b79f1",
    "skills": [
      "stuck-in-mud"
    ]
  },
  {
    "lesson": "stuck-and-in-the-dark",
    "block": "traction",
    "type": "Sort",
    "weight": 4,
    "hash": "9a88834ca418",
    "skills": [
      "stuck-in-mud"
    ]
  },
  {
    "lesson": "stuck-and-in-the-dark",
    "block": "lights-die",
    "type": "Choice",
    "weight": 3,
    "hash": "8a6c27c8e677",
    "skills": [
      "headlight-failure"
    ]
  },
  {
    "lesson": "stuck-and-in-the-dark",
    "block": "no-lights",
    "type": "TrueFalse",
    "weight": 2,
    "hash": "85925308b3aa",
    "skills": [
      "headlight-failure",
      "night-driving"
    ]
  },
  {
    "lesson": "stuck-and-in-the-dark",
    "block": "ask-lights",
    "type": "ExaminerAsks",
    "weight": 2,
    "hash": "1626c42df0d6",
    "skills": [
      "headlight-failure"
    ]
  },
  {
    "lesson": "road-test-bad-conditions",
    "block": "rt-night-boda",
    "type": "HazardTap",
    "weight": 5,
    "hash": "e5115b50b8df",
    "skills": [
      "night-driving",
      "motorcyclists"
    ]
  },
  {
    "lesson": "road-test-bad-conditions",
    "block": "rt-wet-stop",
    "type": "StoppingDistanceLab",
    "weight": 5,
    "hash": "269d6ee40d9a",
    "skills": [
      "rain",
      "braking-distance"
    ]
  },
  {
    "lesson": "road-test-bad-conditions",
    "block": "rt-unlit",
    "type": "Choice",
    "weight": 3,
    "hash": "fe1b983aa4ff",
    "skills": [
      "night-driving"
    ]
  },
  {
    "lesson": "road-test-bad-conditions",
    "block": "rt-full-beam",
    "type": "TrueFalse",
    "weight": 2,
    "hash": "df9e0238dd19",
    "skills": [
      "dazzle"
    ]
  },
  {
    "lesson": "road-test-bad-conditions",
    "block": "rt-law-reach",
    "type": "FillBlank",
    "weight": 3,
    "hash": "c4045590a456",
    "skills": [
      "night-driving"
    ]
  },
  {
    "lesson": "road-test-bad-conditions",
    "block": "rt-first-minutes",
    "type": "Choice",
    "weight": 3,
    "hash": "41b03a0c9ba5",
    "skills": [
      "rain"
    ]
  },
  {
    "lesson": "road-test-bad-conditions",
    "block": "rt-deep-water",
    "type": "Choice",
    "weight": 3,
    "hash": "4ea500c6f29d",
    "skills": [
      "rain"
    ]
  },
  {
    "lesson": "road-test-bad-conditions",
    "block": "rt-aquaplane-cause",
    "type": "Choice",
    "weight": 3,
    "hash": "0a5eb90ee9d3",
    "skills": [
      "aquaplaning"
    ]
  },
  {
    "lesson": "road-test-bad-conditions",
    "block": "rt-fog-lorry",
    "type": "Choice",
    "weight": 3,
    "hash": "8a58ed28fb62",
    "skills": [
      "fog"
    ]
  },
  {
    "lesson": "road-test-bad-conditions",
    "block": "rt-fog-wait",
    "type": "TrueFalse",
    "weight": 2,
    "hash": "a368c12e3459",
    "skills": [
      "fog"
    ]
  },
  {
    "lesson": "road-test-bad-conditions",
    "block": "rt-front-skid",
    "type": "Choice",
    "weight": 3,
    "hash": "ddae2014ecc4",
    "skills": [
      "skids"
    ]
  },
  {
    "lesson": "road-test-bad-conditions",
    "block": "rt-skid-steer",
    "type": "TrueFalse",
    "weight": 2,
    "hash": "dbf24d66fbfa",
    "skills": [
      "skids"
    ]
  },
  {
    "lesson": "road-test-bad-conditions",
    "block": "rt-threshold",
    "type": "Choice",
    "weight": 3,
    "hash": "0ff97236222c",
    "skills": [
      "threshold-braking"
    ]
  },
  {
    "lesson": "road-test-bad-conditions",
    "block": "rt-abs-pump",
    "type": "TrueFalse",
    "weight": 2,
    "hash": "5024fcdec37b",
    "skills": [
      "abs"
    ]
  },
  {
    "lesson": "road-test-bad-conditions",
    "block": "rt-goat",
    "type": "Choice",
    "weight": 3,
    "hash": "fb4133dd8075",
    "skills": [
      "evasive-steering"
    ]
  },
  {
    "lesson": "road-test-bad-conditions",
    "block": "rt-pump-failed",
    "type": "Choice",
    "weight": 3,
    "hash": "6dee4b07f2f1",
    "skills": [
      "brake-failure"
    ]
  },
  {
    "lesson": "road-test-bad-conditions",
    "block": "rt-blowout-lights",
    "type": "FillBlank",
    "weight": 3,
    "hash": "a84b3232cc17",
    "skills": [
      "tyre-blowout"
    ]
  },
  {
    "lesson": "road-test-bad-conditions",
    "block": "rt-steer-back",
    "type": "Choice",
    "weight": 3,
    "hash": "1f72e44e8e59",
    "skills": [
      "off-tarmac"
    ]
  },
  {
    "lesson": "road-test-bad-conditions",
    "block": "rt-mud",
    "type": "Sort",
    "weight": 4,
    "hash": "ca5d17f96fd7",
    "skills": [
      "stuck-in-mud"
    ]
  },
  {
    "lesson": "road-test-bad-conditions",
    "block": "rt-lights-gone",
    "type": "Choice",
    "weight": 3,
    "hash": "140c8f06ea52",
    "skills": [
      "headlight-failure"
    ]
  },
  {
    "lesson": "road-test-bad-conditions",
    "block": "rt-dirty-lights",
    "type": "Choice",
    "weight": 3,
    "hash": "731be00654aa",
    "skills": [
      "dust"
    ]
  },
  {
    "lesson": "road-test-bad-conditions",
    "block": "rt-slippery",
    "type": "Choice",
    "weight": 3,
    "hash": "7677aec1a2b2",
    "skills": [
      "warning-signs",
      "skids"
    ]
  },
  {
    "lesson": "road-test-bad-conditions",
    "block": "rt-look",
    "type": "Choice",
    "weight": 3,
    "hash": "1614edf3648e",
    "skills": [
      "scan-ahead"
    ]
  },
  {
    "lesson": "road-test-bad-conditions",
    "block": "rt-what-now",
    "type": "Match",
    "weight": 4,
    "hash": "6496558557d4",
    "skills": [
      "dazzle",
      "fog",
      "aquaplaning",
      "skids",
      "abs",
      "headlight-failure"
    ]
  },
  {
    "lesson": "walk-around",
    "block": "tyre-checks",
    "type": "Choice",
    "weight": 3,
    "hash": "214ce15c8499",
    "skills": [
      "exterior-checks"
    ]
  },
  {
    "lesson": "walk-around",
    "block": "over-inflated",
    "type": "TrueFalse",
    "weight": 2,
    "hash": "18f33dc497bf",
    "skills": [
      "exterior-checks"
    ]
  },
  {
    "lesson": "walk-around",
    "block": "reverse-lights",
    "type": "Choice",
    "weight": 3,
    "hash": "3b7d62650570",
    "skills": [
      "exterior-checks"
    ]
  },
  {
    "lesson": "walk-around",
    "block": "kit-or-papers",
    "type": "Sort",
    "weight": 4,
    "hash": "653523c37253",
    "skills": [
      "exterior-checks"
    ]
  },
  {
    "lesson": "walk-around",
    "block": "test-exterior",
    "type": "Choice",
    "weight": 3,
    "hash": "cb6d0dc1a7ce",
    "skills": [
      "exterior-checks"
    ]
  },
  {
    "lesson": "walk-around",
    "block": "drive-or-fix",
    "type": "Swipe",
    "weight": 4,
    "hash": "cd7392795617",
    "skills": [
      "exterior-checks"
    ]
  },
  {
    "lesson": "checks-from-the-seat",
    "block": "brakes",
    "type": "Choice",
    "weight": 3,
    "hash": "765aee8efcce",
    "skills": [
      "interior-checks"
    ]
  },
  {
    "lesson": "checks-from-the-seat",
    "block": "steering",
    "type": "Choice",
    "weight": 3,
    "hash": "4966cf5bbe98",
    "skills": [
      "interior-checks"
    ]
  },
  {
    "lesson": "checks-from-the-seat",
    "block": "would-catch",
    "type": "Match",
    "weight": 4,
    "hash": "45470ede2ad8",
    "skills": [
      "under-the-bonnet"
    ]
  },
  {
    "lesson": "checks-from-the-seat",
    "block": "brake-fluid",
    "type": "Choice",
    "weight": 3,
    "hash": "4d44b37d3f2a",
    "skills": [
      "under-the-bonnet",
      "warning-lights"
    ]
  },
  {
    "lesson": "checks-from-the-seat",
    "block": "out-or-in",
    "type": "Swipe",
    "weight": 4,
    "hash": "d33dfa05d736",
    "skills": [
      "interior-checks",
      "exterior-checks"
    ]
  },
  {
    "lesson": "checks-from-the-seat",
    "block": "inside-list",
    "type": "Choice",
    "weight": 3,
    "hash": "fbb696d666fd",
    "skills": [
      "interior-checks",
      "under-the-bonnet"
    ]
  },
  {
    "lesson": "symptom-cause-fix",
    "block": "where",
    "type": "Sort",
    "weight": 4,
    "hash": "3115e61b38e7",
    "skills": [
      "faults"
    ]
  },
  {
    "lesson": "symptom-cause-fix",
    "block": "shake",
    "type": "Choice",
    "weight": 3,
    "hash": "77a91367435a",
    "skills": [
      "faults"
    ]
  },
  {
    "lesson": "symptom-cause-fix",
    "block": "hose",
    "type": "Choice",
    "weight": 3,
    "hash": "ff52cf3585aa",
    "skills": [
      "faults",
      "temperature-gauge"
    ]
  },
  {
    "lesson": "symptom-cause-fix",
    "block": "fix-or-help",
    "type": "Swipe",
    "weight": 4,
    "hash": "e252b9a936d7",
    "skills": [
      "faults"
    ]
  },
  {
    "lesson": "symptom-cause-fix",
    "block": "pm-what",
    "type": "Choice",
    "weight": 3,
    "hash": "a0684855c41a",
    "skills": [
      "preventive-maintenance"
    ]
  },
  {
    "lesson": "symptom-cause-fix",
    "block": "pm-schedule",
    "type": "Choice",
    "weight": 3,
    "hash": "5b237601dddc",
    "skills": [
      "preventive-maintenance"
    ]
  },
  {
    "lesson": "loads-and-limits",
    "block": "may-or-not",
    "type": "Swipe",
    "weight": 4,
    "hash": "905cd37faa46",
    "skills": [
      "class-b-limits",
      "towing"
    ]
  },
  {
    "lesson": "loads-and-limits",
    "block": "b1",
    "type": "Choice",
    "weight": 3,
    "hash": "5542c6c657be",
    "skills": [
      "class-b-limits"
    ]
  },
  {
    "lesson": "loads-and-limits",
    "block": "load-where",
    "type": "Choice",
    "weight": 3,
    "hash": "88108b21b45b",
    "skills": [
      "loading"
    ]
  },
  {
    "lesson": "loads-and-limits",
    "block": "roof",
    "type": "TrueFalse",
    "weight": 2,
    "hash": "ab7e971472bc",
    "skills": [
      "loading"
    ]
  },
  {
    "lesson": "loads-and-limits",
    "block": "towing-speed",
    "type": "TypeIn",
    "weight": 3,
    "hash": "6b698667c657",
    "skills": [
      "towing",
      "speed-limits"
    ]
  },
  {
    "lesson": "loads-and-limits",
    "block": "weight-sign",
    "type": "Choice",
    "weight": 3,
    "hash": "0c8216c60508",
    "skills": [
      "loading"
    ]
  },
  {
    "lesson": "loads-and-limits",
    "block": "ask-class-b",
    "type": "ExaminerAsks",
    "weight": 2,
    "hash": "ca0da8dec9b8",
    "skills": [
      "class-b-limits"
    ]
  },
  {
    "lesson": "road-test-your-car",
    "block": "rt-worn-tyres",
    "type": "PredictScene",
    "weight": 5,
    "hash": "fb06d78a05b4",
    "skills": [
      "exterior-checks",
      "braking-distance"
    ]
  },
  {
    "lesson": "road-test-your-car",
    "block": "rt-dead-indicator",
    "type": "PredictScene",
    "weight": 5,
    "hash": "ddb266ab0a33",
    "skills": [
      "interior-checks",
      "vehicle-lights"
    ]
  },
  {
    "lesson": "road-test-your-car",
    "block": "rt-when-inspect",
    "type": "Choice",
    "weight": 3,
    "hash": "8c8807cd1959",
    "skills": [
      "exterior-checks"
    ]
  },
  {
    "lesson": "road-test-your-car",
    "block": "rt-out-in",
    "type": "Swipe",
    "weight": 4,
    "hash": "32137f602978",
    "skills": [
      "exterior-checks",
      "interior-checks"
    ]
  },
  {
    "lesson": "road-test-your-car",
    "block": "rt-spare",
    "type": "TrueFalse",
    "weight": 2,
    "hash": "0fe879ecef8b",
    "skills": [
      "exterior-checks"
    ]
  },
  {
    "lesson": "road-test-your-car",
    "block": "rt-paperwork",
    "type": "Choice",
    "weight": 3,
    "hash": "9d3f28c9ef9d",
    "skills": [
      "exterior-checks"
    ]
  },
  {
    "lesson": "road-test-your-car",
    "block": "rt-wipers",
    "type": "Choice",
    "weight": 3,
    "hash": "a5edc9f62071",
    "skills": [
      "exterior-checks"
    ]
  },
  {
    "lesson": "road-test-your-car",
    "block": "rt-brake-check",
    "type": "FillBlank",
    "weight": 3,
    "hash": "178d5bdca1b7",
    "skills": [
      "interior-checks"
    ]
  },
  {
    "lesson": "road-test-your-car",
    "block": "rt-heavy-steering",
    "type": "Choice",
    "weight": 3,
    "hash": "ae0580554234",
    "skills": [
      "faults"
    ]
  },
  {
    "lesson": "road-test-your-car",
    "block": "rt-headlamp",
    "type": "Choice",
    "weight": 3,
    "hash": "6016e0aefba7",
    "skills": [
      "faults"
    ]
  },
  {
    "lesson": "road-test-your-car",
    "block": "rt-misfire",
    "type": "Choice",
    "weight": 3,
    "hash": "05179d457226",
    "skills": [
      "faults"
    ]
  },
  {
    "lesson": "road-test-your-car",
    "block": "rt-fan-fuse",
    "type": "TrueFalse",
    "weight": 2,
    "hash": "2587dd3f5202",
    "skills": [
      "faults",
      "temperature-gauge"
    ]
  },
  {
    "lesson": "road-test-your-car",
    "block": "rt-pm",
    "type": "Choice",
    "weight": 3,
    "hash": "755fca369859",
    "skills": [
      "preventive-maintenance"
    ]
  },
  {
    "lesson": "road-test-your-car",
    "block": "rt-driver-decides",
    "type": "TrueFalse",
    "weight": 2,
    "hash": "7d3db01fbd34",
    "skills": [
      "preventive-maintenance"
    ]
  },
  {
    "lesson": "road-test-your-car",
    "block": "rt-passengers",
    "type": "FillBlank",
    "weight": 3,
    "hash": "e0c39eac703d",
    "skills": [
      "class-b-limits"
    ]
  },
  {
    "lesson": "road-test-your-car",
    "block": "rt-b2",
    "type": "Choice",
    "weight": 3,
    "hash": "9aa98856f535",
    "skills": [
      "class-b-limits"
    ]
  },
  {
    "lesson": "road-test-your-car",
    "block": "rt-trailer",
    "type": "TypeIn",
    "weight": 3,
    "hash": "f23cdb1230f5",
    "skills": [
      "class-b-limits",
      "towing"
    ]
  },
  {
    "lesson": "road-test-your-car",
    "block": "rt-load",
    "type": "Choice",
    "weight": 3,
    "hash": "a2b938674c08",
    "skills": [
      "loading"
    ]
  },
  {
    "lesson": "road-test-your-car",
    "block": "rt-gross",
    "type": "TrueFalse",
    "weight": 2,
    "hash": "3fece324b302",
    "skills": [
      "class-b-limits"
    ]
  },
  {
    "lesson": "make-it-safe",
    "block": "dangers",
    "type": "Swipe",
    "weight": 4,
    "hash": "0f3052b983a7",
    "skills": [
      "scene-safety"
    ]
  },
  {
    "lesson": "make-it-safe",
    "block": "place-triangles",
    "type": "TriangleLab",
    "weight": 4,
    "hash": "7e4b482cab65",
    "skills": [
      "triangles"
    ]
  },
  {
    "lesson": "make-it-safe",
    "block": "bend",
    "type": "Choice",
    "weight": 3,
    "hash": "fe5079b0ce38",
    "skills": [
      "triangles"
    ]
  },
  {
    "lesson": "make-it-safe",
    "block": "test-triangles",
    "type": "Choice",
    "weight": 3,
    "hash": "25c442205da6",
    "skills": [
      "triangles"
    ]
  },
  {
    "lesson": "make-it-safe",
    "block": "who-moves",
    "type": "Choice",
    "weight": 3,
    "hash": "66c8774554fa",
    "skills": [
      "scene-safety",
      "moving-casualties"
    ]
  },
  {
    "lesson": "make-it-safe",
    "block": "first-steps",
    "type": "Order",
    "weight": 4,
    "hash": "8a0e0e4f3d3e",
    "skills": [
      "scene-safety",
      "triangles"
    ]
  },
  {
    "lesson": "calling-for-help",
    "block": "numbers",
    "type": "TypeIn",
    "weight": 3,
    "hash": "9178f801ba2f",
    "skills": [
      "emergency-call"
    ]
  },
  {
    "lesson": "calling-for-help",
    "block": "others",
    "type": "Choice",
    "weight": 3,
    "hash": "9ec3122bc2e6",
    "skills": [
      "emergency-call"
    ]
  },
  {
    "lesson": "calling-for-help",
    "block": "the-call",
    "type": "Order",
    "weight": 4,
    "hash": "244be1e68518",
    "skills": [
      "emergency-call"
    ]
  },
  {
    "lesson": "calling-for-help",
    "block": "where",
    "type": "Choice",
    "weight": 3,
    "hash": "b98f4d56a39e",
    "skills": [
      "emergency-call"
    ]
  },
  {
    "lesson": "calling-for-help",
    "block": "test-stay",
    "type": "Choice",
    "weight": 3,
    "hash": "db978c392f6a",
    "skills": [
      "emergency-call"
    ]
  },
  {
    "lesson": "calling-for-help",
    "block": "tell-or-not",
    "type": "Swipe",
    "weight": 4,
    "hash": "9cd982b785d6",
    "skills": [
      "emergency-call"
    ]
  },
  {
    "lesson": "dr-abc",
    "block": "ask-dr",
    "type": "ExaminerAsks",
    "weight": 2,
    "hash": "8fda35c07698",
    "skills": [
      "dr-abc"
    ]
  },
  {
    "lesson": "dr-abc",
    "block": "airway",
    "type": "Choice",
    "weight": 3,
    "hash": "f8ab7c9aac0e",
    "skills": [
      "dr-abc"
    ]
  },
  {
    "lesson": "dr-abc",
    "block": "gasping",
    "type": "Choice",
    "weight": 3,
    "hash": "a0e86506a913",
    "skills": [
      "cpr",
      "dr-abc"
    ]
  },
  {
    "lesson": "dr-abc",
    "block": "untrained",
    "type": "Choice",
    "weight": 3,
    "hash": "0b73317d9e5a",
    "skills": [
      "cpr"
    ]
  },
  {
    "lesson": "dr-abc",
    "block": "push-rhythm",
    "type": "CprRhythm",
    "weight": 4,
    "hash": "dbfed49c6eb5",
    "skills": [
      "cpr"
    ]
  },
  {
    "lesson": "dr-abc",
    "block": "dr-abc",
    "type": "Order",
    "weight": 4,
    "hash": "a3a4687419cd",
    "skills": [
      "dr-abc"
    ]
  },
  {
    "lesson": "dr-abc",
    "block": "test-not-breathing",
    "type": "Choice",
    "weight": 3,
    "hash": "20d21a8027e8",
    "skills": [
      "cpr",
      "dr-abc"
    ]
  },
  {
    "lesson": "bleeding-burns-shock",
    "block": "ten-minutes",
    "type": "Choice",
    "weight": 3,
    "hash": "0914c234ce96",
    "skills": [
      "bleeding"
    ]
  },
  {
    "lesson": "bleeding-burns-shock",
    "block": "burn",
    "type": "Choice",
    "weight": 3,
    "hash": "c83b7ad578b5",
    "skills": [
      "burns"
    ]
  },
  {
    "lesson": "bleeding-burns-shock",
    "block": "burn-time",
    "type": "TypeIn",
    "weight": 3,
    "hash": "ac533f7cd00a",
    "skills": [
      "burns"
    ]
  },
  {
    "lesson": "bleeding-burns-shock",
    "block": "shock-signs",
    "type": "Swipe",
    "weight": 4,
    "hash": "04985eea1a89",
    "skills": [
      "shock"
    ]
  },
  {
    "lesson": "bleeding-burns-shock",
    "block": "shock-care",
    "type": "Choice",
    "weight": 3,
    "hash": "d146bc62fd54",
    "skills": [
      "shock"
    ]
  },
  {
    "lesson": "bleeding-burns-shock",
    "block": "test-late-shock",
    "type": "Choice",
    "weight": 3,
    "hash": "2fddbf4fb993",
    "skills": [
      "shock"
    ]
  },
  {
    "lesson": "recovery-and-reporting",
    "block": "who-recovery",
    "type": "Choice",
    "weight": 3,
    "hash": "c60bc4521149",
    "skills": [
      "recovery-position",
      "cpr"
    ]
  },
  {
    "lesson": "recovery-and-reporting",
    "block": "roll",
    "type": "Order",
    "weight": 4,
    "hash": "dc305ab7be0c",
    "skills": [
      "recovery-position"
    ]
  },
  {
    "lesson": "recovery-and-reporting",
    "block": "mix-stops-breathing",
    "type": "Choice",
    "weight": 3,
    "hash": "1a7212ff54d6",
    "skills": [
      "cpr",
      "recovery-position"
    ]
  },
  {
    "lesson": "recovery-and-reporting",
    "block": "after",
    "type": "Swipe",
    "weight": 4,
    "hash": "fcdf6197a908",
    "skills": [
      "reporting-crashes"
    ]
  },
  {
    "lesson": "recovery-and-reporting",
    "block": "must-report",
    "type": "Choice",
    "weight": 3,
    "hash": "ee9ccd3cc6ca",
    "skills": [
      "reporting-crashes"
    ]
  },
  {
    "lesson": "recovery-and-reporting",
    "block": "test-dog",
    "type": "Choice",
    "weight": 3,
    "hash": "2fad7e3b0918",
    "skills": [
      "reporting-crashes"
    ]
  },
  {
    "lesson": "road-test-at-a-crash",
    "block": "rt-first-thing",
    "type": "Choice",
    "weight": 3,
    "hash": "1495fdf5ffef",
    "skills": [
      "scene-safety"
    ]
  },
  {
    "lesson": "road-test-at-a-crash",
    "block": "rt-onlookers",
    "type": "HazardTap",
    "weight": 5,
    "hash": "f8ce2da3298d",
    "skills": [
      "scene-safety",
      "pedestrians"
    ]
  },
  {
    "lesson": "road-test-at-a-crash",
    "block": "rt-triangle-ahead",
    "type": "TrueFalse",
    "weight": 2,
    "hash": "684b140fd90d",
    "skills": [
      "triangles"
    ]
  },
  {
    "lesson": "road-test-at-a-crash",
    "block": "rt-triangle-distance",
    "type": "TypeIn",
    "weight": 3,
    "hash": "1f9a23c1f6c0",
    "skills": [
      "triangles"
    ]
  },
  {
    "lesson": "road-test-at-a-crash",
    "block": "rt-triangle-50",
    "type": "StoppingDistanceLab",
    "weight": 5,
    "hash": "5bdfc1da792c",
    "skills": [
      "triangles",
      "stopping-distance"
    ]
  },
  {
    "lesson": "road-test-at-a-crash",
    "block": "rt-numbers",
    "type": "Sort",
    "weight": 4,
    "hash": "cf46b290b76b",
    "skills": [
      "emergency-call"
    ]
  },
  {
    "lesson": "road-test-at-a-crash",
    "block": "rt-landmark",
    "type": "Choice",
    "weight": 3,
    "hash": "cd131d342958",
    "skills": [
      "emergency-call"
    ]
  },
  {
    "lesson": "road-test-at-a-crash",
    "block": "rt-after-danger",
    "type": "Choice",
    "weight": 3,
    "hash": "c527fbfa9284",
    "skills": [
      "dr-abc"
    ]
  },
  {
    "lesson": "road-test-at-a-crash",
    "block": "rt-cpr-depth",
    "type": "Choice",
    "weight": 3,
    "hash": "040aa9a53a58",
    "skills": [
      "cpr"
    ]
  },
  {
    "lesson": "road-test-at-a-crash",
    "block": "rt-cpr-rate",
    "type": "FillBlank",
    "weight": 3,
    "hash": "ae55ae830b36",
    "skills": [
      "cpr"
    ]
  },
  {
    "lesson": "road-test-at-a-crash",
    "block": "rt-finger-sweep",
    "type": "TrueFalse",
    "weight": 2,
    "hash": "91fb1d30300a",
    "skills": [
      "dr-abc"
    ]
  },
  {
    "lesson": "road-test-at-a-crash",
    "block": "rt-helmet",
    "type": "Choice",
    "weight": 3,
    "hash": "638954cc6d5a",
    "skills": [
      "moving-casualties"
    ]
  },
  {
    "lesson": "road-test-at-a-crash",
    "block": "rt-soaking",
    "type": "Choice",
    "weight": 3,
    "hash": "895d07094e65",
    "skills": [
      "bleeding"
    ]
  },
  {
    "lesson": "road-test-at-a-crash",
    "block": "rt-butter",
    "type": "TrueFalse",
    "weight": 2,
    "hash": "4bc489fd169f",
    "skills": [
      "burns"
    ]
  },
  {
    "lesson": "road-test-at-a-crash",
    "block": "rt-shock-drink",
    "type": "Choice",
    "weight": 3,
    "hash": "6946c78dd132",
    "skills": [
      "shock"
    ]
  },
  {
    "lesson": "road-test-at-a-crash",
    "block": "rt-recovery-or-cpr",
    "type": "Swipe",
    "weight": 4,
    "hash": "bad793e5bc7c",
    "skills": [
      "recovery-position",
      "cpr"
    ]
  },
  {
    "lesson": "road-test-at-a-crash",
    "block": "rt-cow",
    "type": "Choice",
    "weight": 3,
    "hash": "84b1ad33da00",
    "skills": [
      "reporting-crashes"
    ]
  },
  {
    "lesson": "road-test-at-a-crash",
    "block": "rt-move-him",
    "type": "Choice",
    "weight": 3,
    "hash": "bf919afb3287",
    "skills": [
      "moving-casualties"
    ]
  },
  {
    "lesson": "road-test-at-a-crash",
    "block": "rt-five-minutes",
    "type": "TrueFalse",
    "weight": 2,
    "hash": "c96de44ed0b3",
    "skills": [
      "bleeding"
    ]
  },
  {
    "lesson": "road-test-at-a-crash",
    "block": "rt-pull-out",
    "type": "TrueFalse",
    "weight": 2,
    "hash": "9f376ace4d00",
    "skills": [
      "moving-casualties"
    ]
  },
  {
    "lesson": "act-and-code",
    "block": "rules-are-law",
    "type": "Choice",
    "weight": 3,
    "hash": "9831fbf36154",
    "skills": [
      "act-vs-code"
    ]
  },
  {
    "lesson": "act-and-code",
    "block": "in-court",
    "type": "Choice",
    "weight": 3,
    "hash": "1902dccc5b86",
    "skills": [
      "act-vs-code"
    ]
  },
  {
    "lesson": "act-and-code",
    "block": "code-offence",
    "type": "TrueFalse",
    "weight": 2,
    "hash": "b11a5f1de458",
    "skills": [
      "act-vs-code"
    ]
  },
  {
    "lesson": "act-and-code",
    "block": "what-is-a-road",
    "type": "Choice",
    "weight": 3,
    "hash": "d3ca6470accd",
    "skills": [
      "definitions"
    ]
  },
  {
    "lesson": "act-and-code",
    "block": "act-or-code",
    "type": "Swipe",
    "weight": 4,
    "hash": "09c2871f507c",
    "skills": [
      "act-vs-code"
    ]
  },
  {
    "lesson": "act-and-code",
    "block": "test-code",
    "type": "Choice",
    "weight": 3,
    "hash": "4d1cf64dd45c",
    "skills": [
      "act-vs-code"
    ]
  },
  {
    "lesson": "pdl-and-l-plates",
    "block": "who-sits",
    "type": "Choice",
    "weight": 3,
    "hash": "0d80cbb6b325",
    "skills": [
      "pdl"
    ]
  },
  {
    "lesson": "pdl-and-l-plates",
    "block": "test-l-plates",
    "type": "Choice",
    "weight": 3,
    "hash": "3269ba391b1e",
    "skills": [
      "l-plates"
    ]
  },
  {
    "lesson": "pdl-and-l-plates",
    "block": "no-plates-fine",
    "type": "TypeIn",
    "weight": 3,
    "hash": "f25f041394a4",
    "skills": [
      "l-plates"
    ]
  },
  {
    "lesson": "pdl-and-l-plates",
    "block": "free-lift",
    "type": "TrueFalse",
    "weight": 2,
    "hash": "40a22d433db7",
    "skills": [
      "pdl"
    ]
  },
  {
    "lesson": "pdl-and-l-plates",
    "block": "runs-out",
    "type": "Choice",
    "weight": 3,
    "hash": "b7e36920e576",
    "skills": [
      "pdl"
    ]
  },
  {
    "lesson": "pdl-and-l-plates",
    "block": "allowed",
    "type": "Swipe",
    "weight": 4,
    "hash": "030ca2bb9574",
    "skills": [
      "pdl",
      "l-plates"
    ]
  },
  {
    "lesson": "licence-classes",
    "block": "friends-probox",
    "type": "Choice",
    "weight": 3,
    "hash": "5efd8c0d3d69",
    "skills": [
      "licence-classes"
    ]
  },
  {
    "lesson": "licence-classes",
    "block": "b2-auto",
    "type": "TrueFalse",
    "weight": 2,
    "hash": "5c87d4f59013",
    "skills": [
      "licence-classes"
    ]
  },
  {
    "lesson": "licence-classes",
    "block": "b3-age",
    "type": "TypeIn",
    "weight": 3,
    "hash": "d2faa2d164d1",
    "skills": [
      "licence-classes"
    ]
  },
  {
    "lesson": "licence-classes",
    "block": "minibus",
    "type": "Choice",
    "weight": 3,
    "hash": "eafbdc2fafaf",
    "skills": [
      "licence-classes",
      "class-b-limits"
    ]
  },
  {
    "lesson": "licence-classes",
    "block": "which-b",
    "type": "Sort",
    "weight": 4,
    "hash": "1e62b24dca12",
    "skills": [
      "licence-classes"
    ]
  },
  {
    "lesson": "licence-classes",
    "block": "test-b1",
    "type": "Choice",
    "weight": 3,
    "hash": "0e6a663b882f",
    "skills": [
      "licence-classes"
    ]
  },
  {
    "lesson": "documents-and-fines",
    "block": "carry-what",
    "type": "Choice",
    "weight": 3,
    "hash": "8cf0706f26d0",
    "skills": [
      "documents"
    ]
  },
  {
    "lesson": "documents-and-fines",
    "block": "test-produce",
    "type": "Choice",
    "weight": 3,
    "hash": "7c6030840728",
    "skills": [
      "documents"
    ]
  },
  {
    "lesson": "documents-and-fines",
    "block": "fines",
    "type": "Sort",
    "weight": 4,
    "hash": "853938e33bd9",
    "skills": [
      "instant-fines"
    ]
  },
  {
    "lesson": "documents-and-fines",
    "block": "speeding",
    "type": "Choice",
    "weight": 3,
    "hash": "ca9fdb5c235f",
    "skills": [
      "instant-fines",
      "speed-limits"
    ]
  },
  {
    "lesson": "documents-and-fines",
    "block": "deny",
    "type": "Choice",
    "weight": 3,
    "hash": "6bab9b30cf71",
    "skills": [
      "instant-fines"
    ]
  },
  {
    "lesson": "documents-and-fines",
    "block": "paperwork",
    "type": "Swipe",
    "weight": 4,
    "hash": "60d4f6b12fa1",
    "skills": [
      "documents"
    ]
  },
  {
    "lesson": "people-and-goods",
    "block": "hazardous",
    "type": "Swipe",
    "weight": 4,
    "hash": "d8dcf3a0ae1a",
    "skills": [
      "hazmat"
    ]
  },
  {
    "lesson": "people-and-goods",
    "block": "goods-limit",
    "type": "TrueFalse",
    "weight": 2,
    "hash": "c270be66d3e7",
    "skills": [
      "carrying-goods"
    ]
  },
  {
    "lesson": "people-and-goods",
    "block": "goods-docs",
    "type": "Choice",
    "weight": 3,
    "hash": "639a42a60509",
    "skills": [
      "carrying-goods"
    ]
  },
  {
    "lesson": "people-and-goods",
    "block": "hours",
    "type": "TypeIn",
    "weight": 3,
    "hash": "210467e3e385",
    "skills": [
      "driving-hours"
    ]
  },
  {
    "lesson": "people-and-goods",
    "block": "gas-job",
    "type": "Choice",
    "weight": 3,
    "hash": "d0e00257d7d0",
    "skills": [
      "hazmat",
      "carrying-goods"
    ]
  },
  {
    "lesson": "people-and-goods",
    "block": "courtesy",
    "type": "Choice",
    "weight": 3,
    "hash": "fedf1c54260b",
    "skills": [
      "customer-care"
    ]
  },
  {
    "lesson": "test-day",
    "block": "parts",
    "type": "Order",
    "weight": 4,
    "hash": "c01678501724",
    "skills": [
      "test-day"
    ]
  },
  {
    "lesson": "test-day",
    "block": "bring",
    "type": "Choice",
    "weight": 3,
    "hash": "49ddfd0112c6",
    "skills": [
      "documents",
      "l-plates"
    ]
  },
  {
    "lesson": "test-day",
    "block": "after-pass",
    "type": "Choice",
    "weight": 3,
    "hash": "6a7441ec4797",
    "skills": [
      "test-day"
    ]
  },
  {
    "lesson": "test-day",
    "block": "mix-move-off",
    "type": "Choice",
    "weight": 3,
    "hash": "78bf6a074ebc",
    "skills": [
      "blind-spot",
      "test-day"
    ]
  },
  {
    "lesson": "test-day",
    "block": "ask-keep-left",
    "type": "ExaminerAsks",
    "weight": 2,
    "hash": "5450398d031d",
    "skills": [
      "keep-left",
      "oral-practice"
    ]
  },
  {
    "lesson": "test-day",
    "block": "ask-road",
    "type": "ExaminerAsks",
    "weight": 2,
    "hash": "b96b6eb9b92a",
    "skills": [
      "definitions",
      "oral-practice"
    ]
  },
  {
    "lesson": "test-day",
    "block": "ask-shapes",
    "type": "ExaminerAsks",
    "weight": 2,
    "hash": "694fb912bd29",
    "skills": [
      "sign-shapes",
      "oral-practice"
    ]
  },
  {
    "lesson": "test-day",
    "block": "ask-amber",
    "type": "ExaminerAsks",
    "weight": 2,
    "hash": "a8013c8b2858",
    "skills": [
      "amber-light",
      "oral-practice"
    ]
  },
  {
    "lesson": "test-day",
    "block": "ask-triangles",
    "type": "ExaminerAsks",
    "weight": 2,
    "hash": "ed064f0adc0e",
    "skills": [
      "triangles",
      "oral-practice"
    ]
  },
  {
    "lesson": "test-day",
    "block": "ask-emergency",
    "type": "ExaminerAsks",
    "weight": 2,
    "hash": "c4b7acb3e913",
    "skills": [
      "emergency-call",
      "oral-practice"
    ]
  },
  {
    "lesson": "road-test-licence-and-test",
    "block": "rt-code-in-court",
    "type": "TrueFalse",
    "weight": 2,
    "hash": "e86ba5e41040",
    "skills": [
      "act-vs-code"
    ]
  },
  {
    "lesson": "road-test-licence-and-test",
    "block": "rt-car-park",
    "type": "Choice",
    "weight": 3,
    "hash": "27f8793e4b39",
    "skills": [
      "definitions"
    ]
  },
  {
    "lesson": "road-test-licence-and-test",
    "block": "rt-sets-fines",
    "type": "Choice",
    "weight": 3,
    "hash": "86797ad66a6f",
    "skills": [
      "act-vs-code"
    ]
  },
  {
    "lesson": "road-test-licence-and-test",
    "block": "rt-pdl-companion",
    "type": "Choice",
    "weight": 3,
    "hash": "8fe81067bebf",
    "skills": [
      "pdl"
    ]
  },
  {
    "lesson": "road-test-licence-and-test",
    "block": "rt-pdl-renew",
    "type": "FillBlank",
    "weight": 3,
    "hash": "58993fe74e77",
    "skills": [
      "pdl"
    ]
  },
  {
    "lesson": "road-test-licence-and-test",
    "block": "rt-plates-others",
    "type": "TrueFalse",
    "weight": 2,
    "hash": "73032bcb5f16",
    "skills": [
      "l-plates"
    ]
  },
  {
    "lesson": "road-test-licence-and-test",
    "block": "rt-pdl-fare",
    "type": "Choice",
    "weight": 3,
    "hash": "2cbda760c7eb",
    "skills": [
      "pdl"
    ]
  },
  {
    "lesson": "road-test-licence-and-test",
    "block": "rt-classes",
    "type": "Match",
    "weight": 4,
    "hash": "84a2c1ebb7d2",
    "skills": [
      "licence-classes"
    ]
  },
  {
    "lesson": "road-test-licence-and-test",
    "block": "rt-luggage",
    "type": "Choice",
    "weight": 3,
    "hash": "9a9f2159f572",
    "skills": [
      "carrying-goods"
    ]
  },
  {
    "lesson": "road-test-licence-and-test",
    "block": "rt-licence-home",
    "type": "Choice",
    "weight": 3,
    "hash": "bdb802059ad1",
    "skills": [
      "documents",
      "instant-fines"
    ]
  },
  {
    "lesson": "road-test-licence-and-test",
    "block": "rt-phone-fine",
    "type": "Choice",
    "weight": 3,
    "hash": "8d6b2ded9b3c",
    "skills": [
      "instant-fines",
      "phone-law"
    ]
  },
  {
    "lesson": "road-test-licence-and-test",
    "block": "rt-court",
    "type": "TrueFalse",
    "weight": 2,
    "hash": "333b81038896",
    "skills": [
      "instant-fines"
    ]
  },
  {
    "lesson": "road-test-licence-and-test",
    "block": "rt-hazmat-classes",
    "type": "TypeIn",
    "weight": 3,
    "hash": "516efa0fd8ae",
    "skills": [
      "hazmat"
    ]
  },
  {
    "lesson": "road-test-licence-and-test",
    "block": "rt-commercial-hours",
    "type": "Choice",
    "weight": 3,
    "hash": "5a1930dbc250",
    "skills": [
      "driving-hours"
    ]
  },
  {
    "lesson": "road-test-licence-and-test",
    "block": "rt-tired-driver",
    "type": "PredictScene",
    "weight": 5,
    "hash": "9c0bae0330f6",
    "skills": [
      "driving-hours",
      "fatigue"
    ]
  },
  {
    "lesson": "road-test-licence-and-test",
    "block": "rt-board",
    "type": "BoardLanes",
    "weight": 4,
    "hash": "1c80bef48d58",
    "skills": [
      "three-lane-options",
      "test-day"
    ]
  },
  {
    "lesson": "road-test-licence-and-test",
    "block": "rt-cut-off",
    "type": "PredictScene",
    "weight": 5,
    "hash": "9d2d049bdc80",
    "skills": [
      "customer-care",
      "road-rage"
    ]
  },
  {
    "lesson": "road-test-licence-and-test",
    "block": "rt-test-parts",
    "type": "Choice",
    "weight": 3,
    "hash": "bf6fed7cf7b2",
    "skills": [
      "test-day"
    ]
  },
  {
    "lesson": "road-test-licence-and-test",
    "block": "rt-courtesy",
    "type": "Choice",
    "weight": 3,
    "hash": "1c32f92af038",
    "skills": [
      "customer-care"
    ]
  }
];
