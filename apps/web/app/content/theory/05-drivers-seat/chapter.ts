import type { TheoryChapter } from "../course";

export const chapter = {
  id: "drivers-seat",
  n: 5,
  title: "In the driver's seat",
  handbookUnits: [5, 8],
  lessons: [
    {
      id: "find-it-without-looking",
      title: "Find it without looking",
      file: "05-drivers-seat/01-find-it-without-looking.mdx",
    },
    {
      id: "cockpit-drill",
      title: "Before you turn the key",
      file: "05-drivers-seat/02-cockpit-drill.mdx",
    },
    {
      id: "warning-lights",
      title: "The light that just came on",
      file: "05-drivers-seat/03-warning-lights.mdx",
    },
    {
      id: "moving-off",
      title: "Moving off",
      file: "05-drivers-seat/04-moving-off.mdx",
    },
    {
      id: "stopping-and-parking",
      title: "Stopping at the kerb",
      file: "05-drivers-seat/05-stopping-and-parking.mdx",
    },
    {
      id: "the-right-gear",
      title: "The right gear",
      file: "05-drivers-seat/06-the-right-gear.mdx",
    },
  ],
  roadTestFile: "05-drivers-seat/road-test.mdx",
} as const satisfies TheoryChapter;
