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
      hash: "564a40082455",
      weight: 2,
    },
    {
      id: "must-stop",
      hash: "bb2d8c6aeedf",
      weight: 3,
    },
    {
      id: "give-way-card",
      hash: "4da93e07fc54",
      weight: 2,
    },
    {
      id: "give-way-3d",
      hash: "a445eae9eb6d",
      weight: 2,
    },
    {
      id: "give-way",
      hash: "66135dc2bad7",
      weight: 5,
    },
    {
      id: "which-sign-swipe",
      hash: "9a388f89cc00",
      weight: 4,
    },
    {
      id: "right-left-right",
      hash: "78025dee7dcd",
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
  "board-roads": [],
  "red-amber-green": [
    {
      id: "hook",
      hash: "46c751913465",
      weight: 5,
    },
    {
      id: "turns",
      hash: "df6616d4c178",
      weight: 2,
    },
    {
      id: "lights-ahead-3d",
      hash: "af9de0fdf94e",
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
      hash: "15a3a6359503",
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
      id: "stop-or-go-swipe",
      hash: "503410699bac",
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
      hash: "d4e7428fbd81",
      weight: 2,
    },
    {
      id: "looks-empty",
      hash: "e72be7e74144",
      weight: 5,
    },
    {
      id: "wait-for-all",
      hash: "9459cde00173",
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
      id: "wait-or-go-swipe",
      hash: "a253e41b6a07",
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
      hash: "7389113c8ff7",
      weight: 2,
    },
    {
      id: "watch-keep-left",
      hash: "509dfe0fc6be",
      weight: 2,
    },
    {
      id: "which-side",
      hash: "41c6a61e9e7d",
      weight: 3,
    },
    {
      id: "keep-left-or-not",
      hash: "e4c972d7c5a8",
      weight: 4,
    },
    {
      id: "broken-or-continuous",
      hash: "12f665ebb8ee",
      weight: 2,
    },
    {
      id: "watch-lorry",
      hash: "6e6f7dbc9469",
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
      hash: "9876b1f7e847",
      weight: 2,
    },
    {
      id: "which-line",
      hash: "24cd81601e88",
      weight: 4,
    },
    {
      id: "read-1",
      hash: "0789598f404d",
      weight: 1,
    },
  ],
  "crossings-and-kerbs": [
    {
      id: "hook",
      hash: "2a6928abb522",
      weight: 3,
    },
    {
      id: "kept-clear",
      hash: "5bcfd6b13eb1",
      weight: 2,
    },
    {
      id: "at-the-kerb-swipe",
      hash: "e471aafe14dc",
      weight: 4,
    },
    {
      id: "test-kerb",
      hash: "1b0db4297b6f",
      weight: 3,
    },
    {
      id: "crossing",
      hash: "28d8af2617b7",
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
      hash: "8b9c5372faa3",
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
  "lanes-and-angles-board": [],
  "sign-shapes": [
    {
      id: "hook",
      hash: "2a9100913ca1",
      weight: 3,
    },
    {
      id: "shape-first",
      hash: "c367e789f301",
      weight: 2,
    },
    {
      id: "shape-job",
      hash: "53d99d919eeb",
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
      hash: "fa0b53a331d5",
      weight: 2,
    },
    {
      id: "stop-3d",
      hash: "0bf6f7bd8502",
      weight: 2,
    },
    {
      id: "triangle-exception",
      hash: "661aa0ff6d7d",
      weight: 2,
    },
    {
      id: "stop-sides-type",
      hash: "43572c159f4e",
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
      hash: "5b2c7f27f4b6",
      weight: 2,
    },
    {
      id: "must-or-not-swipe",
      hash: "0c5cc765b93d",
      weight: 4,
    },
    {
      id: "pass-left",
      hash: "204c935146b6",
      weight: 3,
    },
    {
      id: "no-u-turn-3d",
      hash: "1d0155f2631a",
      weight: 2,
    },
    {
      id: "road-closed",
      hash: "3bf7392b480d",
      weight: 3,
    },
    {
      id: "both-the-law",
      hash: "212913c2843d",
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
      id: "blue-circles",
      hash: "f6db24a43177",
      weight: 3,
    },
    {
      id: "blue-is-advice",
      hash: "6d6f52c98b03",
      weight: 2,
    },
    {
      id: "order-ends",
      hash: "7a46f894bb86",
      weight: 2,
    },
    {
      id: "end-of-limit",
      hash: "91cf225bcb6c",
      weight: 3,
    },
    {
      id: "sprint",
      hash: "95ce82ae6555",
      weight: 3,
    },
    {
      id: "read-1",
      hash: "70e858880834",
      weight: 1,
    },
  ],
  "who-may-pass": [
    {
      id: "hook",
      hash: "bdb48f959e25",
      weight: 3,
    },
    {
      id: "picture-keeps-out",
      hash: "3d1b07688124",
      weight: 2,
    },
    {
      id: "may-you-go",
      hash: "1628ad9cc08e",
      weight: 4,
    },
    {
      id: "kept-out",
      hash: "f7853c917066",
      weight: 3,
    },
    {
      id: "numbers-are-limits",
      hash: "23460c8376f9",
      weight: 2,
    },
    {
      id: "height-3d",
      hash: "6a8a7fd021d7",
      weight: 2,
    },
    {
      id: "height-load",
      hash: "adde0f58ee67",
      weight: 3,
    },
    {
      id: "hear-width",
      hash: "898917adca71",
      weight: 3,
    },
    {
      id: "watch-lorry",
      hash: "267bf5434727",
      weight: 3,
    },
    {
      id: "narrow-place",
      hash: "301ab602df00",
      weight: 2,
    },
    {
      id: "narrow-bridge",
      hash: "6254fb149800",
      weight: 3,
    },
    {
      id: "more-rings",
      hash: "5a2e8bdf6c8e",
      weight: 3,
    },
    {
      id: "end-all",
      hash: "8af6850ee977",
      weight: 2,
    },
    {
      id: "sprint",
      hash: "2fb756b8f546",
      weight: 3,
    },
    {
      id: "read-1",
      hash: "c21e8c8a1306",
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
      hash: "e551747bdfb3",
      weight: 2,
    },
    {
      id: "wait-to-see",
      hash: "79b35ad110a3",
      weight: 2,
    },
    {
      id: "what-it-warns",
      hash: "1cdd55ba3ffe",
      weight: 4,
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
      hash: "22fb661bcd9d",
      weight: 2,
    },
    {
      id: "what-to-look-for",
      hash: "bbdbbc3b511a",
      weight: 4,
    },
    {
      id: "markers",
      hash: "4ac519ca8893",
      weight: 2,
    },
    {
      id: "rail",
      hash: "c4c26c25b660",
      weight: 3,
    },
    {
      id: "test-rocks",
      hash: "a62f75dee0ea",
      weight: 3,
    },
    {
      id: "sprint",
      hash: "cfda1b314196",
      weight: 3,
    },
    {
      id: "read-1",
      hash: "2358b74a9223",
      weight: 1,
    },
  ],
  "road-ahead": [
    {
      id: "hook",
      hash: "81c842f123f5",
      weight: 3,
    },
    {
      id: "shape-of-road",
      hash: "2f06681121f7",
      weight: 2,
    },
    {
      id: "bends-3d",
      hash: "e5d3c5c823f6",
      weight: 2,
    },
    {
      id: "narrows-right",
      hash: "6ae373c0d397",
      weight: 3,
    },
    {
      id: "road-shape",
      hash: "481e2e7ea65a",
      weight: 3,
    },
    {
      id: "surface",
      hash: "6d78a6337993",
      weight: 2,
    },
    {
      id: "hear-loose",
      hash: "fd678cef1709",
      weight: 3,
    },
    {
      id: "watch-murram",
      hash: "2a3c22b7a6be",
      weight: 3,
    },
    {
      id: "junction-ahead",
      hash: "8c792f5f2622",
      weight: 2,
    },
    {
      id: "lights-ahead",
      hash: "7f10341b8029",
      weight: 3,
    },
    {
      id: "hazard-ahead",
      hash: "d98fddaddbe8",
      weight: 3,
    },
    {
      id: "junctions",
      hash: "0fba536b30d8",
      weight: 3,
    },
    {
      id: "what-it-changes",
      hash: "72f211d57ea1",
      weight: 4,
    },
    {
      id: "sprint",
      hash: "7897734a7f4a",
      weight: 3,
    },
    {
      id: "read-1",
      hash: "5bda79aab321",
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
      hash: "ab76b71d5c30",
      weight: 2,
    },
    {
      id: "no-through-end",
      hash: "ee1cb4e116c6",
      weight: 3,
    },
    {
      id: "blue-signs",
      hash: "4d1fbf63d497",
      weight: 3,
    },
    {
      id: "hear-hospital",
      hash: "b62bc8cf05a2",
      weight: 3,
    },
    {
      id: "look-alikes",
      hash: "3a9cac330cd6",
      weight: 2,
    },
    {
      id: "crossing-here",
      hash: "9cb270fe5b0d",
      weight: 3,
    },
    {
      id: "plates",
      hash: "384aa416a431",
      weight: 2,
    },
    {
      id: "plate-kinds",
      hash: "b92b97fe9b45",
      weight: 3,
    },
    {
      id: "watch-plate",
      hash: "c68bcefb418e",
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
      id: "choose-or-obey",
      hash: "2adff0b11632",
      weight: 4,
    },
    {
      id: "roadside",
      hash: "a9e83008c3e6",
      weight: 3,
    },
    {
      id: "read-1",
      hash: "128df3749616",
      weight: 1,
    },
  ],
  "roundabout-ways": [],
  "finding-your-way": [
    {
      id: "hook",
      hash: "e230781eee5a",
      weight: 3,
    },
    {
      id: "before",
      hash: "222e766370b2",
      weight: 2,
    },
    {
      id: "what-for",
      hash: "e6944b83a66d",
      weight: 3,
    },
    {
      id: "green-white",
      hash: "f72b468a46e4",
      weight: 2,
    },
    {
      id: "pointing",
      hash: "5d99c0b57b65",
      weight: 3,
    },
    {
      id: "watch-exit",
      hash: "6a141368bd19",
      weight: 3,
    },
    {
      id: "after",
      hash: "7c05b84af09c",
      weight: 2,
    },
    {
      id: "read-distance",
      hash: "a06a347d742f",
      weight: 3,
    },
    {
      id: "hear-route",
      hash: "09c1cc23e69e",
      weight: 3,
    },
    {
      id: "route-plate",
      hash: "68013a5ac794",
      weight: 3,
    },
    {
      id: "gates",
      hash: "b38ad0bca8a2",
      weight: 3,
    },
    {
      id: "fuel-out",
      hash: "45314949bc8e",
      weight: 3,
    },
    {
      id: "sprint",
      hash: "07a36e19ab88",
      weight: 3,
    },
    {
      id: "read-1",
      hash: "f85f2f1042ba",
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
      hash: "8361a67013c1",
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
      hash: "d2bdae5e56d7",
      weight: 2,
    },
    {
      id: "whose-signal",
      hash: "60c949905811",
      weight: 4,
    },
    {
      id: "sirens",
      hash: "7a1f2dc3090a",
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
      hash: "07895e5f6731",
      weight: 3,
    },
    {
      id: "which-way",
      hash: "5d293930a248",
      weight: 4,
    },
    {
      id: "officers",
      hash: "e5d179d8d4db",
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
      hash: "847e083b7881",
      weight: 2,
    },
    {
      id: "what-the-lamps-say",
      hash: "340eb12fadab",
      weight: 4,
    },
    {
      id: "not-a-promise",
      hash: "1ebae9081ee3",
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
      hash: "abd21a8471da",
      weight: 2,
    },
    {
      id: "one-or-two",
      hash: "663e3f758ec8",
      weight: 4,
    },
    {
      id: "reserve-and-kerb",
      hash: "8b786e3fef4c",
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
      hash: "4d10e3be4e18",
      weight: 4,
    },
    {
      id: "lane-and-angle",
      hash: "e4d4cb0f0a01",
      weight: 2,
    },
    {
      id: "beside-island",
      hash: "f32c2bced683",
      weight: 3,
    },
    {
      id: "keep-left-round",
      hash: "4e7067da8e61",
      weight: 4,
    },
    {
      id: "angles-card",
      hash: "86a6f544cfa4",
      weight: 2,
    },
    {
      id: "watch-angles",
      hash: "fd9e4fdfe4be",
      weight: 4,
    },
    {
      id: "lane-angle-way",
      hash: "472d0bcf1d7c",
      weight: 4,
    },
    {
      id: "full-circle",
      hash: "6e053cc46707",
      weight: 3,
    },
    {
      id: "lane-4-270",
      hash: "f4fd07439e9a",
      weight: 3,
    },
    {
      id: "full-circle-lane",
      hash: "f0d20256a92d",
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
      hash: "3ada76c2572f",
      weight: 1,
    },
  ],
  "four-lane-code": [
    {
      id: "hook",
      hash: "d2473a57a02b",
      weight: 4,
    },
    {
      id: "why-2124",
      hash: "6c060066c6a2",
      weight: 2,
    },
    {
      id: "lane-2",
      hash: "e8c7b6d4f4df",
      weight: 4,
    },
    {
      id: "inside-lanes",
      hash: "0ad544d4ad5a",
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
      hash: "b0229e63e321",
      weight: 3,
    },
    {
      id: "count-2124",
      hash: "49ee6b905d28",
      weight: 2,
    },
    {
      id: "code",
      hash: "91ab0f1c041e",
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
      hash: "00f0f66b2097",
      weight: 3,
    },
    {
      id: "why-215",
      hash: "bb75b30225ba",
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
      hash: "3395ec5ff5ab",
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
      id: "four-or-three",
      hash: "72ba74abcde9",
      weight: 4,
    },
    {
      id: "read-1",
      hash: "0f59f8b0e742",
      weight: 1,
    },
  ],
  "angle-and-flush": [
    {
      id: "hook",
      hash: "336b69f1ea5e",
      weight: 3,
    },
    {
      id: "two-zones",
      hash: "df14e919be7a",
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
      hash: "5e18b100beb9",
      weight: 4,
    },
    {
      id: "flush-zone",
      hash: "a4b462af3feb",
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
      hash: "4b3f1d912ad7",
      weight: 2,
    },
    {
      id: "through-parking",
      hash: "e75cc8c30f79",
      weight: 3,
    },
    {
      id: "last-resort",
      hash: "c3abed904478",
      weight: 4,
    },
    {
      id: "roundabout-rules",
      hash: "c60ab94a2d84",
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
      hash: "05bd47c19900",
      weight: 2,
    },
    {
      id: "clue-or-not",
      hash: "5ddfb3fb9ccf",
      weight: 4,
    },
    {
      id: "boda",
      hash: "0e1e71d9cbaa",
      weight: 5,
    },
    {
      id: "one-second",
      hash: "604cae43b459",
      weight: 3,
    },
    {
      id: "clue-buys-time",
      hash: "1dbefb44f83d",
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
      hash: "b4c40bd2f830",
      weight: 5,
    },
    {
      id: "hides-people",
      hash: "59a3562c6c41",
      weight: 2,
    },
    {
      id: "where-from",
      hash: "09b617564fcc",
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
      hash: "65b0ab33cfdd",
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
      hash: "6165bb5319c2",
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
      hash: "e5ec90482df6",
      weight: 2,
    },
    {
      id: "boda-on-the-left",
      hash: "25d1e4a7e6ae",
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
      hash: "0758b3385234",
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
      hash: "6a9d30cac818",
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
      hash: "9e145f905721",
      weight: 5,
    },
    {
      id: "stops-for-the-fare",
      hash: "25264a5230de",
      weight: 2,
    },
    {
      id: "read-the-matatu",
      hash: "bde3c015bccc",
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
      hash: "cb1f160984b8",
      weight: 3,
    },
    {
      id: "brake",
      hash: "65271f89d81e",
      weight: 5,
    },
    {
      id: "mix-lights",
      hash: "f0f8edddfaec",
      weight: 2,
    },
    {
      id: "room-behind",
      hash: "6012ba881b6c",
      weight: 2,
    },
    {
      id: "pull-out",
      hash: "0c238b8fc58e",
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
      hash: "b1ddbf09f9d3",
      weight: 5,
    },
    {
      id: "animals-by-the-road",
      hash: "9756dfa90457",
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
      hash: "a33b07a29c96",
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
      hash: "1d9edb9e0351",
      weight: 1,
    },
  ],
  "commentary-drive": [
    {
      id: "hook",
      hash: "75269abb8a49",
      weight: 5,
    },
    {
      id: "say-it",
      hash: "0775c8c3944c",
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
      id: "see-might",
      hash: "c9bafd259433",
      weight: 4,
    },
    {
      id: "why-say-it",
      hash: "8694dfd22ab0",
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
      hash: "e337d2435ad9",
      weight: 2,
    },
    {
      id: "in-the-car",
      hash: "5d5fa6842d0c",
      weight: 3,
    },
    {
      id: "hand-or-foot",
      hash: "8c1c27c183cd",
      weight: 4,
    },
    {
      id: "clutch",
      hash: "807bccb0bf55",
      weight: 3,
    },
    {
      id: "stop-then-hold",
      hash: "53512e17dc6c",
      weight: 2,
    },
    {
      id: "watch-controls",
      hash: "0937e286f203",
      weight: 3,
    },
    {
      id: "slope",
      hash: "fe01b3921eda",
      weight: 3,
    },
    {
      id: "tell-and-be-told",
      hash: "19817f37dd09",
      weight: 2,
    },
    {
      id: "side-mirror",
      hash: "7f0564457283",
      weight: 3,
    },
    {
      id: "one-job",
      hash: "bcef7be20fb2",
      weight: 4,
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
      hash: "2f003ab82c89",
      weight: 2,
    },
    {
      id: "seat",
      hash: "1e4cb3c563ba",
      weight: 3,
    },
    {
      id: "then-the-rest",
      hash: "55a718b55c2c",
      weight: 2,
    },
    {
      id: "drill-in-the-car",
      hash: "df096d2d85e8",
      weight: 3,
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
      hash: "0637929cade8",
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
      hash: "ee505adebacc",
      weight: 2,
    },
    {
      id: "hot-or-not",
      hash: "28a4e5c9adb2",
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
      hash: "41f42a1df93c",
      weight: 2,
    },
    {
      id: "the-dashboard",
      hash: "ee00e008f47c",
      weight: 3,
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
      id: "find-gauge",
      hash: "0efb58d42945",
      weight: 3,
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
      hash: "c9c28652e66b",
      weight: 2,
    },
    {
      id: "start",
      hash: "07d958ae32c1",
      weight: 4,
    },
    {
      id: "mirrors-signal-first",
      hash: "6bc677790e70",
      weight: 2,
    },
    {
      id: "move-off",
      hash: "f2ff6d0deef7",
      weight: 4,
    },
    {
      id: "move-off-in-the-car",
      hash: "6ef2ac7e234a",
      weight: 3,
    },
    {
      id: "signal-first",
      hash: "c5750fc10c0d",
      weight: 2,
    },
    {
      id: "pull-away",
      hash: "6fa30e2dbdf9",
      weight: 5,
    },
    {
      id: "biting-point",
      hash: "cec81c283d20",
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
      hash: "9f2665b8b356",
      weight: 1,
    },
  ],
  "stopping-and-parking": [
    {
      id: "hook",
      hash: "52131578f179",
      weight: 5,
    },
    {
      id: "stop-for-behind",
      hash: "cd77423f5215",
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
      hash: "66d632faf91b",
      weight: 2,
    },
    {
      id: "clutch-metres",
      hash: "d59a9d08008e",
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
      id: "stop-in-the-car",
      hash: "f0ce4a240518",
      weight: 3,
    },
    {
      id: "once-stopped",
      hash: "2f7722b68535",
      weight: 2,
    },
    {
      id: "before-or-after",
      hash: "f22a2184581d",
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
      hash: "f3f4edc4c57b",
      weight: 2,
    },
    {
      id: "lower-or-higher",
      hash: "f892d1f47c8c",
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
      id: "gears-in-the-car",
      hash: "069083766177",
      weight: 3,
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
      hash: "953442e0edb8",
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
      hash: "8650d1b57f29",
      weight: 2,
    },
    {
      id: "msm-order",
      hash: "d73db1ddeb60",
      weight: 4,
    },
    {
      id: "msm-in-the-car",
      hash: "ee04b39127f1",
      weight: 3,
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
      hash: "661dea62257f",
      weight: 2,
    },
    {
      id: "watch-msm",
      hash: "8dc9583ea678",
      weight: 3,
    },
    {
      id: "msm-overtake",
      hash: "3182cc310179",
      weight: 2,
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
      hash: "83347ebb7984",
      weight: 3,
    },
    {
      id: "what-mirrors-miss",
      hash: "79b71cc4dcf2",
      weight: 2,
    },
    {
      id: "centre-or-door",
      hash: "babdbea89f73",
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
      hash: "50e94a122fce",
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
      hash: "0ab8786803b4",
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
      hash: "fb1965a263aa",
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
      hash: "e6e7c91cb8c1",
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
      id: "check-again",
      hash: "ca8cbbbedf75",
      weight: 3,
    },
    {
      id: "hand-signal",
      hash: "9296f6a9ef22",
      weight: 3,
    },
    {
      id: "trust-the-turn",
      hash: "88e94713697a",
      weight: 2,
    },
    {
      id: "read-signal",
      hash: "4d05be819867",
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
      hash: "4f9de9e8c3dc",
      weight: 3,
    },
    {
      id: "horn-and-beam",
      hash: "07092442e3e8",
      weight: 2,
    },
    {
      id: "hoot-or-dont",
      hash: "c44adfb7d6aa",
      weight: 4,
    },
    {
      id: "green-hoot",
      hash: "d569e454d5ac",
      weight: 2,
    },
    {
      id: "dip-the-beam",
      hash: "b02f8d0d5bc6",
      weight: 2,
    },
    {
      id: "horn-and-lights-in-the-car",
      hash: "8d2714198fd3",
      weight: 3,
    },
    {
      id: "watch-night",
      hash: "1daee1be0840",
      weight: 3,
    },
    {
      id: "dip-metres",
      hash: "32f44f2e8b23",
      weight: 3,
    },
    {
      id: "following",
      hash: "e0f3674d22e9",
      weight: 3,
    },
    {
      id: "hilltops-and-glare",
      hash: "b9eee766354a",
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
      hash: "3bfa93e88112",
      weight: 2,
    },
    {
      id: "must-you-give-way",
      hash: "52d633fc5563",
      weight: 4,
    },
    {
      id: "marshal",
      hash: "1d27c51b477e",
      weight: 2,
    },
    {
      id: "make-way-for-a-siren",
      hash: "0886344a7958",
      weight: 2,
    },
    {
      id: "watch-siren",
      hash: "49fb6f39baf9",
      weight: 3,
    },
    {
      id: "siren",
      hash: "4a9955006573",
      weight: 3,
    },
    {
      id: "mix-msm",
      hash: "e998f2a231da",
      weight: 4,
    },
    {
      id: "zebra-and-hill",
      hash: "2075ee97f174",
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
      hash: "d0b3db990e51",
      weight: 5,
    },
    {
      id: "two-halves",
      hash: "2401975ae8d0",
      weight: 2,
    },
    {
      id: "side-road-3d",
      hash: "a501c46a17cc",
      weight: 2,
    },
    {
      id: "which-half",
      hash: "84a2695a7105",
      weight: 3,
    },
    {
      id: "turning-left",
      hash: "c7885c5df808",
      weight: 2,
    },
    {
      id: "boda-left",
      hash: "aeff0333f0eb",
      weight: 5,
    },
    {
      id: "left-or-right",
      hash: "f31c4607e575",
      weight: 4,
    },
    {
      id: "mirrors-first",
      hash: "92ba16a40e13",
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
      hash: "c00afe6636db",
      weight: 2,
    },
    {
      id: "who-first",
      hash: "d0cd71cfb9b3",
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
      hash: "8967cb6f58df",
      weight: 2,
    },
    {
      id: "lane-3",
      hash: "e9f7617f9831",
      weight: 4,
    },
    {
      id: "arrows",
      hash: "c2d8d31e99e7",
      weight: 3,
    },
    {
      id: "keep-your-lane",
      hash: "42835896486f",
      weight: 2,
    },
    {
      id: "watch-rush-hour",
      hash: "5d40b191ebff",
      weight: 3,
    },
    {
      id: "on-it",
      hash: "26f27ec8b8c7",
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
      hash: "1a21e2e56728",
      weight: 5,
    },
    {
      id: "see-it-all",
      hash: "bfe4acb994ef",
      weight: 2,
    },
    {
      id: "watch-keep-left",
      hash: "62e824c307c8",
      weight: 2,
    },
    {
      id: "see-what",
      hash: "878bd424fbdd",
      weight: 3,
    },
    {
      id: "never-here",
      hash: "0330e43aec9c",
      weight: 2,
    },
    {
      id: "never-or-may",
      hash: "509ebf5ce380",
      weight: 4,
    },
    {
      id: "test-fork",
      hash: "a0db767279da",
      weight: 3,
    },
    {
      id: "watch-lorry",
      hash: "43cf59478e89",
      weight: 3,
    },
    {
      id: "pass",
      hash: "f391eb3bf9c4",
      weight: 5,
    },
    {
      id: "being-overtaken",
      hash: "5542a0895148",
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
      hash: "d0f6311335db",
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
      id: "bend-in-the-car",
      hash: "eae6673f8ee9",
      weight: 3,
    },
    {
      id: "hidden-round-it",
      hash: "4c80a27360d5",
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
      hash: "2e23d99ce9a1",
      weight: 2,
    },
    {
      id: "descent-3d",
      hash: "27fe84e7fe87",
      weight: 2,
    },
    {
      id: "up-or-down",
      hash: "5c8f84822213",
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
      hash: "2a0fdf741b7b",
      weight: 4,
    },
    {
      id: "look-round",
      hash: "552f21094ba9",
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
      hash: "486f2d29d0cc",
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
      hash: "5e6261ffd528",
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
      hash: "4c2681b7ab6f",
      weight: 2,
    },
    {
      id: "wait-or-cross",
      hash: "e994cbde4332",
      weight: 4,
    },
    {
      id: "still-flashing",
      hash: "bc6e891624df",
      weight: 2,
    },
    {
      id: "cannot-roll",
      hash: "b17f6ae19c1e",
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
      id: "leave-car-in-the-car",
      hash: "302552a28235",
      weight: 3,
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
      hash: "889a68af1806",
      weight: 3,
    },
    {
      id: "limits",
      hash: "f83dee5891bb",
      weight: 2,
    },
    {
      id: "limit-3d",
      hash: "c773e1d43c09",
      weight: 2,
    },
    {
      id: "town-psv-typed",
      hash: "e7489a5332ea",
      weight: 3,
    },
    {
      id: "find-speedo",
      hash: "eb2baa2a3231",
      weight: 3,
    },
    {
      id: "open-road",
      hash: "63e94a3c0c0e",
      weight: 2,
    },
    {
      id: "limits-match",
      hash: "8fe5247fdd1d",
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
      hash: "515af63c4cfc",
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
      hash: "73beeb4c900b",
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
      hash: "3f736fed8d4c",
      weight: 2,
    },
    {
      id: "slow-swipe",
      hash: "45fded647abe",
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
      id: "hook-metres",
      hash: "4958b7d4cbb1",
      weight: 3,
    },
    {
      id: "two-parts",
      hash: "c27119d4a62d",
      weight: 2,
    },
    {
      id: "explore",
      hash: "191217822e1b",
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
      hash: "ed7b19cf960c",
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
      hash: "1318e9138837",
      weight: 2,
    },
    {
      id: "gap-at-80",
      hash: "78939b09a24c",
      weight: 3,
    },
    {
      id: "faster-count",
      hash: "9efe8a387d22",
      weight: 3,
    },
    {
      id: "count-it",
      hash: "dafa1be1c33b",
      weight: 2,
    },
    {
      id: "count",
      hash: "03e089914151",
      weight: 5,
    },
    {
      id: "steps",
      hash: "2e6d87acef6a",
      weight: 4,
    },
    {
      id: "rain-or-fog",
      hash: "99a5a96bc4ec",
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
      id: "enough-swipe",
      hash: "cf6c26b949b7",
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
      hash: "517d100b1a83",
      weight: 2,
    },
    {
      id: "coasting-in-the-car",
      hash: "0fbed1a1da6d",
      weight: 3,
    },
    {
      id: "fuel",
      hash: "4c10f8b879f8",
      weight: 2,
    },
    {
      id: "coasting-swipe",
      hash: "da6ba2f52f8c",
      weight: 4,
    },
    {
      id: "no-control",
      hash: "b1d6fb0c87d2",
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
      hash: "f3d83d738f7b",
      weight: 3,
    },
    {
      id: "which-brakes",
      hash: "8661819791b9",
      weight: 2,
    },
    {
      id: "front-work",
      hash: "caa9c3e8065b",
      weight: 3,
    },
    {
      id: "handbrake-typed",
      hash: "321692065bad",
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
      hash: "cb2c4601591a",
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
      hash: "0b6ac0847faa",
      weight: 2,
    },
    {
      id: "flow",
      hash: "41b1874d1df3",
      weight: 2,
    },
    {
      id: "matatu-stops",
      hash: "07d7b7d2e2fc",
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
      hash: "7381efd93404",
      weight: 2,
    },
    {
      id: "keep-left-watch",
      hash: "8b283a479893",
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
      hash: "7e4ff5d62f33",
      weight: 5,
    },
    {
      id: "tired-brain",
      hash: "e640bffa7e96",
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
      hash: "cfd19e584fa0",
      weight: 2,
    },
    {
      id: "asleep-metres",
      hash: "7223b255ff0d",
      weight: 3,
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
      hash: "26023b9186c3",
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
      hash: "ff6452f23598",
      weight: 2,
    },
    {
      id: "phone-lab",
      hash: "504cb2683796",
      weight: 5,
    },
    {
      id: "glance",
      hash: "d96c95b14b4e",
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
      hash: "1e82eeb435e6",
      weight: 2,
    },
    {
      id: "fine-swipe",
      hash: "8789c366e537",
      weight: 4,
    },
    {
      id: "watch-buzz",
      hash: "7786aeb11be3",
      weight: 3,
    },
    {
      id: "phone-law",
      hash: "07bb90fcadb2",
      weight: 2,
    },
    {
      id: "fine-typed",
      hash: "7d194467dc2c",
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
      hash: "e5b71328fee5",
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
      hash: "bf62f1b58953",
      weight: 3,
    },
    {
      id: "watch-night-out",
      hash: "f5870d92a9e7",
      weight: 3,
    },
    {
      id: "the-limits",
      hash: "1e239946a895",
      weight: 2,
    },
    {
      id: "limit-typed",
      hash: "02555a69a646",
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
      hash: "0b421fdc429f",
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
      hash: "f96a612d2a3a",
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
      hash: "34a618131485",
      weight: 2,
    },
    {
      id: "fasten",
      hash: "78cb5515b7f4",
      weight: 3,
    },
    {
      id: "seat-swipe",
      hash: "0ed3604cdd2f",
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
      hash: "96e05073f5d1",
      weight: 2,
    },
    {
      id: "let-go-swipe",
      hash: "59f2a835066a",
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
      hash: "5de3dbc2f9f8",
      weight: 3,
    },
    {
      id: "bumped",
      hash: "92785a1f1e16",
      weight: 3,
    },
    {
      id: "courtesy",
      hash: "efbdffa00745",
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
      hash: "6b8fb72d94e8",
      weight: 5,
    },
    {
      id: "inside-your-lights",
      hash: "5b8110147526",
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
      hash: "b3571465e38b",
      weight: 2,
    },
    {
      id: "dip-swipe",
      hash: "aed45d1e943a",
      weight: 4,
    },
    {
      id: "dazzled-card",
      hash: "2efccc08c66a",
      weight: 2,
    },
    {
      id: "dazzled",
      hash: "6a468d62d3ef",
      weight: 3,
    },
    {
      id: "watch-glare",
      hash: "cefcdfaf9321",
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
      hash: "36f8a9ef6466",
      weight: 5,
    },
    {
      id: "water-and-grip",
      hash: "025311890fe8",
      weight: 2,
    },
    {
      id: "rain-gap",
      hash: "956abd0bb040",
      weight: 5,
    },
    {
      id: "aquaplaning-card",
      hash: "6bc23bd1dae3",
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
      id: "prevent-swipe",
      hash: "85ed61e8a438",
      weight: 4,
    },
    {
      id: "smooth",
      hash: "bb568f51cba8",
      weight: 2,
    },
    {
      id: "read-1",
      hash: "89f70d16d1cd",
      weight: 1,
    },
  ],
  "fog-dust-mud": [
    {
      id: "hook",
      hash: "85a88993f817",
      weight: 3,
    },
    {
      id: "cant-see-cant-judge",
      hash: "6aed2540d31d",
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
      hash: "cd1c0fe36a4e",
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
      hash: "21077d325a69",
      weight: 2,
    },
    {
      id: "murram",
      hash: "1dde05e856e3",
      weight: 3,
    },
    {
      id: "ninety-typed",
      hash: "0e9a1aac3cb0",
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
      hash: "9fdb9c3fdc84",
      weight: 5,
    },
    {
      id: "grip-budget",
      hash: "35adff59afff",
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
      id: "front-rear-swipe",
      hash: "6deaa86aada7",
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
      hash: "10400ee2ff69",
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
      hash: "e943778d683d",
      weight: 3,
    },
    {
      id: "turning-wheel-steers",
      hash: "6d32a7a95dc8",
      weight: 2,
    },
    {
      id: "test-abs",
      hash: "6fc051170e78",
      weight: 3,
    },
    {
      id: "threshold-card",
      hash: "3e04f6332091",
      weight: 2,
    },
    {
      id: "abs-swipe",
      hash: "d370a72df12c",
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
      hash: "0ad0a380782d",
      weight: 2,
    },
    {
      id: "steer-speed-typed",
      hash: "b20aa983f7b3",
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
      hash: "e41bb29e03e9",
      weight: 2,
    },
    {
      id: "blowout",
      hash: "48125ff6436a",
      weight: 3,
    },
    {
      id: "brakes-gone",
      hash: "8961c2427b1e",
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
      id: "brakes-gone-in-the-car",
      hash: "0328679f3005",
      weight: 3,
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
      hash: "b19fd4b92b91",
      weight: 2,
    },
    {
      id: "test-off-tarmac",
      hash: "bf9a67408dc5",
      weight: 3,
    },
    {
      id: "which-match",
      hash: "83347cf3623f",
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
      hash: "992d57da0e26",
      weight: 3,
    },
    {
      id: "spinning-digs",
      hash: "d31bbd9c131c",
      weight: 2,
    },
    {
      id: "gear-typed",
      hash: "eaac084518da",
      weight: 3,
    },
    {
      id: "test-mud",
      hash: "f4b61b36f385",
      weight: 3,
    },
    {
      id: "rock-it-out",
      hash: "dfb2570bb343",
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
      hash: "dd4c20ef26ec",
      weight: 2,
    },
    {
      id: "lights-gone-in-the-car",
      hash: "a6b58733909a",
      weight: 3,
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
      hash: "768622f21571",
      weight: 5,
    },
    {
      id: "find-it-first",
      hash: "5b7f5bec9a0d",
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
      hash: "ea79d84d18d9",
      weight: 2,
    },
    {
      id: "reverse-lights",
      hash: "3b7d62650570",
      weight: 3,
    },
    {
      id: "kit-and-papers",
      hash: "1a2ceb35a711",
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
      hash: "cd7392795617",
      weight: 4,
    },
    {
      id: "read-1",
      hash: "48fdebdf7c06",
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
      hash: "8a2c70658d3d",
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
      hash: "e62eab25f46b",
      weight: 2,
    },
    {
      id: "would-catch",
      hash: "45470ede2ad8",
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
      hash: "d33dfa05d736",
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
      hash: "eb805cb6cd35",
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
      hash: "0dc6eb70f032",
      weight: 3,
    },
    {
      id: "hose",
      hash: "ff52cf3585aa",
      weight: 3,
    },
    {
      id: "fix-or-help",
      hash: "e252b9a936d7",
      weight: 4,
    },
    {
      id: "service-early",
      hash: "646c9cfb630e",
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
      hash: "caba60887cb4",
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
      hash: "037002cdc19c",
      weight: 2,
    },
    {
      id: "may-or-not",
      hash: "905cd37faa46",
      weight: 4,
    },
    {
      id: "b1",
      hash: "5542c6c657be",
      weight: 3,
    },
    {
      id: "low-and-central",
      hash: "1c98208ad414",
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
      hash: "d36243cb1986",
      weight: 2,
    },
    {
      id: "towing-speed",
      hash: "6b698667c657",
      weight: 3,
    },
    {
      id: "loading-for-the-shamba",
      hash: "c997efab2b42",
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
      hash: "cfce79c676cc",
      weight: 2,
    },
    {
      id: "dangers",
      hash: "0f3052b983a7",
      weight: 4,
    },
    {
      id: "warn-the-traffic",
      hash: "3f9df988984f",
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
      hash: "2dc053bf77a6",
      weight: 2,
    },
    {
      id: "who-moves",
      hash: "66c8774554fa",
      weight: 3,
    },
    {
      id: "watch-safe",
      hash: "ba7e7700b254",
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
      hash: "d88643d1c44d",
      weight: 2,
    },
    {
      id: "numbers",
      hash: "9178f801ba2f",
      weight: 3,
    },
    {
      id: "others",
      hash: "9ec3122bc2e6",
      weight: 3,
    },
    {
      id: "what-to-say",
      hash: "a8de4b38b115",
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
      hash: "13a4fca43b46",
      weight: 2,
    },
    {
      id: "test-stay",
      hash: "db978c392f6a",
      weight: 3,
    },
    {
      id: "watch-call",
      hash: "ed73c4e89389",
      weight: 3,
    },
    {
      id: "tell-or-not",
      hash: "9cd982b785d6",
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
      hash: "61329ec2fe85",
      weight: 2,
    },
    {
      id: "ask-dr",
      hash: "8fda35c07698",
      weight: 2,
    },
    {
      id: "a-and-b",
      hash: "8b6aa6d8f643",
      weight: 2,
    },
    {
      id: "airway",
      hash: "f8ab7c9aac0e",
      weight: 3,
    },
    {
      id: "c-is-cpr",
      hash: "65f75546a3d8",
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
      hash: "86cce5cd9a71",
      weight: 2,
    },
    {
      id: "ten-minutes",
      hash: "0914c234ce96",
      weight: 3,
    },
    {
      id: "cool-a-burn",
      hash: "1e4c2833212e",
      weight: 2,
    },
    {
      id: "burn",
      hash: "c83b7ad578b5",
      weight: 3,
    },
    {
      id: "burn-time",
      hash: "ac533f7cd00a",
      weight: 3,
    },
    {
      id: "shock-card",
      hash: "bd00cfff8f1e",
      weight: 2,
    },
    {
      id: "shock-signs",
      hash: "04985eea1a89",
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
      hash: "dff3fa067ea2",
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
      hash: "aba48a8c38c6",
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
      hash: "fcdf6197a908",
      weight: 4,
    },
    {
      id: "report-it",
      hash: "fa22da7304d3",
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
      hash: "706d3a350dc2",
      weight: 3,
    },
    {
      id: "law-and-advice",
      hash: "b1be72585463",
      weight: 2,
    },
    {
      id: "rules-are-law",
      hash: "9831fbf36154",
      weight: 3,
    },
    {
      id: "code-is-advice",
      hash: "b39fa22ec6f7",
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
      hash: "915be3d5715d",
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
      hash: "09c2871f507c",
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
      hash: "fc682ebd32a2",
      weight: 2,
    },
    {
      id: "who-sits",
      hash: "0d80cbb6b325",
      weight: 3,
    },
    {
      id: "l-plates-card",
      hash: "556d65521f50",
      weight: 2,
    },
    {
      id: "test-l-plates",
      hash: "3269ba391b1e",
      weight: 3,
    },
    {
      id: "no-plates-fine",
      hash: "f25f041394a4",
      weight: 3,
    },
    {
      id: "nobody-pays",
      hash: "481fc9fced08",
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
      hash: "030ca2bb9574",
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
      hash: "10371dc23188",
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
      hash: "8d022939b0c4",
      weight: 2,
    },
    {
      id: "b3-age",
      hash: "d2faa2d164d1",
      weight: 3,
    },
    {
      id: "seven-passengers",
      hash: "f11a0b08a722",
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
      hash: "2d63d8f110d4",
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
      hash: "51e391ff0c51",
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
      hash: "bdd4f3216fd1",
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
      hash: "60d4f6b12fa1",
      weight: 4,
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
      hash: "48dfa827a012",
      weight: 2,
    },
    {
      id: "hazardous",
      hash: "d8dcf3a0ae1a",
      weight: 4,
    },
    {
      id: "weight-and-papers",
      hash: "8bdd2021d8ae",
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
      hash: "cd3bc9eece41",
      weight: 2,
    },
    {
      id: "hours",
      hash: "210467e3e385",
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
      hash: "e29f9fae2d34",
      weight: 2,
    },
    {
      id: "parts",
      hash: "c01678501724",
      weight: 4,
    },
    {
      id: "learner-to-licensed",
      hash: "c2c8c4c7c35a",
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
      id: "road-part",
      hash: "98f1a39897d6",
      weight: 2,
    },
    {
      id: "read-1",
      hash: "19c6382c164a",
      weight: 1,
    },
    {
      id: "ask-keep-left",
      hash: "5450398d031d",
      weight: 2,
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
