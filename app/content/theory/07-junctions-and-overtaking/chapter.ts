import type { TheoryChapter } from "../course";

export const chapter = {
  id: "junctions-and-overtaking",
  n: 7,
  title: "Junctions, turns and overtaking",
  handbookUnits: [3, 8],
  lessons: [
    {
      id: "turning-at-junctions",
      title: "Turning without cutting corners",
      file: "07-junctions-and-overtaking/01-turning-at-junctions.mdx",
    },
    {
      id: "real-roundabouts",
      title: "Roundabouts on the real road",
      file: "07-junctions-and-overtaking/02-real-roundabouts.mdx",
    },
    {
      id: "overtaking",
      title: "Overtaking: when, where, never",
      file: "07-junctions-and-overtaking/03-overtaking.mdx",
    },
    {
      id: "bends-and-hills",
      title: "Bends and hills",
      file: "07-junctions-and-overtaking/04-bends-and-hills.mdx",
    },
    {
      id: "reversing-and-turns",
      title: "Reversing, J-turns and U-turns",
      file: "07-junctions-and-overtaking/05-reversing-and-turns.mdx",
    },
    {
      id: "crossings-and-hill-parking",
      title: "Level crossings and parking on a hill",
      file: "07-junctions-and-overtaking/06-crossings-and-hill-parking.mdx",
    },
  ],
  roadTestFile: "07-junctions-and-overtaking/road-test.mdx",
} as const satisfies TheoryChapter;
