import {
  network,
  routeFromPoints,
  routeOf,
} from "@workspace/board-core/network";
import { BLOCKED_ROUTES, ROUTE_DEMOS } from "@workspace/board-core/route-demos";
import { describe, expect, it } from "vitest";

import {
  captionFor,
  choices,
  judgePlan,
  MAX_CAPTION,
  MAX_MOVES,
  movesFrom,
  planFor,
  planReady,
  wayOf,
  whyOff,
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

describe("what the table says about a plan", () => {
  it.each(DEMOS)("%s: every wrong first move says where it leads", (id) => {
    const plan = planFor(id)!;
    const right = new Set(plan.ways.map((w) => w.moves[0]));
    for (const move of choices(plan, [])) {
      if (right.has(move.key)) continue;
      const picks = [move.key];
      const verdict = judgePlan(plan, picks);
      if (verdict.kind !== "off") continue;
      const why = whyOff(plan, picks, verdict.at);
      expect(why).toMatch(/green box/);
      expect(why).not.toMatch(/That move/);
      expect(why).not.toContain("—");
      expect(why.length).toBeLessThanOrEqual(140);
    }
  });

  it.each(DEMOS)("%s: every step of every way has a short caption", (id) => {
    const plan = planFor(id)!;
    for (const way of plan.ways) {
      for (const step of routeOf(way.edges).steps) {
        const caption = captionFor(step);
        expect(caption.length).toBeGreaterThan(0);
        expect(caption.length).toBeLessThanOrEqual(MAX_CAPTION);
        expect(caption).not.toContain("—");
      }
    }
  });

  it("drives a drawn line as a route of the same length", () => {
    const points = [
      { x: 0, z: 0 },
      { x: 3, z: 4 },
      { x: 3, z: 10 },
    ];
    const route = routeFromPoints(points);
    expect(route.length).toBeCloseTo(11);
    expect(route.points).toEqual(points);
    expect(route.at.at(-1)).toBeCloseTo(11);
    expect(route.headings).toHaveLength(points.length);
  });
});
