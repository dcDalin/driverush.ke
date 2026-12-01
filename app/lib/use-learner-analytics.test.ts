import { describe, expect, it } from "vitest";

import { learnerStage } from "./use-learner-analytics";

describe("learnerStage", () => {
  it("is a visitor until something is done", () => {
    expect(learnerStage(0, 0)).toBe("visitor");
    expect(learnerStage(0, 0, { lessons: 0, begun: false })).toBe("visitor");
  });

  it("counts the theory course as it counts the board and the signs", () => {
    // The home page's opening question, carried into lesson 1.
    expect(learnerStage(0, 0, { lessons: 0, begun: true })).toBe("sampler");
    expect(learnerStage(0, 0, { lessons: 1, begun: true })).toBe("sampler");
    expect(learnerStage(0, 0, { lessons: 2, begun: true })).toBe("practising");
    expect(learnerStage(0, 0, { lessons: 10, begun: true })).toBe("committed");
  });

  it("takes whichever course is furthest along", () => {
    expect(learnerStage(5, 0, { lessons: 0, begun: true })).toBe("practising");
    expect(learnerStage(0, 26, { lessons: 1, begun: true })).toBe("committed");
    expect(learnerStage(1, 0)).toBe("sampler");
  });
});
