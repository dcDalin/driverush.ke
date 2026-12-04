import { readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

import {
  MODEL_TYPES_FILE,
  modelTypesSource,
} from "../../../scripts/model-types";

describe("models.gen.ts", () => {
  it("matches the models in public/assets (run `npm run models:types`)", async () => {
    expect(readFileSync(MODEL_TYPES_FILE, "utf8")).toBe(
      await modelTypesSource(),
    );
  });
});
