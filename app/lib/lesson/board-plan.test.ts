import { describe, expect, it } from "vitest";

import { network } from "~/lib/board/network";
import { BLOCKED_ROUTES, ROUTE_DEMOS } from "~/lib/board/route-demos";

import {
  choices,
  judgePlan,
  MAX_MOVES,
  movesFrom,
  planFor,
  planReady,
  wayOf,
} from "./board-plan";

// Blocked routes need their upside-down car drawn before they can be asked.
const DEMOS = ROUTE_DEMOS.map((d) => d.id);

describe("planning a route on the board, move by move", () => {
  it.each(DEMOS)("%s: the rules' answer can be picked, and passes", (id) => {
    const plan = planFor(id)!;
    expect(plan).not.toBeNull();
    const answer = plan.ways[0]!;
    expect(answer.kind).toBe("answer");
    const picks: string[] = [];
    for (const move of answer.moves) {
      expect(planReady(plan, picks)).toBe(false);
      const offered = choices(plan, picks);
      expect(offered.map((m) => m.key)).toContain(move);
      expect(offered.length).toBeLessThanOrEqual(MAX_MOVES);
      // Every tile says something different.
      expect(new Set(offered.map((m) => m.short)).size).toBe(offered.length);
      picks.push(move);
    }
    expect(planReady(plan, picks)).toBe(true);
    expect(judgePlan(plan, picks)).toEqual({ kind: "answer", right: true });
  });

  it.each(DEMOS)("%s: every other way is judged as a drive is", (id) => {
    const plan = planFor(id)!;
    for (const way of plan.ways) {
      const verdict = judgePlan(plan, way.moves);
      expect(verdict.kind).toBe(way.kind);
      expect(verdict.right).toBe(way.kind !== "wrong_parking");
    }
  });

  it("passes a clearly longer way a star down, and fails through the parking", () => {
    const comeBack = planFor("come-back")!;
    const longer = comeBack.ways.find((w) => w.kind === "longer")!;
    expect(judgePlan(comeBack, longer.moves)).toEqual({
      kind: "longer",
      right: true,
    });
    const acrossTown = planFor("across-town")!;
    const parking = acrossTown.ways.find((w) => w.kind === "wrong_parking")!;
    expect(judgePlan(acrossTown, parking.moves)).toEqual({
      kind: "wrong_parking",
      right: false,
    });
  });

  it("stops at once a move that leaves every correct way", () => {
    const plan = planFor("first-exit")!;
    const wrong = choices(plan, []).find((m) => m.key !== "S:left")!;
    expect(planReady(plan, [wrong.key])).toBe(true);
    expect(wayOf(plan, [wrong.key])).toBeUndefined();
    expect(judgePlan(plan, [wrong.key])).toEqual({
      kind: "off",
      right: false,
      at: 0,
    });
  });

  it("offers only moves a driving school has confirmed", () => {
    for (const node of [...network().nodes.keys()].slice(0, 400)) {
      for (const move of movesFrom(node))
        expect(move.edge.confirmed).toBe(true);
    }
  });

  it("knows the blocked routes too, ready for when their block is drawn", () => {
    for (const demo of BLOCKED_ROUTES) {
      expect(planFor(demo.id)?.ways[0]?.kind).toBe("answer");
    }
  });
});
