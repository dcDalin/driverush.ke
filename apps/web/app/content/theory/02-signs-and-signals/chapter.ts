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
      drill: {
        title: "Try the shapes on the sign trainer",
        text: "Name each sign from the chart, its shape first. Rounds bring back the ones you miss.",
        sign: "R.2",
      },
    },
    {
      id: "must-and-must-not",
      title: "Must, and must not",
      file: "02-signs-and-signals/02-must-and-must-not.mdx",
      drill: {
        title: "Drill the blue circles",
        text: "A round of the signs that tell you what you must do, on the sign trainer.",
        sign: "M.1",
        category: "mandatory",
      },
    },
    {
      id: "who-may-pass",
      title: "Who may pass, and what fits",
      file: "02-signs-and-signals/03-who-may-pass.mdx",
      drill: {
        title: "Drill the red rings",
        text: "A round of the signs that keep road users out and set limits, on the sign trainer.",
        sign: "P.11",
        category: "prohibitory",
      },
    },
    {
      id: "warning-signs",
      title: "Signs that warn",
      file: "02-signs-and-signals/04-warning-signs.mdx",
      drill: {
        title: "Drill the triangles",
        text: "A round of the warning signs, on the sign trainer.",
        sign: "W.4",
        category: "warning",
      },
    },
    {
      id: "road-ahead",
      title: "Warnings about the road itself",
      file: "02-signs-and-signals/05-road-ahead.mdx",
      drill: {
        title: "Drill the triangles",
        text: "A round of the warning signs, on the sign trainer.",
        sign: "W.4",
        category: "warning",
      },
    },
    {
      id: "information-signs",
      title: "Signs that inform and guide",
      file: "02-signs-and-signals/06-information-signs.mdx",
      drill: {
        title: "Drill the rectangles",
        text: "A round of the information signs, on the sign trainer.",
        sign: "1.31",
        category: "informatory",
      },
    },
    {
      id: "finding-your-way",
      title: "Signs that show the way",
      file: "02-signs-and-signals/07-finding-your-way.mdx",
      drill: {
        title: "Drill the rectangles",
        text: "A round of the information and direction signs, on the sign trainer.",
        sign: "1.1",
        category: "informatory",
      },
    },
    {
      id: "who-wins",
      title: "The officer, the light, the sign",
      file: "02-signs-and-signals/08-who-wins.mdx",
    },
    {
      id: "arms-and-lights",
      title: "Arms out of windows",
      file: "02-signs-and-signals/09-arms-and-lights.mdx",
    },
  ],
  roadTestFile: "02-signs-and-signals/road-test.mdx",
  drill: {
    title: "Train the whole chart",
    text: "The sign trainer: rounds that bring back the signs you miss, by class or all together.",
    sign: "R.1",
  },
} as const satisfies TheoryChapter;
