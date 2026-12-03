import type { TheoryChapter } from "../course";

export const chapter = {
  id: "bad-conditions",
  n: 10,
  title: "Bad conditions and emergencies",
  handbookUnits: [12, 13, 14],
  lessons: [
    {
      id: "night-driving",
      title: "Night and dazzle",
      file: "10-bad-conditions/01-night-driving.mdx",
    },
    {
      id: "rain-and-aquaplaning",
      title: "Rain and standing water",
      file: "10-bad-conditions/02-rain-and-aquaplaning.mdx",
    },
    {
      id: "fog-dust-mud",
      title: "Fog, dust and mud",
      file: "10-bad-conditions/03-fog-dust-mud.mdx",
    },
    {
      id: "skids",
      title: "Skids",
      file: "10-bad-conditions/04-skids.mdx",
    },
    {
      id: "braking-hard",
      title: "Braking hard: ABS or not",
      file: "10-bad-conditions/05-braking-hard.mdx",
    },
    {
      id: "when-the-car-fails",
      title: "Brakes fail, a tyre bursts",
      file: "10-bad-conditions/06-when-the-car-fails.mdx",
    },
    {
      id: "stuck-and-in-the-dark",
      title: "Stuck in mud, lights gone",
      file: "10-bad-conditions/07-stuck-and-in-the-dark.mdx",
    },
  ],
  roadTestFile: "10-bad-conditions/road-test.mdx",
} as const satisfies TheoryChapter;
