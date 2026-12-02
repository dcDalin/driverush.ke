import type { TheoryChapter } from "../course";

export const chapter = {
  id: "at-a-crash",
  n: 12,
  title: "At a crash",
  handbookUnits: [18],
  lessons: [
    {
      id: "make-it-safe",
      title: "First, make it safe",
      file: "12-at-a-crash/01-make-it-safe.mdx",
    },
    {
      id: "calling-for-help",
      title: "Calling for help",
      file: "12-at-a-crash/02-calling-for-help.mdx",
    },
    {
      id: "dr-abc",
      title: "Danger, response, airway, breathing",
      file: "12-at-a-crash/03-dr-abc.mdx",
    },
    {
      id: "bleeding-burns-shock",
      title: "Bleeding, burns and shock",
      file: "12-at-a-crash/04-bleeding-burns-shock.mdx",
    },
    {
      id: "recovery-and-reporting",
      title: "The recovery position, and reporting",
      file: "12-at-a-crash/05-recovery-and-reporting.mdx",
    },
  ],
  roadTestFile: "12-at-a-crash/road-test.mdx",
} as const satisfies TheoryChapter;
