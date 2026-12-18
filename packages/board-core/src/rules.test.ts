import { describe, expect, it } from "vitest";

import type { CarState } from "./car";
import { createFree, freeRefStep } from "./free-referee";
import { laneBearing, lanePoint } from "./geometry";
import { createRef, type FaultId } from "./referee";
import {
  ALL_RULES,
  allOff,
  allOn,
  groupOf,
  judged,
  NO_RULES,
  RULE_GROUPS,
  rulesFrom,
  rulesSaid,
  withRules,
} from "./rules";

describe("the rule groups", () => {
  it("never switch the task off", () => {
    const task: FaultId[] = [
      "wrong_destination",
      "off_route",
      "past_end",
      "longer_way",
      "board_edge",
    ];
    for (const id of task) {
      expect(groupOf(id)).toBeNull();
      expect(judged(NO_RULES, id)).toBe(true);
    }
  });

  it("put every rule of the road in a group", () => {
    const road: FaultId[] = [
      "solid_line",
      "centre_line",
      "wrong_way",
      "stop_line",
      "kerb",
      "roundabout_stop",
      "collision",
      "exit_lane",
    ];
    for (const id of road) expect(groupOf(id)).not.toBeNull();
  });

  it("drop what is off, and let go of a held car", () => {
    const result = withRules(
      {
        small: [{ id: "kerb" as FaultId }, { id: "board_edge" as FaultId }],
        fault: { id: "wrong_way" as FaultId },
        held: true,
      },
      { ...ALL_RULES, kerbs: false, direction: false },
    );
    expect(result.small.map((one) => one.id)).toEqual(["board_edge"]);
    expect(result.fault).toBeUndefined();
    expect(result.held).toBe(false);
  });

  it("read what was stored or sent, every group on unless said off", () => {
    expect(rulesFrom(undefined)).toEqual(ALL_RULES);
    expect(rulesFrom({ kerbs: false, nonsense: false, lanes: "no" })).toEqual({
      ...ALL_RULES,
      kerbs: false,
    });
    expect(allOn(ALL_RULES)).toBe(true);
    expect(allOff(NO_RULES)).toBe(true);
    expect(RULE_GROUPS).toHaveLength(6);
  });

  it("say themselves in a few words", () => {
    expect(rulesSaid(ALL_RULES)).toBe("Every rule on");
    expect(rulesSaid(NO_RULES)).toBe("Rules off");
    expect(rulesSaid({ ...ALL_RULES, kerbs: false, standing: false })).toBe(
      "Off: Kerbs, No standing",
    );
  });
});

describe("free drive with the rules", () => {
  // Driving up the lane that comes the other way, long enough to be told.
  const againstTraffic = (): CarState => {
    const at = lanePoint("S", "exit", 1, 30);
    return {
      x: at.x,
      z: at.z,
      heading: laneBearing("S", "exit") + Math.PI,
      speed: 3,
      steer: 0,
    };
  };

  const drive = (rules = ALL_RULES) => {
    const ref = createRef();
    const free = createFree();
    const car = againstTraffic();
    const said: FaultId[] = [];
    for (let i = 0; i < 120; i += 1) {
      const step = freeRefStep(
        ref,
        free,
        car,
        [],
        1 / 60,
        {
          length: 4,
          width: 2,
        },
        rules,
      );
      if (step.fault) said.push(step.fault.id);
    }
    return said;
  };

  it("says driving against the traffic", () => {
    expect(drive()).toContain("wrong_way");
  });

  it("says nothing of it with Keep left off", () => {
    expect(drive({ ...ALL_RULES, direction: false })).not.toContain(
      "wrong_way",
    );
  });
});
