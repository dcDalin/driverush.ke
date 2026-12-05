/**
 * The car's controls as chapter 5's cabin labs work them: what is switched
 * on, what is held, which gear, and what a move does, refuses or says.
 * Pure, so the labs, their tests and the lessons' checks agree on what a
 * car does (`docs/3d.md`, Cabin).
 *
 * The rules are a learner car's (a Japanese right-hand-drive Toyota, as on
 * Kenyan roads):
 * - The indicator stalk is right of the wheel: up for right, down for
 *   left. Hazards flash both sides whatever the stalk says.
 * - The light switch is the stalk's end: off, parking (side) lights,
 *   dipped headlights. Pushing the stalk away gives full beam, only with
 *   the headlights on; pulling it flashes full beam while held, lights or
 *   not.
 * - A manual changes gear only with the clutch down; an automatic leaves
 *   Park only with the foot brake held.
 */

export type Gearbox = "manual" | "automatic";
export type ManualGear = "N" | "1" | "2" | "3" | "4" | "5" | "R";
export type AutoGear = "P" | "R" | "N" | "D";
export type Gear = ManualGear | AutoGear;
export type LightSwitch = "off" | "parking" | "dipped";
export type Wipers = "off" | "intermittent" | "slow" | "fast";
export type Side = "left" | "right";
export type Pedal = "clutch" | "brake" | "accelerator";

export const MANUAL_GEARS: readonly ManualGear[] = [
  "1",
  "2",
  "3",
  "4",
  "5",
  "R",
  "N",
];
export const AUTO_GEARS: readonly AutoGear[] = ["P", "R", "N", "D"];
export const LIGHT_SWITCH: readonly LightSwitch[] = [
  "off",
  "parking",
  "dipped",
];

export type Controls = {
  gearbox: Gearbox;
  indicator: Side | null;
  hazards: boolean;
  lights: LightSwitch;
  /** The stalk pushed away (stays). */
  fullBeam: boolean;
  /** The stalk pulled toward you (only while held). */
  flashing: boolean;
  handbrake: boolean;
  gear: Gear;
  /** Pedals held down. */
  pedals: Readonly<Record<Pedal, boolean>>;
  wipers: Wipers;
  horn: boolean;
};

export function startingControls(gearbox: Gearbox): Controls {
  return {
    gearbox,
    indicator: null,
    hazards: false,
    lights: "off",
    fullBeam: false,
    flashing: false,
    // Parked: handbrake on, out of gear (in Park for an automatic).
    handbrake: true,
    gear: gearbox === "manual" ? "N" : "P",
    pedals: { clutch: false, brake: false, accelerator: false },
    wipers: "off",
    horn: false,
  };
}

export type Move =
  | { type: "indicate"; side: Side | null }
  | { type: "hazards" }
  | { type: "lights"; to: LightSwitch }
  | { type: "fullBeam"; on: boolean }
  | { type: "flash"; on: boolean }
  | { type: "handbrake"; on: boolean }
  | { type: "gear"; to: Gear }
  | { type: "pedal"; pedal: Pedal; down: boolean }
  | { type: "wipers"; to: Wipers }
  | { type: "horn"; on: boolean };

/** What a move did, for the lab to say and sound. */
export type Outcome =
  { kind: "done" } | { kind: "nothing" } | { kind: "refused"; why: Refusal };

export type Refusal =
  "clutch-first" | "brake-first" | "lights-first" | "not-this-gearbox";

/** What each refusal says, short enough for a phone's caption. */
export const REFUSALS: Readonly<Record<Refusal, string>> = {
  "clutch-first": "Press the clutch first. It crunches without it.",
  "brake-first": "Hold the foot brake to move out of Park.",
  "lights-first": "Full beam needs the headlights on. Pull to flash instead.",
  "not-this-gearbox": "That gear is not on this gearbox.",
};

const isManualGear = (g: Gear): g is ManualGear =>
  (MANUAL_GEARS as readonly string[]).includes(g);
const isAutoGear = (g: Gear): g is AutoGear =>
  (AUTO_GEARS as readonly string[]).includes(g);

