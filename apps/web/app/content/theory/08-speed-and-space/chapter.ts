import type { TheoryChapter } from "../course";

export const chapter = {
  id: "speed-and-space",
  n: 8,
  title: "Speed and space",
  handbookUnits: [10, 11],
  lessons: [
    {
      id: "speed-limits",
      title: "The numbers on the sign, and the ones that aren't",
      file: "08-speed-and-space/01-speed-limits.mdx",
    },
    {
      id: "thirty-or-fifty",
      title: "30 or 50: does it matter?",
      file: "08-speed-and-space/02-thirty-or-fifty.mdx",
    },
    {
      id: "stopping-distance",
      title: "Stopping distance",
      file: "08-speed-and-space/03-stopping-distance.mdx",
    },
    {
      id: "four-second-rule",
      title: "The 4-second rule",
      file: "08-speed-and-space/04-four-second-rule.mdx",
    },
    {
      id: "coasting",
      title: "Coasting is a trap",
      file: "08-speed-and-space/05-coasting.mdx",
    },
    {
      id: "space-around-you",
      title: "Space around you",
      file: "08-speed-and-space/06-space-around-you.mdx",
    },
  ],
  roadTestFile: "08-speed-and-space/road-test.mdx",
} as const satisfies TheoryChapter;
