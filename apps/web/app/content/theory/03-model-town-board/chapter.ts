import type { TheoryChapter } from "../course";

export const chapter = {
  id: "model-town-board",
  n: 3,
  title: "The model town board",
  handbookUnits: [3],
  lessons: [
    {
      id: "board-features",
      title: "What the instructor will point at",
      file: "03-model-town-board/01-board-features.mdx",
    },
    {
      id: "lanes-and-angles",
      title: "Lanes and angles",
      file: "03-model-town-board/02-lanes-and-angles.mdx",
    },
    {
      id: "four-lane-code",
      title: "Why 2.1.2.4 works",
      file: "03-model-town-board/03-four-lane-code.mdx",
    },
    {
      id: "three-lane-code",
      title: "Why 2.1.5 works",
      file: "03-model-town-board/04-three-lane-code.mdx",
    },
    {
      id: "angle-and-flush",
      title: "Angle and flush parking",
      file: "03-model-town-board/05-angle-and-flush.mdx",
    },
    {
      id: "shortest-longest",
      title: "Shortest, longest, last resort",
      file: "03-model-town-board/06-shortest-longest.mdx",
    },
  ],
  roadTestFile: "03-model-town-board/road-test.mdx",
} as const satisfies TheoryChapter;
