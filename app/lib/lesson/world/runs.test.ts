import { describe, expect, it } from "vitest";

import { runRapier } from "../sim/engine";
import { STREET_SCENES } from "../street/scenes";
import { actorsFor } from "../street/street";
import { bakeBucket, runFile } from "./bake";
import { BAKE_LIST } from "./bake-list";
import { RUN_FILES } from "./runs.gen";

describe("the baked runs", () => {
  it("has a file for every bucket and nothing else", () => {
    expect(Object.keys(RUN_FILES).sort()).toEqual(
      Object.keys(BAKE_LIST).sort(),
    );
  });

  it.each(Object.keys(BAKE_LIST))(
    "%s: is what the physics gives now (run `npm run scenes:bake`)",
    (bucket) => {
      const baked = bakeBucket(bucket);
      expect(RUN_FILES[bucket]).toBe(runFile(bucket, baked.hash));
    },
  );

  it("comes out the same twice, byte for byte", () => {
    const scene = STREET_SCENES["door-side"];
    const input = { actors: actorsFor(scene, null), seconds: scene.seconds };
    expect(JSON.stringify(runRapier(input))).toBe(
      JSON.stringify(runRapier(input)),
    );
  });
});
