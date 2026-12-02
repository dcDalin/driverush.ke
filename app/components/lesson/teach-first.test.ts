import { describe, expect, it } from "vitest";

import { STREET_SCENES } from "~/lib/lesson/street/scenes";
import { streetRun } from "~/lib/lesson/street/street";

import { runUpTo } from "./custom/worked-example";
import { explanationParts } from "./why";

describe("an explanation under a question", () => {
  it("keeps the reason and moves its sources to a line of their own", () => {
    expect(
      explanationParts(
        "Do not overtake unless you can see the road is clear (Traffic Rules, r. 73(4)). Slow down first (handbook, p. 37).",
      ),
    ).toEqual({
      words:
        "Do not overtake unless you can see the road is clear. Slow down first.",
      sources: ["Traffic Rules, r. 73(4)", "handbook, p. 37"],
    });
  });

  it("keeps brackets that say something before their source", () => {
    const { words, sources } = explanationParts(
      "Triangles not displayed KSh 3,000 (not carried KSh 2,000; Traffic Act, s. 53(3)).",
    );
    expect(words).toContain("(not carried KSh 2,000; Traffic Act, s. 53(3))");
    expect(sources).toEqual([]);
  });

  it("leaves brackets that are not a source", () => {
    expect(explanationParts("Dip (low beam) within 150 m.").words).toBe(
      "Dip (low beam) within 150 m.",
    );
  });
});

describe("a worked example over a scene", () => {
  it("plays up to a step's moment and holds there", () => {
    const run = streetRun("matatu-stage", STREET_SCENES["matatu-stage"], null);
    const cut = runUpTo(run, 1.5);
    expect(cut.seconds).toBe(1.5);
    for (const track of Object.values(cut.tracks)) {
      expect(track.at(-1)?.t).toBe(1.5);
    }
  });
});
