import { describe, expect, it } from "vitest";

import { BOARD_RULE_IDS } from "./board-rules";
import { faultName } from "./fault-names";

describe("faultName", () => {
  it("names every road rule the referee can call", () => {
    for (const id of BOARD_RULE_IDS) {
      expect(faultName(id), id).not.toBe(id);
      expect(faultName(id)).not.toMatch(/_/);
    }
  });
  it("makes an unknown rule readable", () => {
    expect(faultName("new_rule")).toBe("New rule");
  });
});
