import type { TheoryChapter } from "../course";

export const chapter = {
  id: "reading-the-road",
  n: 1,
  title: "Reading the road",
  handbookUnits: [2, 3, 9],
  lessons: [
    {
      id: "stop-or-give-way",
      title: "Stop or give way?",
      file: "01-reading-the-road/01-stop-or-give-way.mdx",
      drill: {
        title: "Drill the junction signs",
        text: "STOP, GIVE WAY and the warnings before them, on the sign trainer.",
        sign: "R.1",
        codes: ["R.1", "R.2", "W.28(a)", "W.27", "P.1"],
      },
    },
    {
      id: "red-amber-green",
      title: "Red, amber, green",
      file: "01-reading-the-road/02-red-amber-green.mdx",
    },
    {
      id: "lights-are-dead",
      title: "The lights are dead",
      file: "01-reading-the-road/03-the-lights-are-dead.mdx",
    },
    {
      id: "keep-left-and-lines",
      title: "Keep left, and the lines that say so",
      file: "01-reading-the-road/04-keep-left-and-lines.mdx",
    },
    {
      id: "crossings-and-kerbs",
      title: "Crossings and yellow kerbs",
      file: "01-reading-the-road/05-crossings-and-yellow-kerbs.mdx",
    },
  ],
  roadTestFile: "01-reading-the-road/road-test.mdx",
} as const satisfies TheoryChapter;
