import type { TheoryChapter } from "../course";

export const chapter = {
  id: "talking-to-the-road",
  n: 6,
  title: "Talking to the road",
  handbookUnits: [2, 7, 9, 14],
  lessons: [
    {
      id: "mirror-signal-manoeuvre",
      title: "Mirror, signal, manoeuvre",
      file: "06-talking-to-the-road/01-mirror-signal-manoeuvre.mdx",
    },
    {
      id: "mirrors-and-blind-spots",
      title: "What your mirrors can't see",
      file: "06-talking-to-the-road/02-mirrors-and-blind-spots.mdx",
    },
    {
      id: "signal-timing",
      title: "Signal too early, too late",
      file: "06-talking-to-the-road/03-signal-timing.mdx",
    },
    {
      id: "horn-and-headlights",
      title: "The horn and the headlights",
      file: "06-talking-to-the-road/04-horn-and-headlights.mdx",
    },
    {
      id: "who-you-give-way-to",
      title: "Who you give way to",
      file: "06-talking-to-the-road/05-who-you-give-way-to.mdx",
    },
  ],
  roadTestFile: "06-talking-to-the-road/road-test.mdx",
} as const satisfies TheoryChapter;
