import { describe, expect, it } from "vitest";

import {
  type Controls,
  lamps,
  leverAt,
  type Move,
  move,
  selectorAt,
  startingControls,
  tellTales,
} from "./controls";

const run = (c: Controls, ...moves: Move[]) =>
  moves.reduce((s, m) => move(s, m).controls, c);

describe("the cabin's controls", () => {
  it("starts parked: handbrake on, out of gear or in Park", () => {
    expect(startingControls("manual")).toMatchObject({
      handbrake: true,
      gear: "N",
    });
    expect(startingControls("automatic").gear).toBe("P");
    expect(tellTales(startingControls("manual")).brake).toBe(true);
  });

  it("will not change a manual's gear without the clutch", () => {
    const c = startingControls("manual");
    expect(move(c, { type: "gear", to: "1" }).outcome).toEqual({
      kind: "refused",
      why: "clutch-first",
    });
    const pressed = run(c, { type: "pedal", pedal: "clutch", down: true });
    expect(move(pressed, { type: "gear", to: "1" }).controls.gear).toBe("1");
  });

  it("will not leave Park without the foot brake", () => {
    const c = startingControls("automatic");
    expect(move(c, { type: "gear", to: "D" }).outcome).toMatchObject({
      why: "brake-first",
    });
    const braking = run(c, { type: "pedal", pedal: "brake", down: true });
    const inDrive = run(braking, { type: "gear", to: "D" });
    expect(inDrive.gear).toBe("D");
    // Once out of Park, no brake is needed to move between the others.
    const released = run(inDrive, {
      type: "pedal",
      pedal: "brake",
      down: false,
    });
    expect(move(released, { type: "gear", to: "N" }).controls.gear).toBe("N");
  });

  it("refuses a gear the gearbox has not got", () => {
    const c = run(startingControls("manual"), {
      type: "pedal",
      pedal: "clutch",
      down: true,
    });
    expect(move(c, { type: "gear", to: "D" }).outcome).toMatchObject({
      why: "not-this-gearbox",
    });
  });

  it("gives full beam only with the headlights on, and flashes any time", () => {
    const c = startingControls("manual");
    expect(move(c, { type: "fullBeam", on: true }).outcome).toMatchObject({
      why: "lights-first",
    });
    expect(tellTales(run(c, { type: "flash", on: true })).full).toBe(true);
    const lit = run(
      c,
      { type: "lights", to: "dipped" },
      { type: "fullBeam", on: true },
    );
    expect(tellTales(lit)).toMatchObject({
      parking: true,
      dipped: true,
      full: true,
    });
    expect(lamps(lit).beam).toBe("full");
    // Turning the headlights off takes full beam with them.
    const dark = run(lit, { type: "lights", to: "parking" });
    expect(dark.fullBeam).toBe(false);
    expect(lamps(dark)).toMatchObject({ side: true, beam: "off" });
  });

  it("flashes both sides with the hazards, whatever the stalk says", () => {
    const c = run(
      startingControls("manual"),
      { type: "indicate", side: "right" },
      { type: "hazards" },
    );
    expect(tellTales(c)).toMatchObject({ left: true, right: true });
    const off = run(c, { type: "hazards" });
    expect(tellTales(off)).toMatchObject({ left: false, right: true });
  });

  it("lights the brake and reversing lamps from the pedal and the gear", () => {
    const c = run(
      startingControls("manual"),
      { type: "pedal", pedal: "clutch", down: true },
      { type: "gear", to: "R" },
      { type: "pedal", pedal: "brake", down: true },
    );
    expect(lamps(c)).toMatchObject({ reversing: true, brake: true });
  });

  it("puts the lever in an H with reverse past fifth", () => {
    expect(leverAt("1")).toEqual({ across: -1, along: -1 });
    expect(leverAt("4")).toEqual({ across: 0, along: 1 });
    expect(leverAt("R")).toEqual({ across: 1, along: 1 });
    expect(leverAt("N")).toEqual({ across: 0, along: 0 });
    expect(selectorAt("P")).toBe(0);
    expect(selectorAt("D")).toBe(3);
  });

  it("says nothing for a move that changes nothing", () => {
    const c = startingControls("manual");
    expect(move(c, { type: "handbrake", on: true }).outcome.kind).toBe(
      "nothing",
    );
  });
});
