// Written by `npm run catalog:build` from supabase/catalog/catalog.json.
// Every live lesson's blocks: id, words' hash, weight. Never edit by hand.
export type LessonBlock = { id: string; hash: string; weight: number };

export const LESSON_BLOCKS: Readonly<Record<string, readonly LessonBlock[]>> = {
  "stop-or-give-way": [
    {
      id: "hook",
      hash: "a3fd86304d0d",
      weight: 5,
    },
    {
      id: "two-signs",
      hash: "7f99c4ea85b2",
      weight: 2,
    },
    {
      id: "must-stop",
      hash: "bb2d8c6aeedf",
      weight: 3,
    },
    {
      id: "give-way-card",
      hash: "ad9c8de2901e",
      weight: 2,
    },
    {
      id: "give-way",
      hash: "66135dc2bad7",
      weight: 5,
    },
    {
      id: "which-sign",
      hash: "aa71a2108897",
      weight: 4,
    },
    {
      id: "right-left-right",
      hash: "79c5f1847da7",
      weight: 2,
    },
    {
      id: "looks",
      hash: "012c23c39fcc",
      weight: 4,
    },
    {
      id: "watch-stop",
      hash: "33c88a20b16c",
      weight: 3,
    },
    {
      id: "gap",
      hash: "6eb53a0386ba",
      weight: 5,
    },
    {
      id: "test-stop",
      hash: "0128d86c9c26",
      weight: 3,
    },
    {
      id: "read-1",
      hash: "a4f822e5be41",
      weight: 1,
    },
  ],
  "red-amber-green": [
    {
      id: "hook",
      hash: "46c751913465",
      weight: 5,
    },
    {
      id: "turns",
      hash: "3f8f5ed3f2fb",
      weight: 2,
    },
    {
      id: "cycle",
      hash: "f2c868becd01",
      weight: 5,
    },
    {
      id: "sequence",
      hash: "b33a525282d7",
      weight: 4,
    },
    {
      id: "before-green",
      hash: "ef8c26f381f0",
      weight: 3,
    },
    {
      id: "amber",
      hash: "3409efa57f78",
      weight: 2,
    },
    {
      id: "amber-far",
      hash: "0088ddd3d709",
      weight: 5,
    },
    {
      id: "amber-too-close",
      hash: "938b28fef3b4",
      weight: 5,
    },
    {
      id: "watch-amber",
      hash: "13721be446b7",
      weight: 3,
    },
    {
      id: "stop-or-go",
      hash: "ca073d8b859c",
      weight: 4,
    },
    {
      id: "test-amber",
      hash: "dfc259880c26",
      weight: 3,
    },
    {
      id: "read-1",
      hash: "ee1131f373f5",
      weight: 1,
    },
  ],
  "lights-are-dead": [
    {
      id: "hook",
      hash: "2f34184a409d",
      weight: 5,
    },
    {
      id: "nobody-green",
      hash: "b69ca9b69166",
      weight: 2,
    },
    {
      id: "looks-empty",
      hash: "e72be7e74144",
      weight: 5,
    },
    {
      id: "wait-for-all",
      hash: "4b8d867e9e58",
      weight: 2,
    },
    {
      id: "steps",
      hash: "9e3791ef6fc4",
      weight: 4,
    },
    {
      id: "go",
      hash: "9261a970556d",
      weight: 5,
    },
    {
      id: "watch-dead",
      hash: "14f2d806591f",
      weight: 3,
    },
    {
      id: "wait-or-go",
      hash: "b934ab9ccce9",
      weight: 4,
    },
    {
      id: "test-blackout",
      hash: "d171e8bfeb2b",
      weight: 3,
    },
    {
      id: "read-1",
      hash: "25a2e2cde4f1",
      weight: 1,
    },
  ],
  "keep-left-and-lines": [
    {
      id: "hook",
      hash: "d10a3a706978",
      weight: 5,
    },
    {
      id: "read-the-line",
      hash: "5534f85dfaaf",
      weight: 2,
    },
    {
      id: "which-side",
      hash: "faa95b8a8f13",
      weight: 3,
    },
    {
      id: "broken-or-continuous",
      hash: "bc5172798d73",
      weight: 2,
    },
    {
      id: "watch-lorry",
      hash: "c3b4b08dbfbf",
      weight: 3,
    },
    {
      id: "pass",
      hash: "d1ccdd73f151",
      weight: 5,
    },
    {
      id: "pass-or-stay",
      hash: "0c88eb9050a4",
      weight: 4,
    },
    {
      id: "test-line",
      hash: "814c8318c0d8",
      weight: 3,
    },
    {
      id: "white-lines",
      hash: "398074ebcfb2",
      weight: 2,
    },
    {
      id: "between-lanes",
      hash: "cd4fd7e8258f",
      weight: 3,
    },
    {
      id: "which-line",
      hash: "24cd81601e88",
      weight: 4,
    },
    {
      id: "read-1",
      hash: "c682218a6e09",
      weight: 1,
    },
  ],
  "crossings-and-kerbs": [
    {
      id: "hook",
      hash: "6e248d2655f2",
      weight: 3,
    },
    {
      id: "kept-clear",
      hash: "15da9449aac8",
      weight: 2,
    },
    {
      id: "at-the-kerb",
      hash: "4d633b074cea",
      weight: 4,
    },
    {
      id: "test-kerb",
      hash: "1b0db4297b6f",
      weight: 3,
    },
    {
      id: "crossing",
      hash: "c5ec7dac7936",
      weight: 2,
    },
    {
      id: "watch-crossing",
      hash: "219b2a580422",
      weight: 3,
    },
    {
      id: "child",
      hash: "c006f7513d4b",
      weight: 4,
    },
    {
      id: "queue",
      hash: "4bf1cf0fa97f",
      weight: 3,
    },
    {
      id: "marshal",
      hash: "6a1ad45e691a",
      weight: 3,
    },
    {
      id: "say-crossing",
      hash: "02e57aabdc29",
      weight: 2,
    },
    {
      id: "not-here",
      hash: "ae024a6e03e4",
      weight: 3,
    },
    {
      id: "read-1",
      hash: "c5a000611d9c",
      weight: 1,
    },
  ],
  "sign-shapes": [
    {
      id: "hook",
      hash: "2a9100913ca1",
      weight: 3,
    },
    {
      id: "shape-first",
      hash: "4e53644f8317",
      weight: 2,
    },
    {
      id: "shape-job",
      hash: "074debe8e5ac",
      weight: 4,
    },
    {
      id: "which-warns",
      hash: "5e9cf0d8699f",
      weight: 3,
    },
    {
      id: "watch-shape",
      hash: "10085ff5b48b",
      weight: 3,
    },
    {
      id: "circle-is-order",
      hash: "55efadb1933a",
      weight: 3,
    },
    {
      id: "own-shapes",
      hash: "85933f21b96b",
      weight: 2,
    },
    {
      id: "triangle-exception",
      hash: "661aa0ff6d7d",
      weight: 2,
    },
    {
      id: "stop-sides",
      hash: "016029f4a13b",
      weight: 3,
    },
    {
      id: "test-triangle",
      hash: "87f81fb0fbde",
      weight: 3,
    },
    {
      id: "read-1",
      hash: "51503f9655d6",
      weight: 1,
    },
  ],
  "must-and-must-not": [
    {
      id: "hook",
      hash: "918ddc5e3026",
      weight: 3,
    },
    {
      id: "red-and-blue",
      hash: "f7fd1b89757e",
      weight: 2,
    },
    {
      id: "must-or-not",
      hash: "080a72fb7037",
      weight: 4,
    },
    {
      id: "pass-left",
      hash: "4c8a0df9d332",
      weight: 3,
    },
    {
      id: "road-closed",
      hash: "3bf7392b480d",
      weight: 3,
    },
    {
      id: "both-the-law",
      hash: "0183d008412c",
      weight: 2,
    },
    {
      id: "watch-circles",
      hash: "c9f65bc253bc",
      weight: 3,
    },
    {
      id: "foot-path",
      hash: "5b179b3ae001",
      weight: 3,
    },
    {
      id: "blue-is-advice",
      hash: "6d6f52c98b03",
      weight: 2,
    },
    {
      id: "order-ends",
      hash: "61377adbe3cc",
      weight: 2,
    },
    {
      id: "end-of-limit",
      hash: "91cf225bcb6c",
      weight: 3,
    },
    {
      id: "read-1",
      hash: "6c8c5ab60492",
      weight: 1,
    },
  ],
  "warning-signs": [
    {
      id: "hook",
      hash: "070e69d0c2cc",
      weight: 5,
    },
    {
      id: "time-to-act",
      hash: "a203276de164",
      weight: 2,
    },
    {
      id: "wait-to-see",
      hash: "79b35ad110a3",
      weight: 2,
    },
    {
      id: "bump",
      hash: "45eafa0abf33",
      weight: 3,
    },
    {
      id: "watch-children",
      hash: "8bcec069b22f",
      weight: 3,
    },
    {
      id: "tap-cattle",
      hash: "7821e4d56e92",
      weight: 5,
    },
    {
      id: "look-for-it",
      hash: "9606ee10e0ee",
      weight: 2,
    },
    {
      id: "what-to-look-for",
      hash: "44439bf7d5c4",
      weight: 4,
    },
    {
      id: "rail",
      hash: "7c35fd0291f0",
      weight: 3,
    },
    {
      id: "test-rocks",
      hash: "a62f75dee0ea",
      weight: 3,
    },
    {
      id: "read-1",
      hash: "fdb2c7368610",
      weight: 1,
    },
  ],
  "information-signs": [
    {
      id: "hook",
      hash: "0a563eaf206c",
      weight: 3,
    },
    {
      id: "rectangles",
      hash: "abe4cf41326b",
      weight: 2,
    },
    {
      id: "no-through-end",
      hash: "165d0b34c82d",
      weight: 3,
    },
    {
      id: "no-through-right",
      hash: "7820a1950324",
      weight: 3,
    },
    {
      id: "test-rectangle",
      hash: "bdc3095070d3",
      weight: 3,
    },
    {
      id: "plates",
      hash: "88eab4f24b77",
      weight: 2,
    },
    {
      id: "watch-plate",
      hash: "9def499b2900",
      weight: 3,
    },
    {
      id: "plate-time",
      hash: "b68e828364bd",
      weight: 3,
    },
    {
      id: "plate-distance",
      hash: "a3643a417bfd",
      weight: 3,
    },
    {
      id: "read-1",
      hash: "38e876004383",
      weight: 1,
    },
  ],
  "who-wins": [
    {
      id: "hook",
      hash: "dd33bca91aca",
      weight: 3,
    },
    {
      id: "officer-first",
      hash: "da46cbcc483b",
      weight: 2,
    },
    {
      id: "green-palm",
      hash: "a939e11252b5",
      weight: 3,
    },
    {
      id: "watch-officer",
      hash: "3e442f7dc71c",
      weight: 3,
    },
    {
      id: "line-officer",
      hash: "d6b5ba64059f",
      weight: 3,
    },
    {
      id: "uniform",
      hash: "21f4c452d5b3",
      weight: 2,
    },
    {
      id: "plain-clothes",
      hash: "d2a196d1f892",
      weight: 3,
    },
    {
      id: "marshal",
      hash: "9dbb3da1a121",
      weight: 2,
    },
    {
      id: "sirens",
      hash: "e255b73b98f1",
      weight: 2,
    },
    {
      id: "ambulance",
      hash: "ace18d446348",
      weight: 3,
    },
    {
      id: "motorcade",
      hash: "ae16c6c52404",
      weight: 3,
    },
    {
      id: "read-1",
      hash: "475fb4202250",
      weight: 1,
    },
  ],
  "arms-and-lights": [
    {
      id: "hook",
      hash: "986eb143d45b",
      weight: 3,
    },
    {
      id: "arms-talk",
      hash: "b6a400a3991e",
      weight: 2,
    },
    {
      id: "watch-boda",
      hash: "b47e599eddc5",
      weight: 3,
    },
    {
      id: "which-way",
      hash: "5d293930a248",
      weight: 4,
    },
    {
      id: "officers",
      hash: "318c86f98c86",
      weight: 2,
    },
    {
      id: "palm",
      hash: "68a0acc7fbf9",
      weight: 3,
    },
    {
      id: "marshal-ready",
      hash: "129a0b4798be",
      weight: 3,
    },
    {
      id: "lamps",
      hash: "6985078e63bd",
      weight: 2,
    },
    {
      id: "reverse-lights",
      hash: "5aae71f8d835",
      weight: 3,
    },
    {
      id: "not-a-promise",
      hash: "209e06a0c58f",
      weight: 2,
    },
    {
      id: "indicator",
      hash: "167bcde49c86",
      weight: 3,
    },
    {
      id: "mix-boda",
      hash: "d7e669c0ed7b",
      weight: 5,
    },
    {
      id: "read-1",
      hash: "c0405057956e",
      weight: 1,
    },
  ],
  "board-features": [
    {
      id: "hook",
      hash: "2429b85a1cf4",
      weight: 3,
    },
    {
      id: "paint-tells",
      hash: "e023a4339113",
      weight: 2,
    },
    {
      id: "one-or-two",
      hash: "f17cf20f35ce",
      weight: 4,
    },
    {
      id: "reserve-and-kerb",
      hash: "7852317d7bdc",
      weight: 2,
    },
    {
      id: "reserve-gap",
      hash: "ad6a376d6e5a",
      weight: 3,
    },
    {
      id: "kerb-name",
      hash: "6f08a42d6870",
      weight: 3,
    },
    {
      id: "kerb-answer",
      hash: "b5b0d6a40728",
      weight: 3,
    },
    {
      id: "tour",
      hash: "20cffb4f263d",
      weight: 3,
    },
    {
      id: "parking-types",
      hash: "2ce1e23476ec",
      weight: 3,
    },
    {
      id: "test-feature-pick",
      hash: "100998bef34f",
      weight: 3,
    },
    {
      id: "read-1",
      hash: "88e22bddcc40",
      weight: 1,
    },
  ],
  "lanes-and-angles": [
    {
      id: "hook",
      hash: "bd5c95d069de",
      weight: 4,
    },
    {
      id: "lane-and-angle",
      hash: "a5bfdf5a64e7",
      weight: 2,
    },
    {
      id: "beside-island",
      hash: "f32c2bced683",
      weight: 3,
    },
    {
      id: "which-way-round",
      hash: "82486c39e465",
      weight: 3,
    },
    {
      id: "angles-card",
      hash: "40a6100a1833",
      weight: 2,
    },
    {
      id: "angles",
      hash: "f34dc5b563fc",
      weight: 4,
    },
    {
      id: "full-circle",
      hash: "86c019d330da",
      weight: 3,
    },
    {
      id: "lane-4-270",
      hash: "52f705fd4354",
      weight: 3,
    },
    {
      id: "full-circle-lane",
      hash: "90837a442b84",
      weight: 2,
    },
    {
      id: "no-circle-outer",
      hash: "4018c75ce6ba",
      weight: 2,
    },
    {
      id: "test-inner-three",
      hash: "18bc03377b00",
      weight: 3,
    },
    {
      id: "read-1",
      hash: "31dbe3fa42d5",
      weight: 1,
    },
  ],
  "four-lane-code": [
    {
      id: "hook",
      hash: "fca6ccdcf03d",
      weight: 4,
    },
    {
      id: "why-2124",
      hash: "036e19e48b0f",
      weight: 2,
    },
    {
      id: "lane-2",
      hash: "e8c7b6d4f4df",
      weight: 4,
    },
    {
      id: "inside-lanes",
      hash: "e2a0c71b651e",
      weight: 2,
    },
    {
      id: "lane-3",
      hash: "1bd225aec140",
      weight: 4,
    },
    {
      id: "lane-4",
      hash: "aef8d576fb40",
      weight: 4,
    },
    {
      id: "turn-right",
      hash: "eb69ebd95e48",
      weight: 3,
    },
    {
      id: "count-2124",
      hash: "cca8eef37590",
      weight: 2,
    },
    {
      id: "code",
      hash: "52b3a7c2d60a",
      weight: 3,
    },
    {
      id: "which-lane",
      hash: "731472ae6f0e",
      weight: 4,
    },
    {
      id: "test-turn-right",
      hash: "7adcd50c22d2",
      weight: 3,
    },
    {
      id: "read-1",
      hash: "96944ebc5aac",
      weight: 1,
    },
  ],
  "three-lane-code": [
    {
      id: "hook",
      hash: "1b83fdad5763",
      weight: 3,
    },
    {
      id: "why-215",
      hash: "eb1b88f16ae4",
      weight: 2,
    },
    {
      id: "lane-1",
      hash: "0ff7043a0381",
      weight: 4,
    },
    {
      id: "lane-2",
      hash: "853fe3ccc275",
      weight: 4,
    },
    {
      id: "lane-3-work",
      hash: "b76da20f25e4",
      weight: 2,
    },
    {
      id: "three-lane-270",
      hash: "6cefe9386b40",
      weight: 3,
    },
    {
      id: "lane-3",
      hash: "e6ae6f9ee3f2",
      weight: 4,
    },
    {
      id: "lane-3-sources",
      hash: "b8be3d4d91c4",
      weight: 4,
    },
    {
      id: "test-system",
      hash: "6b9ff3b4b998",
      weight: 3,
    },
    {
      id: "read-1",
      hash: "0829adc5f4c3",
      weight: 1,
    },
  ],
  "angle-and-flush": [
    {
      id: "hook",
      hash: "ec5d1b535167",
      weight: 3,
    },
    {
      id: "two-zones",
      hash: "f50f546d1cb8",
      weight: 2,
    },
    {
      id: "angle-park",
      hash: "299096930ab9",
      weight: 3,
    },
    {
      id: "angle-steps",
      hash: "a91fd8d6df18",
      weight: 4,
    },
    {
      id: "first-bay",
      hash: "4dfa11cc3e2b",
      weight: 2,
    },
    {
      id: "test-angle-who",
      hash: "719a8094edab",
      weight: 3,
    },
    {
      id: "flush-zone",
      hash: "a11079a08221",
      weight: 2,
    },
    {
      id: "flush-in",
      hash: "f1c538617318",
      weight: 3,
    },
    {
      id: "lorry",
      hash: "eef10567249b",
      weight: 3,
    },
    {
      id: "which-zone",
      hash: "fc2a42b3dba2",
      weight: 4,
    },
    {
      id: "read-1",
      hash: "471d7d4913b2",
      weight: 1,
    },
  ],
  "shortest-longest": [
    {
      id: "hook",
      hash: "53d525c3855b",
      weight: 3,
    },
    {
      id: "correct-route",
      hash: "ad3f0820d180",
      weight: 2,
    },
    {
      id: "through-parking",
      hash: "e75cc8c30f79",
      weight: 3,
    },
    {
      id: "last-resort",
      hash: "adbb3bc91378",
      weight: 3,
    },
    {
      id: "roundabout-rules",
      hash: "232a0a5a4d92",
      weight: 2,
    },
    {
      id: "shortest-market",
      hash: "7c991b77dc37",
      weight: 3,
    },
    {
      id: "wrong-lane",
      hash: "b665dee69266",
      weight: 3,
    },
    {
      id: "mistakes",
      hash: "cee3b295a400",
      weight: 3,
    },
    {
      id: "rules-aloud",
      hash: "0cd50ff75028",
      weight: 2,
    },
    {
      id: "test-keep-lane",
      hash: "2062ff53318a",
      weight: 3,
    },
    {
      id: "read-1",
      hash: "1d765019f87e",
      weight: 1,
    },
  ],
  "read-the-road-ahead": [
    {
      id: "hook",
      hash: "06130020f9f6",
      weight: 5,
    },
    {
      id: "read-the-clue",
      hash: "e4a37285d902",
      weight: 2,
    },
    {
      id: "clues",
      hash: "6e77678e9664",
      weight: 4,
    },
    {
      id: "boda",
      hash: "0e1e71d9cbaa",
      weight: 5,
    },
    {
      id: "clue-buys-time",
      hash: "a4acd7c3dce1",
      weight: 2,
    },
    {
      id: "watch-ball",
      hash: "fb7133db2c87",
      weight: 3,
    },
    {
      id: "tap-ball",
      hash: "b39535dabaf5",
      weight: 5,
    },
    {
      id: "test-ball",
      hash: "f25f9190b781",
      weight: 3,
    },
    {
      id: "eyes-moving",
      hash: "59c2c4e49505",
      weight: 2,
    },
    {
      id: "eyes",
      hash: "36e055c4545a",
      weight: 3,
    },
    {
      id: "read-1",
      hash: "f631a630ff21",
      weight: 1,
    },
  ],
  "child-behind-the-matatu": [
    {
      id: "hook",
      hash: "319daea2bed9",
      weight: 5,
    },
    {
      id: "hides-people",
      hash: "59a3562c6c41",
      weight: 2,
    },
    {
      id: "where-from",
      hash: "8a69ade97962",
      weight: 3,
    },
    {
      id: "runner",
      hash: "902fb0b719b2",
      weight: 5,
    },
    {
      id: "speed-decides",
      hash: "64e532cb1ff7",
      weight: 2,
    },
    {
      id: "watch-matatu",
      hash: "b1c0a11a7974",
      weight: 3,
    },
    {
      id: "tap-child",
      hash: "b9cac96610aa",
      weight: 5,
    },
    {
      id: "pass-stage",
      hash: "fcc646e5ee6b",
      weight: 5,
    },
    {
      id: "horn-no-help",
      hash: "a0caf3421fff",
      weight: 2,
    },
    {
      id: "hoot-past",
      hash: "5c6f7727f89e",
      weight: 2,
    },
    {
      id: "test-bus",
      hash: "8cb775f32e5a",
      weight: 3,
    },
    {
      id: "read-1",
      hash: "3ae4c11b9dd2",
      weight: 1,
    },
  ],
  "boda-in-the-gap": [
    {
      id: "hook",
      hash: "ae2c49aaef2f",
      weight: 5,
    },
    {
      id: "bodas-filter",
      hash: "b7379c323c7e",
      weight: 2,
    },
    {
      id: "where-bodas",
      hash: "c130e952284c",
      weight: 3,
    },
    {
      id: "tap-boda",
      hash: "5ac86d6e1e46",
      weight: 5,
    },
    {
      id: "over-your-shoulder",
      hash: "546ec16b1a1f",
      weight: 2,
    },
    {
      id: "watch-left-turn",
      hash: "d21355678d40",
      weight: 3,
    },
    {
      id: "left-turn",
      hash: "be9edcc489b5",
      weight: 4,
    },
    {
      id: "right-turn",
      hash: "b7554282c5fd",
      weight: 5,
    },
    {
      id: "gap-with-a-boda",
      hash: "0daa1908cf27",
      weight: 2,
    },
    {
      id: "mix-gap",
      hash: "e387b19134ee",
      weight: 3,
    },
    {
      id: "change-lane",
      hash: "409c90acfd9e",
      weight: 3,
    },
    {
      id: "read-1",
      hash: "6cd1bf22a1a9",
      weight: 1,
    },
  ],
  "stops-anywhere": [
    {
      id: "hook",
      hash: "e48ccf8f5374",
      weight: 5,
    },
    {
      id: "stops-for-the-fare",
      hash: "33810d7fdcba",
      weight: 2,
    },
    {
      id: "clues",
      hash: "4393b660749d",
      weight: 4,
    },
    {
      id: "tap-pull-out",
      hash: "f8de63aaaa90",
      weight: 5,
    },
    {
      id: "fare-not-lights",
      hash: "e191ae9abc72",
      weight: 2,
    },
    {
      id: "watch-wave",
      hash: "d44c0dabd1b6",
      weight: 3,
    },
    {
      id: "brake",
      hash: "845fc748ffc9",
      weight: 5,
    },
    {
      id: "mix-lights",
      hash: "f0f8edddfaec",
      weight: 2,
    },
    {
      id: "room-behind",
      hash: "6c32cc8ab94a",
      weight: 2,
    },
    {
      id: "pull-out",
      hash: "42e31499e9c2",
      weight: 5,
    },
    {
      id: "why-gap",
      hash: "9b5516ec9a25",
      weight: 3,
    },
    {
      id: "read-1",
      hash: "e99b9a447a89",
      weight: 1,
    },
  ],
  "doors-animals-potholes": [
    {
      id: "hook",
      hash: "b9a44582f5a4",
      weight: 5,
    },
    {
      id: "animals-by-the-road",
      hash: "2d6a45a2a76c",
      weight: 2,
    },
    {
      id: "watch-herd",
      hash: "35d4d6630894",
      weight: 3,
    },
    {
      id: "tap-cows",
      hash: "514af8734846",
      weight: 5,
    },
    {
      id: "which-side",
      hash: "3bbfbef5a318",
      weight: 3,
    },
    {
      id: "someone-in-a-parked-car",
      hash: "8b012f3f8590",
      weight: 2,
    },
    {
      id: "tap-door",
      hash: "2c331ea4060b",
      weight: 5,
    },
    {
      id: "empty-cars",
      hash: "81909f93e1f5",
      weight: 2,
    },
    {
      id: "puddles",
      hash: "9fd1510eae73",
      weight: 2,
    },
    {
      id: "puddle",
      hash: "0cc11c58dbde",
      weight: 3,
    },
    {
      id: "what-to-do",
      hash: "586aabf67fc1",
      weight: 4,
    },
    {
      id: "read-1",
      hash: "d6398eb94b5d",
      weight: 1,
    },
  ],
  "commentary-drive": [
    {
      id: "hook",
      hash: "eec331e32a1a",
      weight: 5,
    },
    {
      id: "say-it",
      hash: "44ddf1401b18",
      weight: 2,
    },
    {
      id: "first-commentary",
      hash: "754e8cec4bf7",
      weight: 4,
    },
    {
      id: "which-part",
      hash: "2e67b5102694",
      weight: 4,
    },
    {
      id: "lorry-might",
      hash: "ea8617ea7fba",
      weight: 3,
    },
    {
      id: "why-say-it",
      hash: "0afa14e2f98c",
      weight: 2,
    },
    {
      id: "watch-commentary",
      hash: "2978c6de0c34",
      weight: 3,
    },
    {
      id: "tap-centre",
      hash: "58d17b02be7b",
      weight: 5,
    },
    {
      id: "so-i",
      hash: "50043e451554",
      weight: 3,
    },
    {
      id: "test-scene",
      hash: "51c94f1ea681",
      weight: 5,
    },
    {
      id: "read-1",
      hash: "0869fd9a0475",
      weight: 1,
    },
  ],
  "find-it-without-looking": [
    {
      id: "hook",
      hash: "abb52119dc4f",
      weight: 3,
    },
    {
      id: "one-job-each",
      hash: "5640fb2ea5db",
      weight: 2,
    },
    {
      id: "hands-or-feet",
      hash: "cee2585ad2a3",
      weight: 4,
    },
    {
      id: "clutch",
      hash: "807bccb0bf55",
      weight: 3,
    },
    {
      id: "stop-then-hold",
      hash: "dc4f053e67d5",
      weight: 2,
    },
    {
      id: "watch-controls",
      hash: "0937e286f203",
      weight: 3,
    },
    {
      id: "slope",
      hash: "aecda117fbbf",
      weight: 3,
    },
    {
      id: "tell-and-be-told",
      hash: "9fc4db541700",
      weight: 2,
    },
    {
      id: "side-mirror",
      hash: "95f16e948561",
      weight: 3,
    },
    {
      id: "test-indicator",
      hash: "068a63ba2aec",
      weight: 3,
    },
    {
      id: "control-or-instrument",
      hash: "c57fc6e9e348",
      weight: 4,
    },
    {
      id: "test-six",
      hash: "b0a3e128f294",
      weight: 2,
    },
    {
      id: "read-1",
      hash: "e8e2d50e5ab6",
      weight: 1,
    },
  ],
  "cockpit-drill": [
    {
      id: "hook",
      hash: "8301544f35f4",
      weight: 3,
    },
    {
      id: "the-drill",
      hash: "11113eba4a4c",
      weight: 2,
    },
    {
      id: "seat",
      hash: "1e4cb3c563ba",
      weight: 3,
    },
    {
      id: "then-the-rest",
      hash: "48b87b07f51e",
      weight: 2,
    },
    {
      id: "watch-drill",
      hash: "748af87126d7",
      weight: 3,
    },
    {
      id: "drill",
      hash: "2540eef42502",
      weight: 4,
    },
    {
      id: "mirror-when",
      hash: "e7bab5b2205a",
      weight: 3,
    },
    {
      id: "short-trip",
      hash: "4df67567c110",
      weight: 2,
    },
    {
      id: "hands-on-the-wheel",
      hash: "6461555732a8",
      weight: 2,
    },
    {
      id: "hands",
      hash: "a14693e030f3",
      weight: 3,
    },
    {
      id: "turning",
      hash: "54b5a23f04aa",
      weight: 4,
    },
    {
      id: "read-1",
      hash: "dd06cc19e913",
      weight: 1,
    },
  ],
  "warning-lights": [
    {
      id: "hook",
      hash: "d862594a30c7",
      weight: 3,
    },
    {
      id: "early-warning",
      hash: "6f6b7689b39e",
      weight: 2,
    },
    {
      id: "why-hot",
      hash: "7cf056d7eba4",
      weight: 4,
    },
    {
      id: "watch-needle",
      hash: "4282dd866b6b",
      weight: 3,
    },
    {
      id: "split-hose",
      hash: "bba7674abcee",
      weight: 3,
    },
    {
      id: "needle-high",
      hash: "931b3c8514f1",
      weight: 4,
    },
    {
      id: "brake-light",
      hash: "b7ef14455898",
      weight: 2,
    },
    {
      id: "brake-light-cause",
      hash: "25fb34c26639",
      weight: 3,
    },
    {
      id: "brakes-feel-fine",
      hash: "d4121f66ed8a",
      weight: 2,
    },
    {
      id: "which-one",
      hash: "26f34278a319",
      weight: 4,
    },
    {
      id: "read-1",
      hash: "c9a534934ef2",
      weight: 1,
    },
  ],
  "moving-off": [
    {
      id: "hook",
      hash: "233dd116ff39",
      weight: 3,
    },
    {
      id: "start-and-move",
      hash: "55e19dde2c53",
      weight: 2,
    },
    {
      id: "start",
      hash: "07d958ae32c1",
      weight: 4,
    },
    {
      id: "mirrors-signal-first",
      hash: "9bb43c3b3e47",
      weight: 2,
    },
    {
      id: "move-off",
      hash: "f2ff6d0deef7",
      weight: 4,
    },
    {
      id: "signal-first",
      hash: "c5750fc10c0d",
      weight: 2,
    },
    {
      id: "pull-away",
      hash: "01e0e670a43d",
      weight: 5,
    },
    {
      id: "biting-point",
      hash: "19c4d9648ff1",
      weight: 2,
    },
    {
      id: "watch-move-off",
      hash: "04225517566c",
      weight: 3,
    },
    {
      id: "bite",
      hash: "1804c02314ea",
      weight: 3,
    },
    {
      id: "feet",
      hash: "8094cd727460",
      weight: 3,
    },
    {
      id: "read-1",
      hash: "5c7316a35a1a",
      weight: 1,
    },
  ],
  "stopping-and-parking": [
    {
      id: "hook",
      hash: "68e0ab0151ae",
      weight: 5,
    },
    {
      id: "stop-for-behind",
      hash: "366050661d35",
      weight: 2,
    },
    {
      id: "test-slow-first",
      hash: "96eaee58c8e5",
      weight: 3,
    },
    {
      id: "covering",
      hash: "c3c5bae43d1d",
      weight: 3,
    },
    {
      id: "clutch-before-stop",
      hash: "79416cb6b24a",
      weight: 2,
    },
    {
      id: "clutch-when",
      hash: "ba0baa81bc91",
      weight: 3,
    },
    {
      id: "watch-stop",
      hash: "02e3a087c97e",
      weight: 3,
    },
    {
      id: "stop",
      hash: "1533ce5c3687",
      weight: 4,
    },
    {
      id: "once-stopped",
      hash: "071b923ee35c",
      weight: 2,
    },
    {
      id: "before-after",
      hash: "fa35f75c527b",
      weight: 4,
    },
    {
      id: "indicator",
      hash: "fc7d9df7307f",
      weight: 3,
    },
    {
      id: "read-1",
      hash: "7ea124b8ec2b",
      weight: 1,
    },
  ],
  "the-right-gear": [
    {
      id: "hook",
      hash: "cc247853a306",
      weight: 3,
    },
    {
      id: "low-and-high",
      hash: "0f7d4aaf8236",
      weight: 2,
    },
    {
      id: "low-or-high",
      hash: "ad6e3bd3726f",
      weight: 4,
    },
    {
      id: "steep-descent",
      hash: "6cc15cddb6b7",
      weight: 3,
    },
    {
      id: "gear-guide",
      hash: "95c9d1318623",
      weight: 2,
    },
    {
      id: "town",
      hash: "afbd717baa71",
      weight: 3,
    },
    {
      id: "move-off-downhill",
      hash: "8a09ef137dd9",
      weight: 3,
    },
    {
      id: "before-hill-and-bend",
      hash: "1bca1bf8348f",
      weight: 2,
    },
    {
      id: "watch-gears",
      hash: "79e4b772e77a",
      weight: 3,
    },
    {
      id: "bend",
      hash: "ad6d72e8d46e",
      weight: 3,
    },
    {
      id: "downhill-stop",
      hash: "227572c6ebd5",
      weight: 2,
    },
    {
      id: "read-1",
      hash: "3dff460ccfcb",
      weight: 1,
    },
  ],
  "mirror-signal-manoeuvre": [
    {
      id: "hook",
      hash: "9b0229f9817e",
      weight: 5,
    },
    {
      id: "look-tell-move",
      hash: "e6a92922f2fe",
      weight: 2,
    },
    {
      id: "msm-order",
      hash: "d73db1ddeb60",
      weight: 4,
    },
    {
      id: "when-msm",
      hash: "665353f8a4f2",
      weight: 3,
    },
    {
      id: "delay",
      hash: "58ba39c90b7c",
      weight: 2,
    },
    {
      id: "mirror-sets-the-pace",
      hash: "60da2f09946e",
      weight: 2,
    },
    {
      id: "watch-msm",
      hash: "8dc9583ea678",
      weight: 3,
    },
    {
      id: "turn-msm",
      hash: "6fcc1f62a7cc",
      weight: 5,
    },
    {
      id: "tailgater",
      hash: "e373adae343f",
      weight: 3,
    },
    {
      id: "fast-behind",
      hash: "8d4c1962dfc5",
      weight: 3,
    },
    {
      id: "read-1",
      hash: "3166def8a551",
      weight: 1,
    },
  ],
  "mirrors-and-blind-spots": [
    {
      id: "hook",
      hash: "f6b006fb2041",
      weight: 3,
    },
    {
      id: "what-mirrors-miss",
      hash: "3ea5a2c08bf4",
      weight: 2,
    },
    {
      id: "which-mirror",
      hash: "295b4daa467e",
      weight: 4,
    },
    {
      id: "closer",
      hash: "3a32c638b449",
      weight: 3,
    },
    {
      id: "which-shows-car",
      hash: "f477f821ee95",
      weight: 3,
    },
    {
      id: "blind-spot",
      hash: "ca78f2f85f83",
      weight: 2,
    },
    {
      id: "watch-lane-change",
      hash: "6dfb431d897b",
      weight: 3,
    },
    {
      id: "turn-left",
      hash: "9063725d3208",
      weight: 5,
    },
    {
      id: "tap-kerb",
      hash: "374e8acd1f31",
      weight: 5,
    },
    {
      id: "boda-beside",
      hash: "018aeac04de0",
      weight: 3,
    },
    {
      id: "read-1",
      hash: "c398e1a9e80a",
      weight: 1,
    },
  ],
  "signal-timing": [
    {
      id: "hook",
      hash: "fbbe083978ac",
      weight: 5,
    },
    {
      id: "signal-is-a-promise",
      hash: "72baa063f789",
      weight: 2,
    },
    {
      id: "timing",
      hash: "8d1c260a5c33",
      weight: 4,
    },
    {
      id: "late",
      hash: "4339e775de49",
      weight: 2,
    },
    {
      id: "good-time",
      hash: "226272b0ccb9",
      weight: 2,
    },
    {
      id: "watch-second",
      hash: "d3f72df29037",
      weight: 3,
    },
    {
      id: "park-after",
      hash: "493d9c523afa",
      weight: 3,
    },
    {
      id: "delay",
      hash: "0cb0a51f041d",
      weight: 3,
    },
    {
      id: "hand-signal",
      hash: "9296f6a9ef22",
      weight: 3,
    },
    {
      id: "trust-the-turn",
      hash: "1415f6204e3c",
      weight: 2,
    },
    {
      id: "read-signal",
      hash: "29bca5385450",
      weight: 5,
    },
    {
      id: "read-1",
      hash: "582323bd9793",
      weight: 1,
    },
  ],
  "horn-and-headlights": [
    {
      id: "hook",
      hash: "6b0ff363d343",
      weight: 3,
    },
    {
      id: "horn-and-beam",
      hash: "d9554dae4e82",
      weight: 2,
    },
    {
      id: "hoot-or-not",
      hash: "e365f47b6e7e",
      weight: 4,
    },
    {
      id: "green-hoot",
      hash: "d569e454d5ac",
      weight: 2,
    },
    {
      id: "dip-the-beam",
      hash: "32b50b8ee53b",
      weight: 2,
    },
    {
      id: "watch-night",
      hash: "1daee1be0840",
      weight: 3,
    },
    {
      id: "dip-oncoming",
      hash: "452acc94eacc",
      weight: 3,
    },
    {
      id: "following",
      hash: "e0f3674d22e9",
      weight: 3,
    },
    {
      id: "hilltops-and-glare",
      hash: "51c035d25580",
      weight: 2,
    },
    {
      id: "dazzle",
      hash: "dc111ada193c",
      weight: 3,
    },
    {
      id: "hilltop",
      hash: "f87f9fea639f",
      weight: 3,
    },
    {
      id: "read-1",
      hash: "0d7629d75e99",
      weight: 1,
    },
  ],
  "who-you-give-way-to": [
    {
      id: "hook",
      hash: "61cab2c421c8",
      weight: 3,
    },
    {
      id: "who-goes-first",
      hash: "cd7288069f50",
      weight: 2,
    },
    {
      id: "give-way-or-not",
      hash: "c6c30bc8a8ff",
      weight: 4,
    },
    {
      id: "marshal",
      hash: "1d27c51b477e",
      weight: 2,
    },
    {
      id: "make-way-for-a-siren",
      hash: "e88ed51d3eb0",
      weight: 2,
    },
    {
      id: "watch-siren",
      hash: "49fb6f39baf9",
      weight: 3,
    },
    {
      id: "siren",
      hash: "5a7670b8e3f1",
      weight: 3,
    },
    {
      id: "mix-msm",
      hash: "e998f2a231da",
      weight: 4,
    },
    {
      id: "zebra-and-hill",
      hash: "9fe4a43e71d7",
      weight: 2,
    },
    {
      id: "zebra",
      hash: "4da7438d2014",
      weight: 4,
    },
    {
      id: "hill",
      hash: "b99f7e130240",
      weight: 3,
    },
    {
      id: "name-them",
      hash: "217e3f940613",
      weight: 2,
    },
    {
      id: "read-1",
      hash: "11096fddb346",
      weight: 1,
    },
  ],
  "turning-at-junctions": [
    {
      id: "hook",
      hash: "c09a07bb78ed",
      weight: 5,
    },
    {
      id: "two-halves",
      hash: "230583761148",
      weight: 2,
    },
    {
      id: "which-half",
      hash: "84a2695a7105",
      weight: 3,
    },
    {
      id: "turning-left",
      hash: "672a7ad12f8f",
      weight: 2,
    },
    {
      id: "boda-left",
      hash: "aeff0333f0eb",
      weight: 5,
    },
    {
      id: "left-or-right",
      hash: "0872d7d6bc98",
      weight: 4,
    },
    {
      id: "mirrors-first",
      hash: "24144c15328f",
      weight: 2,
    },
    {
      id: "msm",
      hash: "1c853928c239",
      weight: 4,
    },
    {
      id: "watch-right-turn",
      hash: "f3ae1c40739b",
      weight: 3,
    },
    {
      id: "tap-walker",
      hash: "898926ea64cf",
      weight: 5,
    },
    {
      id: "test-out-right",
      hash: "2830b2241b7d",
      weight: 3,
    },
    {
      id: "read-1",
      hash: "bc4e400eb73f",
      weight: 1,
    },
  ],
  "real-roundabouts": [
    {
      id: "hook",
      hash: "a4316c6b40d3",
      weight: 3,
    },
    {
      id: "keep-it-moving",
      hash: "f817b5e270e9",
      weight: 2,
    },
    {
      id: "who-first",
      hash: "95011cad47c3",
      weight: 3,
    },
    {
      id: "gap-behind",
      hash: "79fb4a513525",
      weight: 3,
    },
    {
      id: "jammed",
      hash: "ffee2aa73e3d",
      weight: 2,
    },
    {
      id: "choose-lane",
      hash: "77bb94053c5c",
      weight: 2,
    },
    {
      id: "lane-3",
      hash: "0ab9272f9c53",
      weight: 4,
    },
    {
      id: "arrows",
      hash: "c2d8d31e99e7",
      weight: 3,
    },
    {
      id: "keep-your-lane",
      hash: "f02992144545",
      weight: 2,
    },
    {
      id: "watch-rush-hour",
      hash: "5d40b191ebff",
      weight: 3,
    },
    {
      id: "on-it",
      hash: "910c3257ec9c",
      weight: 4,
    },
    {
      id: "read-1",
      hash: "e3de071437ec",
      weight: 1,
    },
  ],
  overtaking: [
    {
      id: "hook",
      hash: "62a98cb4b55f",
      weight: 5,
    },
    {
      id: "see-it-all",
      hash: "f15d2fb17aa6",
      weight: 2,
    },
    {
      id: "see-what",
      hash: "878bd424fbdd",
      weight: 3,
    },
    {
      id: "never-here",
      hash: "6f9561e91839",
      weight: 2,
    },
    {
      id: "never-or-may",
      hash: "d1eed7395bd5",
      weight: 4,
    },
    {
      id: "test-fork",
      hash: "a0db767279da",
      weight: 3,
    },
    {
      id: "watch-lorry",
      hash: "3e11251cf69d",
      weight: 3,
    },
    {
      id: "pass",
      hash: "f391eb3bf9c4",
      weight: 5,
    },
    {
      id: "being-overtaken",
      hash: "08330b626e81",
      weight: 2,
    },
    {
      id: "overtaken",
      hash: "0e4a456bf76c",
      weight: 5,
    },
    {
      id: "slow-queue",
      hash: "ca03bf3b5957",
      weight: 2,
    },
    {
      id: "read-1",
      hash: "dc3ce3fb63ff",
      weight: 1,
    },
  ],
  "bends-and-hills": [
    {
      id: "hook",
      hash: "ff63cd4ed2ce",
      weight: 3,
    },
    {
      id: "slow-while-straight",
      hash: "f87d6e322027",
      weight: 2,
    },
    {
      id: "test-why-before",
      hash: "641241136cf2",
      weight: 3,
    },
    {
      id: "bend-steps",
      hash: "eb7ce1934134",
      weight: 4,
    },
    {
      id: "hidden-round-it",
      hash: "80d3730f2e86",
      weight: 2,
    },
    {
      id: "how-sharp",
      hash: "5e876b82ed6e",
      weight: 3,
    },
    {
      id: "blind-bend",
      hash: "ca812cd1cd04",
      weight: 3,
    },
    {
      id: "watch-bend",
      hash: "aafabee29e0e",
      weight: 3,
    },
    {
      id: "hills",
      hash: "e55741626f7a",
      weight: 2,
    },
    {
      id: "up-or-down",
      hash: "97450f770e71",
      weight: 4,
    },
    {
      id: "steep",
      hash: "37071a721381",
      weight: 3,
    },
    {
      id: "read-1",
      hash: "04858ee7d41c",
      weight: 1,
    },
  ],
  "reversing-and-turns": [
    {
      id: "hook",
      hash: "a1467a3cdfbf",
      weight: 3,
    },
    {
      id: "back-follows-wheel",
      hash: "24b1872b3c72",
      weight: 2,
    },
    {
      id: "rear-left",
      hash: "694f44181d91",
      weight: 3,
    },
    {
      id: "test-nose",
      hash: "a68acad509ea",
      weight: 3,
    },
    {
      id: "look-round",
      hash: "56aaadcd6a20",
      weight: 2,
    },
    {
      id: "head-turn",
      hash: "1191ce57bc67",
      weight: 2,
    },
    {
      id: "mix-market",
      hash: "c6e9735568e1",
      weight: 3,
    },
    {
      id: "watch-reverse",
      hash: "dd5dba75fcda",
      weight: 3,
    },
    {
      id: "not-far",
      hash: "20f505b69544",
      weight: 2,
    },
    {
      id: "far-back",
      hash: "954b6c1a9b81",
      weight: 2,
    },
    {
      id: "where-u",
      hash: "30f150cfcd74",
      weight: 3,
    },
    {
      id: "read-1",
      hash: "f75d80e0d6fa",
      weight: 1,
    },
  ],
  "crossings-and-hill-parking": [
    {
      id: "hook",
      hash: "ef6c313582a4",
      weight: 3,
    },
    {
      id: "nothing-moves",
      hash: "b7001b8362da",
      weight: 2,
    },
    {
      id: "watch-crossing",
      hash: "98c10a422dcc",
      weight: 3,
    },
    {
      id: "signs",
      hash: "078381cd4410",
      weight: 3,
    },
    {
      id: "lights-and-barrier",
      hash: "2267b622574a",
      weight: 2,
    },
    {
      id: "wait-or-cross",
      hash: "046379608a9b",
      weight: 4,
    },
    {
      id: "still-flashing",
      hash: "bc6e891624df",
      weight: 2,
    },
    {
      id: "cannot-roll",
      hash: "ff64ddaa6a00",
      weight: 2,
    },
    {
      id: "watch-park",
      hash: "c7fc9e8e2454",
      weight: 3,
    },
    {
      id: "leave-car",
      hash: "04f8fd20f695",
      weight: 4,
    },
    {
      id: "wheels",
      hash: "188ad1f6e3b3",
      weight: 3,
    },
    {
      id: "handbrake",
      hash: "3a014e317501",
      weight: 3,
    },
    {
      id: "read-1",
      hash: "102db6907a90",
      weight: 1,
    },
  ],
  "speed-limits": [
    {
      id: "hook",
      hash: "84178ecba440",
      weight: 3,
    },
    {
      id: "limits",
      hash: "637a71409c8d",
      weight: 2,
    },
    {
      id: "test-town-psv",
      hash: "8f9385cb2702",
      weight: 3,
    },
    {
      id: "open-road",
      hash: "df7d7abb2a77",
      weight: 2,
    },
    {
      id: "dual",
      hash: "992ba0d2d454",
      weight: 3,
    },
    {
      id: "which-limit",
      hash: "e3132b489cae",
      weight: 4,
    },
    {
      id: "watch-drive",
      hash: "1a92fff5a167",
      weight: 3,
    },
    {
      id: "bands",
      hash: "24f493d6bfce",
      weight: 2,
    },
    {
      id: "fines",
      hash: "3f48b7694f9b",
      weight: 4,
    },
    {
      id: "ceiling",
      hash: "db7180f4287f",
      weight: 2,
    },
    {
      id: "target",
      hash: "11f789aeb01b",
      weight: 2,
    },
    {
      id: "tap-boda",
      hash: "570eee422d26",
      weight: 5,
    },
    {
      id: "read-1",
      hash: "2b151cc773f7",
      weight: 1,
    },
  ],
  "thirty-or-fifty": [
    {
      id: "hook",
      hash: "90ff43952f6b",
      weight: 3,
    },
    {
      id: "square",
      hash: "be853c9c7652",
      weight: 2,
    },
    {
      id: "explore",
      hash: "2b2badaeb0f6",
      weight: 5,
    },
    {
      id: "grew-most",
      hash: "2faaa0885ecd",
      weight: 3,
    },
    {
      id: "little-longer",
      hash: "5c1f5a1d88c5",
      weight: 2,
    },
    {
      id: "where-people-are",
      hash: "8295d8b0c9bb",
      weight: 2,
    },
    {
      id: "slow-where",
      hash: "a06a71fb8e47",
      weight: 4,
    },
    {
      id: "tap-ball",
      hash: "91a5188ef7e8",
      weight: 5,
    },
    {
      id: "watch-school",
      hash: "8e6274edf4ad",
      weight: 3,
    },
    {
      id: "wet-15",
      hash: "207e462ef006",
      weight: 5,
    },
    {
      id: "stage",
      hash: "a007fbe771c5",
      weight: 5,
    },
    {
      id: "read-1",
      hash: "679227c93bcd",
      weight: 1,
    },
  ],
  "stopping-distance": [
    {
      id: "hook",
      hash: "20ab0e4f1637",
      weight: 3,
    },
    {
      id: "two-parts",
      hash: "97e4e0759a0c",
      weight: 2,
    },
    {
      id: "explore",
      hash: "39c715d9af42",
      weight: 5,
    },
    {
      id: "grey-part",
      hash: "01f2cf352a1a",
      weight: 3,
    },
    {
      id: "test-new-brakes",
      hash: "3980b8a6a49f",
      weight: 3,
    },
    {
      id: "braking-part",
      hash: "82821dede1da",
      weight: 2,
    },
    {
      id: "conditions",
      hash: "d7edcd12c313",
      weight: 5,
    },
    {
      id: "which-part",
      hash: "83e6b9e914ef",
      weight: 3,
    },
    {
      id: "bigger-part",
      hash: "e560b87bdfed",
      weight: 3,
    },
    {
      id: "watch-highway",
      hash: "7cde1e155605",
      weight: 3,
    },
    {
      id: "what-lengthens",
      hash: "4b9ab8bbab38",
      weight: 4,
    },
    {
      id: "challenge",
      hash: "3604874599bf",
      weight: 5,
    },
    {
      id: "read-1",
      hash: "f88a5454f31c",
      weight: 1,
    },
  ],
  "four-second-rule": [
    {
      id: "hook",
      hash: "2fa910fa438e",
      weight: 3,
    },
    {
      id: "time-gap",
      hash: "b6bb08489d2f",
      weight: 2,
    },
    {
      id: "faster-count",
      hash: "9efe8a387d22",
      weight: 3,
    },
    {
      id: "count-it",
      hash: "a63635685678",
      weight: 2,
    },
    {
      id: "count",
      hash: "03e089914151",
      weight: 5,
    },
    {
      id: "steps",
      hash: "80d0f647189a",
      weight: 4,
    },
    {
      id: "cut-in",
      hash: "5e4a368c72c8",
      weight: 3,
    },
    {
      id: "rain-or-fog",
      hash: "212a41747560",
      weight: 2,
    },
    {
      id: "watch-count",
      hash: "80858b1caa35",
      weight: 3,
    },
    {
      id: "rain",
      hash: "d0034a768d2c",
      weight: 5,
    },
    {
      id: "enough-or-close",
      hash: "0eb7899ad564",
      weight: 4,
    },
    {
      id: "test-wet-100",
      hash: "2c3f9f9b3558",
      weight: 3,
    },
    {
      id: "read-1",
      hash: "f1929033e6c0",
      weight: 1,
    },
  ],
  coasting: [
    {
      id: "hook",
      hash: "6308a51611c5",
      weight: 3,
    },
    {
      id: "in-gear",
      hash: "1ef0d5a5ffff",
      weight: 2,
    },
    {
      id: "fuel",
      hash: "4c10f8b879f8",
      weight: 2,
    },
    {
      id: "coasting-or-not",
      hash: "ffa74390d99b",
      weight: 4,
    },
    {
      id: "no-control",
      hash: "ee4a550b59f0",
      weight: 2,
    },
    {
      id: "faster",
      hash: "f41d2c8d1476",
      weight: 5,
    },
    {
      id: "creep",
      hash: "2f6fa3587aef",
      weight: 3,
    },
    {
      id: "test-risks",
      hash: "fa12e9b914ba",
      weight: 3,
    },
    {
      id: "watch-hill",
      hash: "a17b7d9a3b0a",
      weight: 3,
    },
    {
      id: "which-brakes",
      hash: "768d2dcdbe6b",
      weight: 2,
    },
    {
      id: "front-work",
      hash: "caa9c3e8065b",
      weight: 3,
    },
    {
      id: "handbrake-wheels",
      hash: "b7c71fe795e2",
      weight: 3,
    },
    {
      id: "read-1",
      hash: "f16cfe9fd149",
      weight: 1,
    },
  ],
  "space-around-you": [
    {
      id: "hook",
      hash: "55217b8b6f22",
      weight: 3,
    },
    {
      id: "envelope",
      hash: "1915c83ebb93",
      weight: 2,
    },
    {
      id: "three-roads",
      hash: "e41b39e6ab19",
      weight: 2,
    },
    {
      id: "open-closed",
      hash: "12777c372ac9",
      weight: 4,
    },
    {
      id: "speed-and-signals",
      hash: "428983757d9b",
      weight: 2,
    },
    {
      id: "flow",
      hash: "41b1874d1df3",
      weight: 2,
    },
    {
      id: "matatu-stops",
      hash: "af41fa75db2d",
      weight: 5,
    },
    {
      id: "watch-cut-in",
      hash: "d107d1073ccf",
      weight: 3,
    },
    {
      id: "test-squeezed",
      hash: "4b9c53903e11",
      weight: 3,
    },
    {
      id: "position",
      hash: "0d9c8f2e0fec",
      weight: 2,
    },
    {
      id: "behind-lorry",
      hash: "307ca3545dce",
      weight: 3,
    },
    {
      id: "tap-door",
      hash: "b253d101bd81",
      weight: 5,
    },
    {
      id: "types",
      hash: "974a43b83b4f",
      weight: 2,
    },
    {
      id: "read-1",
      hash: "a686dfa8216e",
      weight: 1,
    },
  ],
  "tired-eyes": [
    {
      id: "hook",
      hash: "532f9a3bbca9",
      weight: 5,
    },
    {
      id: "tired-brain",
      hash: "d533b56ff6ea",
      weight: 2,
    },
    {
      id: "tired-lab",
      hash: "65a44e1518d5",
      weight: 5,
    },
    {
      id: "mix-thinking",
      hash: "c22259530c0c",
      weight: 3,
    },
    {
      id: "eyes-close",
      hash: "ff371bb15910",
      weight: 2,
    },
    {
      id: "yawning",
      hash: "a87e96d55eb0",
      weight: 3,
    },
    {
      id: "what-tires-you",
      hash: "d400821ae842",
      weight: 2,
    },
    {
      id: "causes-cures",
      hash: "21be5e1f0dfc",
      weight: 4,
    },
    {
      id: "night-roads",
      hash: "ed7c4412b91a",
      weight: 2,
    },
    {
      id: "watch-long-drive",
      hash: "6af9ad4a8ede",
      weight: 3,
    },
    {
      id: "fumes",
      hash: "0126533a4857",
      weight: 2,
    },
    {
      id: "drowsy-exhaust",
      hash: "02a2a51a97f4",
      weight: 3,
    },
    {
      id: "read-1",
      hash: "830454291edc",
      weight: 1,
    },
  ],
  "the-phone": [
    {
      id: "hook",
      hash: "1e826b566a9f",
      weight: 3,
    },
    {
      id: "eyes-hands-mind",
      hash: "cfe24ca0343a",
      weight: 2,
    },
    {
      id: "phone-lab",
      hash: "504cb2683796",
      weight: 5,
    },
    {
      id: "glance",
      hash: "281f6007cac6",
      weight: 5,
    },
    {
      id: "mix-distance",
      hash: "ce5680c048b8",
      weight: 2,
    },
    {
      id: "eyes-up",
      hash: "048f4acb82cd",
      weight: 5,
    },
    {
      id: "set-it-up",
      hash: "1c3c1bb09327",
      weight: 2,
    },
    {
      id: "fine-or-not",
      hash: "884a6bb92630",
      weight: 4,
    },
    {
      id: "watch-buzz",
      hash: "7786aeb11be3",
      weight: 3,
    },
    {
      id: "phone-law",
      hash: "06e6a7eb4cc3",
      weight: 2,
    },
    {
      id: "fine",
      hash: "8028da7e0770",
      weight: 3,
    },
    {
      id: "test-jam",
      hash: "1411dded0e45",
      weight: 3,
    },
    {
      id: "read-1",
      hash: "17550d245809",
      weight: 1,
    },
  ],
  "alcohol-and-drugs": [
    {
      id: "hook",
      hash: "4a1e260f4f1a",
      weight: 3,
    },
    {
      id: "feeling-fine",
      hash: "d88ae71b8eda",
      weight: 2,
    },
    {
      id: "drinks-lab",
      hash: "5df66871947b",
      weight: 5,
    },
    {
      id: "mix-thinking",
      hash: "124b328dbd05",
      weight: 3,
    },
    {
      id: "mix-boda",
      hash: "d7764b9c512d",
      weight: 3,
    },
    {
      id: "watch-night-out",
      hash: "f5870d92a9e7",
      weight: 3,
    },
    {
      id: "the-limits",
      hash: "329dff9a1cdc",
      weight: 2,
    },
    {
      id: "limit",
      hash: "95707a27366b",
      weight: 3,
    },
    {
      id: "who-zero",
      hash: "f94b90e67888",
      weight: 4,
    },
    {
      id: "test-roadblock",
      hash: "85a2332ce5f7",
      weight: 3,
    },
    {
      id: "medicine",
      hash: "4912708af71d",
      weight: 2,
    },
    {
      id: "drowsy-label",
      hash: "b6bf78fc63cf",
      weight: 3,
    },
    {
      id: "read-1",
      hash: "61bf6ccb26d9",
      weight: 1,
    },
  ],
  "belts-and-children": [
    {
      id: "hook",
      hash: "901860b6104e",
      weight: 3,
    },
    {
      id: "keeps-moving",
      hash: "c0768e827cad",
      weight: 2,
    },
    {
      id: "matatu",
      hash: "f68306698bc4",
      weight: 3,
    },
    {
      id: "fine",
      hash: "69fe5bf8d269",
      weight: 3,
    },
    {
      id: "belt-fits",
      hash: "1faedd2dc265",
      weight: 2,
    },
    {
      id: "fasten",
      hash: "78cb5515b7f4",
      weight: 3,
    },
    {
      id: "which-seat",
      hash: "a45c5a91b467",
      weight: 4,
    },
    {
      id: "watch-short-trip",
      hash: "7c899181136e",
      weight: 3,
    },
    {
      id: "child-law",
      hash: "9b189f9495dc",
      weight: 2,
    },
    {
      id: "test-taxi-back",
      hash: "3d35d0857afe",
      weight: 3,
    },
    {
      id: "read-1",
      hash: "9dfd1a28b1a2",
      weight: 1,
    },
  ],
  "road-rage": [
    {
      id: "hook",
      hash: "2f683d545bec",
      weight: 5,
    },
    {
      id: "two-angry-drivers",
      hash: "e1db4a666b54",
      weight: 2,
    },
    {
      id: "let-go",
      hash: "291382c3601e",
      weight: 4,
    },
    {
      id: "watch-cut-off",
      hash: "2d2bf240b4d7",
      weight: 3,
    },
    {
      id: "hooted-at",
      hash: "2668d6ad0eb2",
      weight: 3,
    },
    {
      id: "warn-not-punish",
      hash: "07a2a3428735",
      weight: 2,
    },
    {
      id: "horn",
      hash: "f80281609871",
      weight: 3,
    },
    {
      id: "bumped",
      hash: "92785a1f1e16",
      weight: 3,
    },
    {
      id: "courtesy",
      hash: "c928ca0f2e77",
      weight: 2,
    },
    {
      id: "courtesy-weak",
      hash: "1c84ba56cf0c",
      weight: 2,
    },
    {
      id: "three-elements",
      hash: "8d75546bd4e1",
      weight: 2,
    },
    {
      id: "test-patience",
      hash: "192cb8c85132",
      weight: 3,
    },
    {
      id: "read-1",
      hash: "3972ce490c01",
      weight: 1,
    },
  ],
  "night-driving": [
    {
      id: "hook",
      hash: "27ce9e05eba8",
      weight: 5,
    },
    {
      id: "inside-your-lights",
      hash: "e6c1d5cb080b",
      weight: 2,
    },
    {
      id: "beam-lab",
      hash: "1dae4a8c2f67",
      weight: 4,
    },
    {
      id: "see-40",
      hash: "097840011bac",
      weight: 3,
    },
    {
      id: "dip-for-others",
      hash: "759599560ec2",
      weight: 2,
    },
    {
      id: "dip-or-full",
      hash: "9825288b7812",
      weight: 4,
    },
    {
      id: "dazzled-card",
      hash: "3c29eb910c4b",
      weight: 2,
    },
    {
      id: "dazzled",
      hash: "6a468d62d3ef",
      weight: 3,
    },
    {
      id: "watch-glare",
      hash: "717bf004df1f",
      weight: 3,
    },
    {
      id: "reflective",
      hash: "9d902cd6450e",
      weight: 2,
    },
    {
      id: "sunglasses",
      hash: "7b2a57bfe3ec",
      weight: 3,
    },
    {
      id: "dipped-speed",
      hash: "e3b0e5700411",
      weight: 4,
    },
    {
      id: "read-1",
      hash: "b19647905c86",
      weight: 1,
    },
  ],
  "rain-and-aquaplaning": [
    {
      id: "hook",
      hash: "756e91f3a752",
      weight: 5,
    },
    {
      id: "water-and-grip",
      hash: "31588077ed7d",
      weight: 2,
    },
    {
      id: "rain-gap",
      hash: "956abd0bb040",
      weight: 5,
    },
    {
      id: "aquaplaning-card",
      hash: "b22c1b72cc35",
      weight: 2,
    },
    {
      id: "what-is",
      hash: "e721a7f8dfb9",
      weight: 3,
    },
    {
      id: "floating",
      hash: "97d49283432e",
      weight: 3,
    },
    {
      id: "watch-rain",
      hash: "4a387fd167bd",
      weight: 3,
    },
    {
      id: "puddles",
      hash: "76c99f66e73b",
      weight: 3,
    },
    {
      id: "prevent",
      hash: "e4413499576d",
      weight: 4,
    },
    {
      id: "smooth",
      hash: "bb568f51cba8",
      weight: 2,
    },
    {
      id: "read-1",
      hash: "a0ca37d92f08",
      weight: 1,
    },
  ],
  "fog-dust-mud": [
    {
      id: "hook",
      hash: "2a9f621cf0d6",
      weight: 3,
    },
    {
      id: "cant-see-cant-judge",
      hash: "4fd0d8a25043",
      weight: 2,
    },
    {
      id: "fog-do",
      hash: "9a5dc09bf1d8",
      weight: 4,
    },
    {
      id: "test-fog",
      hash: "f22f4635c87f",
      weight: 3,
    },
    {
      id: "watch-fog",
      hash: "3ebba1009912",
      weight: 3,
    },
    {
      id: "get-off-the-road",
      hash: "60046632ca73",
      weight: 2,
    },
    {
      id: "cant-see",
      hash: "d5084180017f",
      weight: 4,
    },
    {
      id: "parked-hit",
      hash: "d0571aecaead",
      weight: 2,
    },
    {
      id: "clean-lights",
      hash: "2fc1538c829f",
      weight: 2,
    },
    {
      id: "murram",
      hash: "1dde05e856e3",
      weight: 3,
    },
    {
      id: "ninety",
      hash: "2588f228f10b",
      weight: 3,
    },
    {
      id: "read-1",
      hash: "d041ac28cde5",
      weight: 1,
    },
  ],
  skids: [
    {
      id: "hook",
      hash: "bdf24f98d8d9",
      weight: 5,
    },
    {
      id: "grip-budget",
      hash: "af6d81b6d04f",
      weight: 2,
    },
    {
      id: "mix-mid-bend",
      hash: "4d2227057e4c",
      weight: 3,
    },
    {
      id: "front-or-back",
      hash: "aec9f8249979",
      weight: 2,
    },
    {
      id: "front-or-rear",
      hash: "ad6f998f487b",
      weight: 4,
    },
    {
      id: "watch-wet-turn",
      hash: "1e7ca1967187",
      weight: 3,
    },
    {
      id: "wet-turn",
      hash: "2e18ca8b6cdf",
      weight: 5,
    },
    {
      id: "getting-out",
      hash: "8d8ca6b9f428",
      weight: 2,
    },
    {
      id: "watch-recovery",
      hash: "37a473482dcb",
      weight: 3,
    },
    {
      id: "recover",
      hash: "1f013f2312ac",
      weight: 4,
    },
    {
      id: "look",
      hash: "2c99d14fde98",
      weight: 3,
    },
    {
      id: "test-skid",
      hash: "e25df1fce633",
      weight: 3,
    },
    {
      id: "read-1",
      hash: "44dd482335d3",
      weight: 1,
    },
  ],
  "braking-hard": [
    {
      id: "hook",
      hash: "b34955b59442",
      weight: 3,
    },
    {
      id: "turning-wheel-steers",
      hash: "6868017194c9",
      weight: 2,
    },
    {
      id: "test-abs",
      hash: "6fc051170e78",
      weight: 3,
    },
    {
      id: "threshold-card",
      hash: "49a21e2915c5",
      weight: 2,
    },
    {
      id: "abs-or-not",
      hash: "be86951f08a3",
      weight: 4,
    },
    {
      id: "locked",
      hash: "4be04252e0a9",
      weight: 3,
    },
    {
      id: "heel",
      hash: "a341bfc7beff",
      weight: 3,
    },
    {
      id: "steer-round",
      hash: "705eee6ad917",
      weight: 2,
    },
    {
      id: "steer-speed",
      hash: "ce8876040564",
      weight: 3,
    },
    {
      id: "watch-plant-steer",
      hash: "5bb3fafcc7b1",
      weight: 3,
    },
    {
      id: "push-pull",
      hash: "ef83adb19388",
      weight: 3,
    },
    {
      id: "read-1",
      hash: "804b3ad0c8fe",
      weight: 1,
    },
  ],
  "when-the-car-fails": [
    {
      id: "hook",
      hash: "2f96090444ba",
      weight: 3,
    },
    {
      id: "hold-your-line",
      hash: "3f05f901ecd7",
      weight: 2,
    },
    {
      id: "blowout",
      hash: "48125ff6436a",
      weight: 3,
    },
    {
      id: "brakes-gone",
      hash: "c0e63a87f266",
      weight: 2,
    },
    {
      id: "watch-brakes-gone",
      hash: "876ea6f3af0a",
      weight: 3,
    },
    {
      id: "brakes-fail",
      hash: "c278de9493ce",
      weight: 4,
    },
    {
      id: "drive-on",
      hash: "0c9d60aa9b89",
      weight: 2,
    },
    {
      id: "mix-pump",
      hash: "f6b6092d896c",
      weight: 3,
    },
    {
      id: "off-the-tarmac",
      hash: "0a7c205a06e3",
      weight: 2,
    },
    {
      id: "test-off-tarmac",
      hash: "bf9a67408dc5",
      weight: 3,
    },
    {
      id: "which-one",
      hash: "afa185e1d297",
      weight: 4,
    },
    {
      id: "read-1",
      hash: "717b98910037",
      weight: 1,
    },
  ],
  "stuck-and-in-the-dark": [
    {
      id: "hook",
      hash: "d883560f583e",
      weight: 3,
    },
    {
      id: "spinning-digs",
      hash: "d31bbd9c131c",
      weight: 2,
    },
    {
      id: "gear",
      hash: "77728004a525",
      weight: 3,
    },
    {
      id: "test-mud",
      hash: "f4b61b36f385",
      weight: 3,
    },
    {
      id: "rock-it-out",
      hash: "90177a9a71c0",
      weight: 2,
    },
    {
      id: "watch-rock",
      hash: "f0f770a957d1",
      weight: 3,
    },
    {
      id: "rock",
      hash: "02a3288b79f1",
      weight: 4,
    },
    {
      id: "traction",
      hash: "9a88834ca418",
      weight: 4,
    },
    {
      id: "lights-gone",
      hash: "84c716334a14",
      weight: 2,
    },
    {
      id: "lights-die",
      hash: "8a6c27c8e677",
      weight: 3,
    },
    {
      id: "no-lights",
      hash: "85925308b3aa",
      weight: 2,
    },
    {
      id: "ask-lights",
      hash: "1626c42df0d6",
      weight: 2,
    },
    {
      id: "read-1",
      hash: "3a14bb226a49",
      weight: 1,
    },
  ],
  "walk-around": [
    {
      id: "hook",
      hash: "8b7ef7754444",
      weight: 5,
    },
    {
      id: "find-it-first",
      hash: "d6b4589a5958",
      weight: 2,
    },
    {
      id: "tyre-checks",
      hash: "214ce15c8499",
      weight: 3,
    },
    {
      id: "over-inflated",
      hash: "18f33dc497bf",
      weight: 2,
    },
    {
      id: "lights-need-a-helper",
      hash: "cb78c88746f8",
      weight: 2,
    },
    {
      id: "reverse-lights",
      hash: "3b7d62650570",
      weight: 3,
    },
    {
      id: "kit-and-papers",
      hash: "221672482e31",
      weight: 2,
    },
    {
      id: "kit-or-papers",
      hash: "653523c37253",
      weight: 4,
    },
    {
      id: "test-exterior",
      hash: "cb6d0dc1a7ce",
      weight: 3,
    },
    {
      id: "walk-round",
      hash: "21573eb9b43c",
      weight: 3,
    },
    {
      id: "drive-or-fix",
      hash: "d339eb37ba55",
      weight: 4,
    },
    {
      id: "read-1",
      hash: "cf3a148213ff",
      weight: 1,
    },
  ],
  "checks-from-the-seat": [
    {
      id: "hook",
      hash: "ae052e6c3efa",
      weight: 3,
    },
    {
      id: "is-it-sound",
      hash: "fb5ef57a40f0",
      weight: 2,
    },
    {
      id: "brakes",
      hash: "765aee8efcce",
      weight: 3,
    },
    {
      id: "steering",
      hash: "4966cf5bbe98",
      weight: 3,
    },
    {
      id: "under-the-bonnet",
      hash: "bdf503ee4979",
      weight: 2,
    },
    {
      id: "would-catch",
      hash: "7e2b5db9bba4",
      weight: 4,
    },
    {
      id: "brake-fluid",
      hash: "4d44b37d3f2a",
      weight: 3,
    },
    {
      id: "before-school-run",
      hash: "e075eb89a46f",
      weight: 3,
    },
    {
      id: "out-or-in",
      hash: "bec37be944d9",
      weight: 4,
    },
    {
      id: "inside-list",
      hash: "fbb696d666fd",
      weight: 3,
    },
    {
      id: "read-1",
      hash: "3ddc8eb4b977",
      weight: 1,
    },
  ],
  "symptom-cause-fix": [
    {
      id: "hook",
      hash: "7dc173617834",
      weight: 3,
    },
    {
      id: "read-the-warning",
      hash: "a36d71cae452",
      weight: 2,
    },
    {
      id: "where",
      hash: "3115e61b38e7",
      weight: 4,
    },
    {
      id: "shake",
      hash: "77a91367435a",
      weight: 3,
    },
    {
      id: "heavy-steering",
      hash: "45407a453f0f",
      weight: 3,
    },
    {
      id: "hose",
      hash: "9d336a13140f",
      weight: 3,
    },
    {
      id: "flat-battery",
      hash: "c7db1d930463",
      weight: 3,
    },
    {
      id: "service-early",
      hash: "c5551053da4f",
      weight: 2,
    },
    {
      id: "pm-what",
      hash: "a0684855c41a",
      weight: 3,
    },
    {
      id: "pm-schedule",
      hash: "5b237601dddc",
      weight: 3,
    },
    {
      id: "read-1",
      hash: "184661446c6f",
      weight: 1,
    },
  ],
  "loads-and-limits": [
    {
      id: "hook",
      hash: "f5ba57283de9",
      weight: 3,
    },
    {
      id: "built-for-a-load",
      hash: "cd51432f6d4a",
      weight: 2,
    },
    {
      id: "may-or-not",
      hash: "82bf446653e7",
      weight: 4,
    },
    {
      id: "b1",
      hash: "5542c6c657be",
      weight: 3,
    },
    {
      id: "low-and-central",
      hash: "748bde5c5c1a",
      weight: 2,
    },
    {
      id: "load-where",
      hash: "88108b21b45b",
      weight: 3,
    },
    {
      id: "roof",
      hash: "ab7e971472bc",
      weight: 2,
    },
    {
      id: "weight-on-the-road",
      hash: "817d94acc2a4",
      weight: 2,
    },
    {
      id: "towing-speed",
      hash: "ae686904e762",
      weight: 3,
    },
    {
      id: "loading-for-the-shamba",
      hash: "b9309ecc2d8a",
      weight: 3,
    },
    {
      id: "weight-sign",
      hash: "0c8216c60508",
      weight: 3,
    },
    {
      id: "ask-class-b",
      hash: "ca0da8dec9b8",
      weight: 2,
    },
    {
      id: "read-1",
      hash: "e64cad7e09c9",
      weight: 1,
    },
  ],
  "make-it-safe": [
    {
      id: "hook",
      hash: "3cc04964a0bb",
      weight: 5,
    },
    {
      id: "safe-first",
      hash: "09286a903068",
      weight: 2,
    },
    {
      id: "dangers",
      hash: "e3d1497bb39a",
      weight: 4,
    },
    {
      id: "warn-the-traffic",
      hash: "a5fcb5a89d20",
      weight: 2,
    },
    {
      id: "place-triangles",
      hash: "7e4b482cab65",
      weight: 4,
    },
    {
      id: "bend",
      hash: "fe5079b0ce38",
      weight: 3,
    },
    {
      id: "test-triangles",
      hash: "25c442205da6",
      weight: 3,
    },
    {
      id: "then-help",
      hash: "34be1328d2eb",
      weight: 2,
    },
    {
      id: "who-moves",
      hash: "66c8774554fa",
      weight: 3,
    },
    {
      id: "watch-safe",
      hash: "6b15b6a92370",
      weight: 3,
    },
    {
      id: "first-steps",
      hash: "8a0e0e4f3d3e",
      weight: 4,
    },
    {
      id: "read-1",
      hash: "48abe9d24d97",
      weight: 1,
    },
  ],
  "calling-for-help": [
    {
      id: "hook",
      hash: "d7dac219e721",
      weight: 3,
    },
    {
      id: "which-number",
      hash: "e78dff5b20e8",
      weight: 2,
    },
    {
      id: "numbers",
      hash: "f5bb346b3047",
      weight: 3,
    },
    {
      id: "others",
      hash: "9ec3122bc2e6",
      weight: 3,
    },
    {
      id: "what-to-say",
      hash: "8a45fc306383",
      weight: 2,
    },
    {
      id: "the-call",
      hash: "244be1e68518",
      weight: 4,
    },
    {
      id: "where",
      hash: "b98f4d56a39e",
      weight: 3,
    },
    {
      id: "stay-on-the-line",
      hash: "4017ee85e33a",
      weight: 2,
    },
    {
      id: "test-stay",
      hash: "db978c392f6a",
      weight: 3,
    },
    {
      id: "watch-call",
      hash: "e844dfbdb3d5",
      weight: 3,
    },
    {
      id: "tell-or-not",
      hash: "55f4f99ba2fc",
      weight: 4,
    },
    {
      id: "read-1",
      hash: "b3a0a8efad91",
      weight: 1,
    },
  ],
  "dr-abc": [
    {
      id: "hook",
      hash: "78066f8c98e1",
      weight: 3,
    },
    {
      id: "dr-abc-why",
      hash: "958e5e42e206",
      weight: 2,
    },
    {
      id: "ask-dr",
      hash: "8fda35c07698",
      weight: 2,
    },
    {
      id: "a-and-b",
      hash: "73aeffe4982c",
      weight: 2,
    },
    {
      id: "airway",
      hash: "f8ab7c9aac0e",
      weight: 3,
    },
    {
      id: "c-is-cpr",
      hash: "b1fe730ebb94",
      weight: 2,
    },
    {
      id: "feel-the-beat",
      hash: "f87362718ded",
      weight: 4,
    },
    {
      id: "gasping",
      hash: "a0e86506a913",
      weight: 3,
    },
    {
      id: "untrained",
      hash: "0b73317d9e5a",
      weight: 3,
    },
    {
      id: "push-rhythm",
      hash: "dbfed49c6eb5",
      weight: 4,
    },
    {
      id: "watch-abc",
      hash: "246bd057b14d",
      weight: 3,
    },
    {
      id: "dr-abc",
      hash: "a3a4687419cd",
      weight: 4,
    },
    {
      id: "test-not-breathing",
      hash: "20d21a8027e8",
      weight: 3,
    },
    {
      id: "read-1",
      hash: "578e9f8c33e1",
      weight: 1,
    },
  ],
  "bleeding-burns-shock": [
    {
      id: "hook",
      hash: "0f8e3f61fb62",
      weight: 3,
    },
    {
      id: "three-jobs",
      hash: "588ff4ed5021",
      weight: 2,
    },
    {
      id: "ten-minutes",
      hash: "0914c234ce96",
      weight: 3,
    },
    {
      id: "cool-a-burn",
      hash: "c8048071da25",
      weight: 2,
    },
    {
      id: "burn",
      hash: "c83b7ad578b5",
      weight: 3,
    },
    {
      id: "burn-time",
      hash: "33514501a399",
      weight: 3,
    },
    {
      id: "shock-card",
      hash: "325de9e72de3",
      weight: 2,
    },
    {
      id: "shock-signs",
      hash: "f3dbadda0258",
      weight: 4,
    },
    {
      id: "watch-bleed",
      hash: "6af2599303ee",
      weight: 3,
    },
    {
      id: "shock-care",
      hash: "d146bc62fd54",
      weight: 3,
    },
    {
      id: "test-late-shock",
      hash: "2fddbf4fb993",
      weight: 3,
    },
    {
      id: "read-1",
      hash: "f368da014adf",
      weight: 1,
    },
  ],
  "recovery-and-reporting": [
    {
      id: "hook",
      hash: "8c411013ddf6",
      weight: 3,
    },
    {
      id: "on-her-side",
      hash: "30b7c98235b9",
      weight: 2,
    },
    {
      id: "who-recovery",
      hash: "c60bc4521149",
      weight: 3,
    },
    {
      id: "watch-roll",
      hash: "8551adc6fdb4",
      weight: 3,
    },
    {
      id: "roll",
      hash: "dc305ab7be0c",
      weight: 4,
    },
    {
      id: "keep-checking",
      hash: "823c921a5d1f",
      weight: 2,
    },
    {
      id: "mix-stops-breathing",
      hash: "1a7212ff54d6",
      weight: 3,
    },
    {
      id: "stop-and-give",
      hash: "64af6eef968c",
      weight: 2,
    },
    {
      id: "after",
      hash: "3239182d9429",
      weight: 4,
    },
    {
      id: "report-it",
      hash: "4be38a7727c9",
      weight: 2,
    },
    {
      id: "must-report",
      hash: "ee9ccd3cc6ca",
      weight: 3,
    },
    {
      id: "test-dog",
      hash: "2fad7e3b0918",
      weight: 3,
    },
    {
      id: "read-1",
      hash: "8f0e700992fc",
      weight: 1,
    },
  ],
  "act-and-code": [
    {
      id: "hook",
      hash: "11d653d93387",
      weight: 3,
    },
    {
      id: "law-and-advice",
      hash: "aa5c85e520a6",
      weight: 2,
    },
    {
      id: "rules-are-law",
      hash: "a430fa01ff1a",
      weight: 3,
    },
    {
      id: "code-is-advice",
      hash: "f34b1544428a",
      weight: 2,
    },
    {
      id: "in-court",
      hash: "1902dccc5b86",
      weight: 3,
    },
    {
      id: "code-offence",
      hash: "b11a5f1de458",
      weight: 2,
    },
    {
      id: "what-a-road-is",
      hash: "6f2092a614d6",
      weight: 2,
    },
    {
      id: "what-is-a-road",
      hash: "d3ca6470accd",
      weight: 3,
    },
    {
      id: "what-binds-me",
      hash: "6e69ab79f30f",
      weight: 3,
    },
    {
      id: "act-or-code",
      hash: "a8fca250e00c",
      weight: 4,
    },
    {
      id: "test-code",
      hash: "4d1cf64dd45c",
      weight: 3,
    },
    {
      id: "read-1",
      hash: "eab4ffe190ee",
      weight: 1,
    },
  ],
  "pdl-and-l-plates": [
    {
      id: "hook",
      hash: "0f5891f80d59",
      weight: 3,
    },
    {
      id: "why-a-learner-has-help",
      hash: "2cef6b0e75d6",
      weight: 2,
    },
    {
      id: "who-sits",
      hash: "0d80cbb6b325",
      weight: 3,
    },
    {
      id: "l-plates-card",
      hash: "a46ce9b46d0a",
      weight: 2,
    },
    {
      id: "test-l-plates",
      hash: "3269ba391b1e",
      weight: 3,
    },
    {
      id: "no-plates-fine",
      hash: "a82032fe5edd",
      weight: 3,
    },
    {
      id: "nobody-pays",
      hash: "d435f7bac1ca",
      weight: 2,
    },
    {
      id: "free-lift",
      hash: "40a22d433db7",
      weight: 2,
    },
    {
      id: "runs-out",
      hash: "b7e36920e576",
      weight: 3,
    },
    {
      id: "sunday-drive",
      hash: "d591fe6c219c",
      weight: 3,
    },
    {
      id: "allowed",
      hash: "07cc0b21ceff",
      weight: 4,
    },
    {
      id: "read-1",
      hash: "8949c378ab5d",
      weight: 1,
    },
  ],
  "licence-classes": [
    {
      id: "hook",
      hash: "e4ecfb4dc997",
      weight: 3,
    },
    {
      id: "why-classes",
      hash: "63d12e1877c2",
      weight: 2,
    },
    {
      id: "friends-probox",
      hash: "5efd8c0d3d69",
      weight: 3,
    },
    {
      id: "b2-auto",
      hash: "5c87d4f59013",
      weight: 2,
    },
    {
      id: "b3-card",
      hash: "6cc4f0810282",
      weight: 2,
    },
    {
      id: "b3-age",
      hash: "0136f39d8948",
      weight: 3,
    },
    {
      id: "seven-passengers",
      hash: "3a1927711e70",
      weight: 2,
    },
    {
      id: "minibus",
      hash: "eafbdc2fafaf",
      weight: 3,
    },
    {
      id: "choosing-a-class",
      hash: "ba4bd0d4a3ec",
      weight: 3,
    },
    {
      id: "which-b",
      hash: "1e62b24dca12",
      weight: 4,
    },
    {
      id: "test-b1",
      hash: "0e6a663b882f",
      weight: 3,
    },
    {
      id: "read-1",
      hash: "e5ddb541338a",
      weight: 1,
    },
  ],
  "documents-and-fines": [
    {
      id: "hook",
      hash: "c7dabafdbcff",
      weight: 3,
    },
    {
      id: "the-check",
      hash: "a06417e3e3d4",
      weight: 2,
    },
    {
      id: "carry-what",
      hash: "8cf0706f26d0",
      weight: 3,
    },
    {
      id: "test-produce",
      hash: "7c6030840728",
      weight: 3,
    },
    {
      id: "instant-fines",
      hash: "7687f06d9174",
      weight: 2,
    },
    {
      id: "fines",
      hash: "853938e33bd9",
      weight: 4,
    },
    {
      id: "speeding-bands",
      hash: "36c3de1d9b3e",
      weight: 2,
    },
    {
      id: "speeding",
      hash: "ca9fdb5c235f",
      weight: 3,
    },
    {
      id: "pay-or-deny",
      hash: "8d9c914a94b2",
      weight: 2,
    },
    {
      id: "deny",
      hash: "6bab9b30cf71",
      weight: 3,
    },
    {
      id: "waiyaki-check",
      hash: "a90ada4e4ed7",
      weight: 3,
    },
    {
      id: "paperwork",
      hash: "971e9bd1fe30",
      weight: 3,
    },
    {
      id: "read-1",
      hash: "f408de2d6d98",
      weight: 1,
    },
  ],
  "people-and-goods": [
    {
      id: "hook",
      hash: "959f7a8575e1",
      weight: 3,
    },
    {
      id: "carrying-for-pay",
      hash: "9d087cb2392b",
      weight: 2,
    },
    {
      id: "hazardous",
      hash: "d898cfc68ef5",
      weight: 4,
    },
    {
      id: "weight-and-papers",
      hash: "49d5426bf972",
      weight: 2,
    },
    {
      id: "goods-limit",
      hash: "c270be66d3e7",
      weight: 2,
    },
    {
      id: "goods-docs",
      hash: "639a42a60509",
      weight: 3,
    },
    {
      id: "hours-and-courtesy",
      hash: "b6b7b242149f",
      weight: 2,
    },
    {
      id: "hours",
      hash: "1361547f4148",
      weight: 3,
    },
    {
      id: "saturday-job",
      hash: "b78739fdfe71",
      weight: 3,
    },
    {
      id: "gas-job",
      hash: "d0e00257d7d0",
      weight: 3,
    },
    {
      id: "courtesy",
      hash: "fedf1c54260b",
      weight: 3,
    },
    {
      id: "read-1",
      hash: "675eb8a30483",
      weight: 1,
    },
  ],
  "test-day": [
    {
      id: "hook",
      hash: "a81ab376fb0b",
      weight: 3,
    },
    {
      id: "how-the-test-runs",
      hash: "afdf9f4bd482",
      weight: 2,
    },
    {
      id: "parts",
      hash: "c01678501724",
      weight: 4,
    },
    {
      id: "learner-to-licensed",
      hash: "e6ce262c9558",
      weight: 2,
    },
    {
      id: "bring",
      hash: "49ddfd0112c6",
      weight: 3,
    },
    {
      id: "after-pass",
      hash: "6a7441ec4797",
      weight: 3,
    },
    {
      id: "test-morning",
      hash: "0883581deef8",
      weight: 3,
    },
    {
      id: "mix-move-off",
      hash: "78bf6a074ebc",
      weight: 3,
    },
    {
      id: "read-1",
      hash: "021f9810600f",
      weight: 1,
    },
    {
      id: "ask-road",
      hash: "b96b6eb9b92a",
      weight: 2,
    },
    {
      id: "ask-shapes",
      hash: "694fb912bd29",
      weight: 2,
    },
    {
      id: "ask-amber",
      hash: "a8013c8b2858",
      weight: 2,
    },
    {
      id: "ask-triangles",
      hash: "ed064f0adc0e",
      weight: 2,
    },
    {
      id: "ask-emergency",
      hash: "c4b7acb3e913",
      weight: 2,
    },
    {
      id: "read-2",
      hash: "a74b80640495",
      weight: 1,
    },
  ],
};
