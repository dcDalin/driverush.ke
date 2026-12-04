/**
 * The pictures saved with the theory course for offline (`vite.config.ts`
 * reads `course/cover/offline.gen.json`): the course covers' cars, people
 * and trees. The lesson scenes are 3D now; their files are listed from
 * `world-assets.gen.ts` (their traffic is played live, nothing to fetch). This test fails when the covers'
 * list changed and the file was not made again: `npm run build:lesson-offline`.
 */
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

import { expect, it } from "vitest";

const FILE = path.join(__dirname, "..", "course", "cover", "offline.gen.json");

it("lists every picture the course covers draw, for offline", async () => {
  const { COVER_PICTURES } = await import("../course/course-cover");
  const list = [...new Set(COVER_PICTURES)].sort();
  if (process.env.UPDATE_PICTURES) {
    writeFileSync(FILE, `${JSON.stringify(list, null, 2)}\n`);
  }
  const saved = JSON.parse(readFileSync(FILE, "utf8")) as string[];
  expect(saved).toEqual(list);
});