/** A move on the controls: the controls after it, and what it did. */
export function move(
  c: Controls,
  m: Move,
): { controls: Controls; outcome: Outcome } {
  const done = (next: Partial<Controls>) => ({
    controls: { ...c, ...next },
    outcome: { kind: "done" } as const,
  });
  const nothing = { controls: c, outcome: { kind: "nothing" } as const };
  const refused = (why: Refusal) => ({
    controls: c,
    outcome: { kind: "refused", why } as const,
  });
  switch (m.type) {
    case "indicate":
      return m.side === c.indicator ? nothing : done({ indicator: m.side });
    case "hazards":
      return done({ hazards: !c.hazards });
    case "lights":
      if (m.to === c.lights) return nothing;
      // Full beam goes off with the headlights it rides on.
      return done({
        lights: m.to,
        fullBeam: m.to === "dipped" ? c.fullBeam : false,
      });
    case "fullBeam":
      if (m.on === c.fullBeam) return nothing;
      if (m.on && c.lights !== "dipped") return refused("lights-first");
      return done({ fullBeam: m.on });
    case "flash":
      return m.on === c.flashing ? nothing : done({ flashing: m.on });
    case "handbrake":
      return m.on === c.handbrake ? nothing : done({ handbrake: m.on });
    case "gear": {
      if (m.to === c.gear) return nothing;
      if (c.gearbox === "manual") {
        if (!isManualGear(m.to)) return refused("not-this-gearbox");
        if (!c.pedals.clutch) return refused("clutch-first");
        return done({ gear: m.to });
      }
      if (!isAutoGear(m.to)) return refused("not-this-gearbox");
      if (c.gear === "P" && !c.pedals.brake) return refused("brake-first");
      return done({ gear: m.to });
    }
    case "pedal":
      if (c.pedals[m.pedal] === m.down) return nothing;
      return done({ pedals: { ...c.pedals, [m.pedal]: m.down } });
    case "wipers":
      return m.to === c.wipers ? nothing : done({ wipers: m.to });
    case "horn":
      return m.on === c.horn ? nothing : done({ horn: m.on });
  }
}

/** The warning and information lights the cluster shows. */
export type TellTales = {
  /** Each side's green arrow (they flash: `flasher` in the view). */
  left: boolean;
  right: boolean;
  /** Green: side (parking) lights, dipped headlights. Blue: full beam. */
  parking: boolean;
  dipped: boolean;
  full: boolean;
  /** Red: the handbrake is on. */
  brake: boolean;
  /** What the gear readout shows. */
  gear: Gear;
};

export function tellTales(c: Controls): TellTales {
  return {
    left: c.hazards || c.indicator === "left",
    right: c.hazards || c.indicator === "right",
    parking: c.lights !== "off",
    dipped: c.lights === "dipped",
    full: c.flashing || (c.lights === "dipped" && c.fullBeam),
    brake: c.handbrake,
    gear: c.gear,
  };
}

/** What the car's lamps outside are doing. */
export type Lamps = {
  /** Side (parking) lights and tail lights. */
  side: boolean;
  beam: "off" | "dipped" | "full";
  /** Each side's indicators (flashing). */
  left: boolean;
  right: boolean;
  /** Brake lights (foot brake held). */
  brake: boolean;
  reversing: boolean;
};

export function lamps(c: Controls): Lamps {
  const t = tellTales(c);
  return {
    side: t.parking,
    beam: t.full ? "full" : t.dipped ? "dipped" : "off",
    left: t.left,
    right: t.right,
    brake: c.pedals.brake,
    reversing: c.gear === "R",
  };
}

/**
 * Where a manual's lever stands in its gate: across (-1 left to 1 right,
 * from the seat) and along (-1 forward to 1 back). An H with reverse at
 * the bottom right, past fifth.
 */
export function leverAt(gear: Gear): { across: number; along: number } {
  switch (gear) {
    case "1":
      return { across: -1, along: -1 };
    case "2":
      return { across: -1, along: 1 };
    case "3":
      return { across: 0, along: -1 };
    case "4":
      return { across: 0, along: 1 };
    case "5":
      return { across: 1, along: -1 };
    case "R":
      return { across: 1, along: 1 };
    default:
      return { across: 0, along: 0 };
  }
}

/** Where an automatic's selector stands: 0 (Park, forward) to 3 (Drive). */
export function selectorAt(gear: Gear): number {
  const i = (AUTO_GEARS as readonly string[]).indexOf(gear);
  return i < 0 ? 0 : i;
}
