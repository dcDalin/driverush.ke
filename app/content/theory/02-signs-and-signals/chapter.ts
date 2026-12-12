import type { TheoryChapter } from "../course";

export const chapter = {
  id: "signs-and-signals",
  n: 2,
  title: "Signs and signals",
  handbookUnits: [2, 9, 21],
  lessons: [
    {
      id: "sign-shapes",
      title: "Read a sign from far away",
      file: "02-signs-and-signals/01-sign-shapes.mdx",
    },
    {
      id: "must-and-must-not",
      title: "Must, and must not",
      file: "02-signs-and-signals/02-must-and-must-not.mdx",
    },
    {
      id: "warning-signs",
      title: "Signs that warn",
      file: "02-signs-and-signals/03-warning-signs.mdx",
    },
    {
      id: "information-signs",
      title: "Signs that inform and guide",
      file: "02-signs-and-signals/04-information-signs.mdx",
    },
    {
      id: "finding-your-way",
      title: "Signs that show the way",
      file: "02-signs-and-signals/05-finding-your-way.mdx",
    },
    {
      id: "who-wins",
      title: "The officer, the light, the sign",
      file: "02-signs-and-signals/06-who-wins.mdx",
    },
    {
      id: "arms-and-lights",
      title: "Arms out of windows",
      file: "02-signs-and-signals/07-arms-and-lights.mdx",
    },
  ],
  roadTestFile: "02-signs-and-signals/road-test.mdx",
} as const satisfies TheoryChapter;
