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
      id: "give-way",
      hash: "66135dc2bad7",
      weight: 5,
    },
    {
      id: "two-signs",
      hash: "110d5bf59ad3",
      weight: 2,
    },
    {
      id: "read-1",
      hash: "7e3941be8486",
      weight: 1,
    },
    {
      id: "which-sign",
      hash: "65f13ac60a03",
      weight: 4,
    },
    {
      id: "looks",
      hash: "012c23c39fcc",
      weight: 4,
    },
    {
      id: "gap",
      hash: "6eb53a0386ba",
      weight: 5,
    },
    {
      id: "must-stop",
      hash: "5de73cc2b5d7",
      weight: 3,
    },
    {
      id: "test-stop",
      hash: "aa312bc3dfae",
      weight: 3,
    },
    {
      id: "read-2",
      hash: "c53194bcb763",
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
      id: "cycle",
      hash: "f2c868becd01",
      weight: 5,
    },
    {
      id: "red-amber-moves",
      hash: "9ff3c941a83e",
      weight: 3,
    },
    {
      id: "read-1",
      hash: "d9e16db4a019",
      weight: 1,
    },
    {
      id: "sequence",
      hash: "939993cdd6f6",
      weight: 4,
    },
    {
      id: "before-green",
      hash: "ef8c26f381f0",
      weight: 3,
    },
    {
      id: "stop-or-go",
      hash: "630e1ba4c468",
      weight: 4,
    },
    {
      id: "amber-far",
      hash: "a0887be8f580",
      weight: 5,
    },
    {
      id: "amber-close",
      hash: "040e6c704f99",
      weight: 5,
    },
    {
      id: "blocked-green",
      hash: "2e829c3440b1",
      weight: 3,
    },
    {
      id: "mix-give-way",
      hash: "c7befac8b5fd",
      weight: 2,
    },
    {
      id: "test-amber",
      hash: "11e45aec20ec",
      weight: 3,
    },
    {
      id: "read-2",
      hash: "3e7b27b64fab",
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
      id: "first-move",
      hash: "3d05e7f3b69e",
      weight: 3,
    },
    {
      id: "read-1",
      hash: "79a91bb2c5b6",
      weight: 1,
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
      id: "wait-or-go",
      hash: "b934ab9ccce9",
      weight: 4,
    },
    {
      id: "looks-empty",
      hash: "8a568350ce23",
      weight: 5,
    },
    {
      id: "officer",
      hash: "740b687fd6e4",
      weight: 3,
    },
    {
      id: "mix-amber",
      hash: "6f2df7ebb3f5",
      weight: 3,
    },
    {
      id: "mix-stop",
      hash: "bef41435dd20",
      weight: 3,
    },
    {
      id: "test-blackout",
      hash: "ee4b99e772e6",
      weight: 3,
    },
    {
      id: "read-2",
      hash: "b6f009e60b44",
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
      id: "which-side",
      hash: "54e66d02fba4",
      weight: 3,
    },
    {
      id: "yellow-lines",
      hash: "4f36dffa91f9",
      weight: 2,
    },
    {
      id: "read-1",
      hash: "b872f08ed8ad",
      weight: 1,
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
      id: "read-2",
      hash: "394d9a95d780",
      weight: 1,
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
      id: "keep",
      hash: "ed6464c9b139",
      weight: 3,
    },
    {
      id: "mix-dead",
      hash: "6f22587b2809",
      weight: 2,
    },
    {
      id: "test-line",
      hash: "fa52375e3e22",
      weight: 3,
    },
    {
      id: "read-3",
      hash: "58588b355531",
      weight: 1,
    },
  ],
  "crossings-and-kerbs": [
    {
      id: "hook",
      hash: "f94305361804",
      weight: 3,
    },
    {
      id: "four-noes",
      hash: "a565625a7e65",
      weight: 2,
    },
    {
      id: "read-1",
      hash: "8aeec5eeef82",
      weight: 1,
    },
    {
      id: "at-the-kerb",
      hash: "fbbda863d0fe",
      weight: 4,
    },
    {
      id: "child",
      hash: "e9cd4986100e",
      weight: 4,
    },
    {
      id: "read-2",
      hash: "fd7ccc857824",
      weight: 1,
    },
    {
      id: "queue",
      hash: "4bf1cf0fa97f",
      weight: 3,
    },
    {
      id: "marshal",
      hash: "bfe7be308737",
      weight: 3,
    },
    {
      id: "not-here",
      hash: "a8969d2ac4e8",
      weight: 3,
    },
    {
      id: "mix-line",
      hash: "a9d1d1e7a73f",
      weight: 3,
    },
    {
      id: "test-kerb",
      hash: "71280bfdee98",
      weight: 3,
    },
    {
      id: "read-3",
      hash: "a924e03ba685",
      weight: 1,
    },
  ],
  "stopping-distance": [
    {
      id: "hook",
      hash: "2b3134b30cc3",
      weight: 3,
    },
    {
      id: "read-1",
      hash: "c6b6d64b78d9",
      weight: 1,
    },
    {
      id: "explore",
      hash: "088132aa98b4",
      weight: 5,
    },
    {
      id: "grey-part",
      hash: "5c8d89823c39",
      weight: 3,
    },
    {
      id: "read-2",
      hash: "7f2dc3128497",
      weight: 1,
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
      id: "what-lengthens",
      hash: "4b9ab8bbab38",
      weight: 4,
    },
    {
      id: "read-3",
      hash: "63fe5e633896",
      weight: 1,
    },
    {
      id: "challenge",
      hash: "2de72a741ed4",
      weight: 5,
    },
    {
      id: "mix-pedestrians",
      hash: "183bbb1953b1",
      weight: 3,
    },
    {
      id: "test-sum",
      hash: "8c8b37ae0e9c",
      weight: 3,
    },
    {
      id: "read-4",
      hash: "0117a11fe71c",
      weight: 1,
    },
  ],
  "four-second-rule": [
    {
      id: "hook",
      hash: "10849b02801f",
      weight: 3,
    },
    {
      id: "count",
      hash: "03e089914151",
      weight: 5,
    },
    {
      id: "faster-count",
      hash: "fdd9a9deaa38",
      weight: 3,
    },
    {
      id: "read-1",
      hash: "691d4f78595f",
      weight: 1,
    },
    {
      id: "steps",
      hash: "80d0f647189a",
      weight: 4,
    },
    {
      id: "how-many",
      hash: "b5115575a575",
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
      id: "cut-in",
      hash: "88191f1dcdc1",
      weight: 3,
    },
    {
      id: "mix-tired",
      hash: "671469a30626",
      weight: 3,
    },
    {
      id: "test-gap",
      hash: "e2b585cd04a9",
      weight: 3,
    },
    {
      id: "read-2",
      hash: "0226988bd0b2",
      weight: 1,
    },
  ],
};
