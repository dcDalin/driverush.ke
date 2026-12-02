import type { TheoryChapter } from "../course";

export const chapter = {
  id: "what-happens-next",
  n: 4,
  title: "What happens next?",
  handbookUnits: [4, 7, 10, 11, 12, 14],
  lessons: [
    {
      id: "read-the-road-ahead",
      title: "What happens next?",
      file: "04-what-happens-next/01-what-happens-next.mdx",
    },
    {
      id: "child-behind-the-matatu",
      title: "The child behind the matatu",
      file: "04-what-happens-next/02-child-behind-the-matatu.mdx",
    },
    {
      id: "boda-in-the-gap",
      title: "Boda bodas in the gap",
      file: "04-what-happens-next/03-boda-in-the-gap.mdx",
    },
    {
      id: "stops-anywhere",
      title: "The matatu that stops anywhere",
      file: "04-what-happens-next/04-stops-anywhere.mdx",
    },
    {
      id: "doors-animals-potholes",
      title: "Doors, animals and potholes",
      file: "04-what-happens-next/05-doors-animals-potholes.mdx",
    },
    {
      id: "commentary-drive",
      title: "Say what you see",
      file: "04-what-happens-next/06-commentary-drive.mdx",
    },
  ],
  roadTestFile: "04-what-happens-next/road-test.mdx",
} as const satisfies TheoryChapter;
