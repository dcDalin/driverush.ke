import type { TheoryChapter } from "../course";

export const chapter = {
  id: "your-car",
  n: 11,
  title: "Your car",
  handbookUnits: [5, 6, 15],
  lessons: [
    {
      id: "walk-around",
      title: "The walk-around",
      file: "11-your-car/01-walk-around.mdx",
    },
    {
      id: "checks-from-the-seat",
      title: "Checks from the seat, and under the bonnet",
      file: "11-your-car/02-checks-from-the-seat.mdx",
    },
    {
      id: "symptom-cause-fix",
      title: "Symptom, cause, fix",
      file: "11-your-car/03-symptom-cause-fix.mdx",
    },
    {
      id: "loads-and-limits",
      title: "What Class B may carry",
      file: "11-your-car/04-loads-and-limits.mdx",
    },
  ],
  roadTestFile: "11-your-car/road-test.mdx",
} as const satisfies TheoryChapter;
