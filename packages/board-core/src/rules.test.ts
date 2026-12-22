import { describe, expect, it } from "vitest";

import type { CarState } from "./car";
import { createFree, freeRefStep } from "./free-referee";
import { continuousLines } from "./full-board";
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

describe("passing an obstruction in the lane (RoadOptions.passing)", () => {
  const size = { length: 4, width: 2 };

  /** Up the other side's lane for two seconds, passing or not. */
  const outInTheOtherLane = (passing: boolean) => {
    const ref = createRef();
    const free = createFree();
    const at = lanePoint("S", "exit", 1, 30);
    const car: CarState = {
      x: at.x,
      z: at.z,
      heading: laneBearing("S", "exit") + Math.PI,
      speed: 3,
      steer: 0,
    };
    const said: FaultId[] = [];
    for (let i = 0; i < 120; i += 1) {
      const step = freeRefStep(
        ref,
        free,
        car,
        [],
        1 / 60,
        size,
        ALL_RULES,
        passing,
      );
      if (step.fault) said.push(step.fault.id);
    }
    return said;
  };

  /** Across a continuous line, side to side, passing or not. */
  const overALine = (passing: boolean) => {
    const raw = continuousLines()[0]!;
    const length = Math.hypot(raw.bx - raw.ax, raw.bz - raw.az);
    const line = {
      ...raw,
      length,
      ux: (raw.bx - raw.ax) / length,
      uz: (raw.bz - raw.az) / length,
    };
    const ref = createRef();
    const free = createFree();
    const mid = line.length / 2;
    const said: FaultId[] = [];
    // from 1.5 m one side of the line's middle to 1.5 m the other
    for (let i = 0; i <= 60; i += 1) {
      const off = -1.5 + (3 * i) / 60;
      const car: CarState = {
        x: line.ax + line.ux * mid - line.uz * off,
        z: line.az + line.uz * mid + line.ux * off,
        heading: Math.atan2(line.ux, -line.uz),
        speed: 3,
        steer: 0,
      };
      const step = freeRefStep(
        ref,
        free,
        car,
        [],
        1 / 60,
        size,
        ALL_RULES,
        passing,
      );
      if (step.fault) said.push(step.fault.id);
    }
    return said;
  };

  it("lets the car use the other side's lane while it passes", () => {
    expect(outInTheOtherLane(false).length).toBeGreaterThan(0);
    expect(outInTheOtherLane(true)).toEqual([]);
  });

  it("lets it cross a continuous line to pass", () => {
    expect(
      overALine(false).some(
        (id) => id === "solid_line" || id === "centre_line",
      ),
    ).toBe(true);
    expect(overALine(true)).not.toContain("solid_line");
    expect(overALine(true)).not.toContain("centre_line");
  });
});
