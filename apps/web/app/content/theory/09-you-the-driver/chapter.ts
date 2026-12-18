import type { TheoryChapter } from "../course";

export const chapter = {
  id: "you-the-driver",
  n: 9,
  title: "You, the driver",
  handbookUnits: [4],
  lessons: [
    {
      id: "tired-eyes",
      title: "Tired eyes",
      file: "09-you-the-driver/01-tired-eyes.mdx",
    },
    {
      id: "the-phone",
      title: "The phone in your lap",
      file: "09-you-the-driver/02-the-phone.mdx",
    },
    {
      id: "alcohol-and-drugs",
      title: "Two beers and a ride home",
      file: "09-you-the-driver/03-alcohol-and-drugs.mdx",
    },
    {
      id: "belts-and-children",
      title: "Belts, children and passengers",
      file: "09-you-the-driver/04-belts-and-children.mdx",
    },
    {
      id: "road-rage",
      title: "When someone cuts you off",
      file: "09-you-the-driver/05-road-rage.mdx",
    },
  ],
  roadTestFile: "09-you-the-driver/road-test.mdx",
} as const satisfies TheoryChapter;
