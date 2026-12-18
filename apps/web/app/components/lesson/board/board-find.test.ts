import { readFileSync } from "node:fs";
import { join } from "node:path";

import { featurePin } from "@workspace/board-core/features";
import { describe, expect, it } from "vitest";

import { BOARD_LESSON_FILES } from "~/content/board/lessons";
import { FIND_APART } from "~/lib/board/curriculum-content";

import { findPins } from "./board-find";
import { featuresOf } from "./board-look";

const finds = Object.values(BOARD_LESSON_FILES).flatMap((file) => {
  const source = readFileSync(
    join(import.meta.dirname, "../../../content/board", file),
    "utf8",
  );
  return [...source.matchAll(/<BoardFind([^>]*)>/g)].map((m) => {
    const attr = (name: string) =>
      new RegExp(`${name}="([^"]*)"`).exec(m[1]!)?.[1] ?? "";
    return {
      file,
      id: attr("id"),
      feature: attr("feature"),
      among: attr("among"),
    };
  });
});

describe("finding things on the 3D table", () => {
  it("has at least one find to check", () => {
    expect(finds.length).toBeGreaterThan(0);
  });

  it.each(finds)(
    "$file $id: names real things, the asked one among them, pins a thumb can tell apart",
    ({ id, feature, among }) => {
      const pins = findPins(feature, among, id);
      expect(pins.map((p) => p.id)).toContain(feature);
      expect(featuresOf(among).length).toBe(among.split(/\s+/).length);
      // As the game's own "find it" pins (`curriculum-content.ts`).
      for (const a of pins) {
        for (const b of pins) {
          if (a === b) continue;
          const pa = featurePin(a);
          const pb = featurePin(b);
          expect(Math.hypot(pa.x - pb.x, pa.z - pb.z)).toBeGreaterThanOrEqual(
            FIND_APART,
          );
        }
      }
    },
  );
});
