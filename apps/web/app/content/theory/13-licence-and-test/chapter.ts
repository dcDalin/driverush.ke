import type { TheoryChapter } from "../course";

export const chapter = {
  id: "licence-and-test",
  n: 13,
  title: "Licence, law and test day",
  handbookUnits: [1, 2, 16, 17, 19, 20, 21],
  lessons: [
    {
      id: "act-and-code",
      title: "The Act and the Code",
      file: "13-licence-and-test/01-act-and-code.mdx",
    },
    {
      id: "pdl-and-l-plates",
      title: "Your PDL and L plates",
      file: "13-licence-and-test/02-pdl-and-l-plates.mdx",
    },
    {
      id: "licence-classes",
      title: "What Class B lets you drive",
      file: "13-licence-and-test/03-licence-classes.mdx",
    },
    {
      id: "documents-and-fines",
      title: "Stopped at a police check",
      file: "13-licence-and-test/04-documents-and-fines.mdx",
    },
    {
      id: "people-and-goods",
      title: "Carrying people and goods",
      file: "13-licence-and-test/05-people-and-goods.mdx",
    },
    {
      id: "test-day",
      title: "Test day, and the examiner asks",
      file: "13-licence-and-test/06-test-day.mdx",
    },
  ],
  roadTestFile: "13-licence-and-test/road-test.mdx",
} as const satisfies TheoryChapter;
