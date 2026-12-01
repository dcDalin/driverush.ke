/**
 * The pictures saved with the theory course for offline (`vite.config.ts`
 * reads `custom/iso-offline.gen.json`): everything a scene, the course
 * road and the course covers can stand up, as each module lists it
 * (`PICTURES`). This test fails when a list changed and the file was not
 * made again: `npm run build:lesson-offline`.
 */
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

import { expect, it } from "vitest";

const FILE = path.join(__dirname, "custom", "iso-offline.gen.json");

it("lists every picture the course draws, for offline", async () => {
  const modules = await Promise.all([
    import("./custom/junction-scene"),
    import("./custom/traffic-lights"),
    import("./custom/stopping-distance-lab"),
    import("./custom/following-gap-lab"),
    import("./custom/dead-lights"),
    import("./custom/overtake-scene"),
    import("./custom/crossing-scene"),
    import("./kit/hotspot"),
  ]);
  const { ROAD_PICTURES } = await import("./road/theory-road");
  const { COVER_PICTURES } = await import("../course/course-cover");
  const all = new Set<string>([...ROAD_PICTURES, ...COVER_PICTURES]);
  for (const m of modules) {
    for (const src of (m as { PICTURES?: readonly string[] }).PICTURES ?? []) {
      all.add(src);
    }
  }
  const list = [...all].sort();
  if (process.env.UPDATE_PICTURES) {
    writeFileSync(FILE, `${JSON.stringify(list, null, 2)}\n`);
  }
  const saved = JSON.parse(readFileSync(FILE, "utf8")) as string[];
  expect(saved).toEqual(list);
});
