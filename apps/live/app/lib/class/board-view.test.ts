import { laneBearing, lanePoint } from "@workspace/board-core/geometry";
import { describe, expect, it } from "vitest";

import {
  arrowHeadPoints,
  distanceToStroke,
  fitBox,
  headingAt,
  MAX_SPAN,
  MIN_SPAN,
  pieceName,
  strokeOutline,
  thinStroke,
  timeLeft,
  zoomAt,
} from "./board-view";

describe("the class board's camera", () => {
  it("fits the whole box on any screen, centred", () => {
    const camera = { x: 10, z: -5, w: 100, h: 100 };
    const upright = fitBox(camera, 0.5);
    expect(upright.w).toBe(100);
    expect(upright.h).toBe(200);
    const wide = fitBox(camera, 2);
    expect(wide.w).toBe(200);
    expect(wide.h).toBe(100);
    expect(wide.x + wide.w / 2).toBe(10);
    expect(wide.z + wide.h / 2).toBe(-5);
  });

  it("zooms about a point and keeps within its limits", () => {
    const camera = { x: 0, z: 0, w: 100, h: 100 };
    const closer = zoomAt(camera, 2, { x: 20, z: 0 });
    expect(closer.w).toBe(50);
    // The point zoomed at stays where it was on screen.
    expect(closer.x).toBe(10);
    expect(zoomAt(camera, 1000, { x: 0, z: 0 }).w).toBe(MIN_SPAN);
    expect(zoomAt(camera, 0.001, { x: 0, z: 0 }).w).toBe(MAX_SPAN);
  });
});

describe("pieces put down", () => {
  it("face the way of their lane, and round the ring clockwise", () => {
    const at = lanePoint("E", "approach", 1, 30);
    expect(headingAt(at.x, at.z)).toBeCloseTo(laneBearing("E", "approach"));
    // On the ring south of the island, going clockwise is heading west.
    const heading = headingAt(0, 18);
    expect(Math.cos(heading - (3 * Math.PI) / 2)).toBeCloseTo(1, 1);
  });
});

describe("ink", () => {
  it("keeps only points that moved, and the last one", () => {
    const points = [
      { x: 0, z: 0 },
      { x: 0.1, z: 0 },
      { x: 1, z: 0 },
      { x: 1.05, z: 0 },
    ];
    expect(thinStroke(points)).toEqual([0, 0, 1, 0, 1.05, 0]);
  });

  it("draws a stroke and an arrowhead", () => {
    const flat = [0, 0, 5, 0, 10, 0];
    expect(strokeOutline(flat, 2).length).toBeGreaterThan(4);
    const head = arrowHeadPoints(flat, 2);
    expect(head?.[0]).toEqual([10, 0]);
    expect(head?.[1]?.[0]).toBeLessThan(10);
  });

  it("measures how near a point is to a stroke", () => {
    const flat = [0, 0, 10, 0];
    expect(distanceToStroke(flat, { x: 5, z: 2 })).toBeCloseTo(2);
    expect(distanceToStroke(flat, { x: 13, z: 4 })).toBeCloseTo(5);
  });

  it("says a turn's time left", () => {
    expect(timeLeft(65_000)).toBe("1:05");
    expect(timeLeft(-5)).toBe("0:00");
  });
});

describe("pieceName", () => {
  it("names a car by its vehicle", () => {
    expect(pieceName("car", "lorry")).toBe("Lorry");
    expect(pieceName("broken-down", "van")).toBe("Broken-down van");
    expect(pieceName("flipped-car", "suv")).toBe("Upside-down SUV");
    expect(pieceName("car")).toBe("Saloon");
    expect(pieceName("cone", "lorry")).toBe("Cone");
  });
});
