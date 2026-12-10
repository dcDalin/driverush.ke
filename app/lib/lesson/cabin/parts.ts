/**
 * The parts of chapter 5's cabin a lesson can name (`<CabinTour parts>`,
 * `<CabinFind part among>`): what each is called, where it is in the cabin
 * file, what its one job is, and the shots that show it. Pure, so the
 * blocks, `lessons:check` and their tests agree (docs/lessons.md, The
 * cabin).
 *
 * Every job is the handbook's (units 5 and 8, pp. 21 to 23 and 33; unit 15,
 * p. 57), said the way the lessons say it. Where the pedals sit is not
 * taught in words (05-drivers-seat/01's `confirm`): the cabin shows a real
 * car, and the blocks name a pedal only once it is tapped.
 *
 * Frame: the cabin file's (metres, nose down -z, the driver on +x, y up);
 * shots are offsets from the driver's eyes (`userData.eye`), as on
 * `/tools/cabin`.
 */

export type Vec3 = readonly [number, number, number];

/** Where the camera stands and looks, from the driver's eyes. */
export type CabinShot = {
  from: Vec3;
  at: Vec3;
  /** Vertical field of view, degrees. */
  fov: number;
  /** A soft lamp at the knees: the footwell is dark under the dash. */
  lamp?: boolean;
};

export const CABIN_SHOTS = {
  /** From the seat: the wheel, the dash, the three mirrors, the lever. */
  view: { from: [0, 0, 0], at: [-0.3, -0.05, -1], fov: 92 },
  /** The hand controls: the wheel, its stalks, the lever and handbrake. */
  hands: { from: [0, 0, 0], at: [-0.22, -0.42, -0.62], fov: 74 },
  /** Down at the console: the gear lever and the handbrake. */
  console: { from: [0, 0, 0], at: [-0.4, -0.5, -0.35], fov: 60 },
  /** Down into the footwell: the pedals. */
  pedals: {
    from: [0.02, -0.5, -0.33],
    at: [0.05, -0.68, -0.95],
    fov: 52,
    lamp: true,
  },
  /** The instruments behind the wheel. */
  cluster: { from: [0, 0, 0], at: [0, -0.25, -0.8], fov: 30 },
  /** The two dials and the screen between them, close. */
  gauges: { from: [0, 0, 0], at: [0, -0.25, -0.8], fov: 15 },
  /**
   * All three mirrors at once: wide, and turned between the two door
   * mirrors (they span almost 100 degrees), which `view` is not: the door
   * mirror on your side falls just outside it.
   */
  mirrors: { from: [0, 0, 0], at: [-0.21, 0, -1], fov: 100 },
  /** Up at the mirror inside. */
  "mirror-inside": { from: [0, 0, 0], at: [-0.36, 0.02, -0.45], fov: 58 },
  /** Out at the door mirror on your side. */
  "mirror-right": { from: [0, 0, 0], at: [0.62, -0.1, -0.55], fov: 58 },
  /** Across at the door mirror on the far side. */
  "mirror-left": { from: [0, 0, 0], at: [-0.95, -0.12, -0.7], fov: 58 },
  /** Over your shoulder at the belt. */
  belt: { from: [0, 0, 0], at: [0.6, -0.2, 0.25], fov: 70 },
  /** From the passenger's side, at the driver's seat. */
  "driver-seat": {
    from: [-0.85, 0.05, -0.25],
    at: [0.05, -0.35, 0.15],
    fov: 65,
  },
} as const satisfies Record<string, CabinShot>;

export type CabinShotName = keyof typeof CABIN_SHOTS;

export function isCabinShot(name: string): name is CabinShotName {
  return Object.hasOwn(CABIN_SHOTS, name);
}

/**
 * What working a part looks like in the tour: a pedal pressed and let up,
 * the handbrake let off and put back, the lever into first and back, the
 * indicator ticking, the wipers sweeping, a warning lamp lit, the horn
 * sounded, the headlights on, to full beam and dipped again.
 */
export type CabinWork =
  | "press"
  | "handbrake"
  | "shift"
  | "indicate"
  | "wipe"
  | "warn-brake"
  | "hoot"
  | "beam";

export type CabinPart = {
  id: string;
  /** Its name, as a label ("Handbrake"). */
  name: string;
  /**
   * Where its pin stands: a node of the cabin file (its box's middle, or
   * its pivot for a dial's needle), `screen` for the screen between the
   * dials. `offset` moves it from there.
   */
  node: string;
  pin: "box" | "pivot";
  offset?: Vec3;
  /** Hitting any of these selects it (the made parts answer as `made:*`). */
  taps: readonly string[];
  /** Its one job, a sentence. */
  job: string;
  /** The shots it is seen in, the closest first. */
  seen: readonly CabinShotName[];
  works?: CabinWork;
  /** Only in a manual car. */
  manualOnly?: boolean;
  /**
   * Parts whose pins sit too close to this one's to tap apart on an iPhone
   * SE (375 x 667) in a shot they share: never in one block.
   */
  crowds?: readonly string[];
};

const part = (p: CabinPart) => p;

export const CABIN_PARTS = {
  "steering-wheel": part({
    id: "steering-wheel",
    name: "Steering wheel",
    node: "wheel",
    pin: "box",
    // Low on the rim: the hub is the horn's, and the stalks crowd it.
    offset: [0, -0.15, 0.055],
    taps: ["wheel"],
    job: "Keeps or changes your direction.",
    seen: ["hands", "view"],
  }),
  indicator: part({
    id: "indicator",
    name: "Indicator stalk",
    node: "stalk_indicator",
    pin: "box",
    taps: ["stalk_indicator"],
    job: "Tells others which way you are about to turn.",
    seen: ["hands", "view"],
    works: "indicate",
  }),
  // The horn is the wheel's middle, as `/tools/cabin` sounds it. Its pin
  // stands where the steering wheel's does, so a block never lists both.
  horn: part({
    id: "horn",
    name: "Horn",
    node: "wheel",
    pin: "box",
    taps: ["wheel"],
    job: "Warns someone who has not seen you that you are there, only while you are moving.",
    seen: ["hands", "view"],
    works: "hoot",
    crowds: ["steering-wheel", "wipers", "instruments"],
  }),
  // The light switch is the indicator stalk's end: turned for the lights,
  // pushed away for full beam (`controls.ts`). A block with both: a tap on
  // the stalk is the first listed's, the other's pin and name still work.
  headlights: part({
    id: "headlights",
    name: "Headlight switch",
    node: "stalk_indicator",
    pin: "box",
    offset: [0.05, 0, 0],
    taps: ["stalk_indicator"],
    job: "Turn the indicator stalk's end for the headlights. Push the stalk away for full beam, and pull it back to dip.",
    seen: ["hands", "view"],
    works: "beam",
    crowds: ["indicator"],
  }),
  wipers: part({
    id: "wipers",
    name: "Wiper switch",
    node: "stalk_wiper",
    pin: "box",
    taps: ["stalk_wiper"],
    job: "Switches the wipers on and off, faster or slower.",
    seen: ["hands", "view"],
    works: "wipe",
  }),
  "gear-lever": part({
    id: "gear-lever",
    name: "Gear lever",
    node: "anchor_gate",
    pin: "pivot",
    offset: [0, 0.15, 0],
    taps: ["made:lever", "selector"],
    job: "Changes gear.",
    seen: ["console", "hands", "view"],
    works: "shift",
  }),
  handbrake: part({
    id: "handbrake",
    name: "Handbrake",
    node: "handbrake",
    pin: "box",
    taps: ["handbrake"],
    job: "Holds the car still once it has stopped, above all on a slope.",
    seen: ["console", "hands"],
    works: "handbrake",
  }),
  clutch: part({
    id: "clutch",
    name: "Clutch pedal",
    node: "anchor_clutch",
    pin: "pivot",
    offset: [0, -0.12, -0.05],
    taps: ["made:clutch"],
    job: "Pressed down to change gear in a manual car.",
    seen: ["pedals"],
    works: "press",
    manualOnly: true,
  }),
  brake: part({
    id: "brake",
    name: "Foot brake",
    node: "pedal_brake",
    pin: "box",
    taps: ["pedal_brake"],
    job: "Slows or stops the car, while your foot stays on it.",
    seen: ["pedals"],
    works: "press",
  }),
  accelerator: part({
    id: "accelerator",
    name: "Accelerator",
    node: "pedal_accel",
    pin: "box",
    taps: ["pedal_accel"],
    job: "Adds speed.",
    seen: ["pedals"],
    works: "press",
  }),
  "mirror-inside": part({
    id: "mirror-inside",
    name: "Rear-view mirror",
    node: "mirror_rear",
    pin: "box",
    taps: ["mirror_rear"],
    job: "Shows what is behind you, through the rear window.",
    seen: ["mirror-inside", "mirrors", "view"],
  }),
  "mirror-right": part({
    id: "mirror-right",
    name: "Right door mirror",
    node: "mirror_right",
    pin: "box",
    taps: ["mirror_right"],
    job: "Shows what is behind you and beside you on the right.",
    // Not `view`: it looks a little left, and this mirror falls just
    // outside it on a phone.
    seen: ["mirror-right", "mirrors"],
  }),
  "mirror-left": part({
    id: "mirror-left",
    name: "Left door mirror",
    node: "mirror_left",
    pin: "box",
    taps: ["mirror_left"],
    job: "Shows what is behind you and beside you on the left.",
    seen: ["mirror-left", "mirrors", "view"],
  }),
  seat: part({
    id: "seat",
    name: "Seat",
    node: "seat_back",
    pin: "box",
    taps: ["seat", "seat_back", "headrest"],
    job: "Set first: back supported, feet reaching the pedals, arms slightly bent.",
    seen: ["driver-seat"],
  }),
  belt: part({
    id: "belt",
    name: "Seat belt",
    node: "belt",
    pin: "box",
    // Up the shoulder strap: the box's middle is down by the hip, below
    // the belt shot.
    offset: [0, 0.3, 0],
    taps: ["belt"],
    job: "On before you move, however short the trip, and your passengers' too.",
    seen: ["belt"],
  }),
  instruments: part({
    id: "instruments",
    name: "Instruments",
    node: "cluster",
    pin: "box",
    taps: ["cluster", "needle", "revs"],
    job: "Check they work before you start, and glance at them as you drive.",
    seen: ["cluster", "hands", "view"],
  }),
  speedometer: part({
    id: "speedometer",
    name: "Speedometer",
    node: "needle",
    pin: "pivot",
    // Above the dial's middle, clear of the small gauge below it.
    offset: [0, 0.02, 0.002],
    taps: ["needle"],
    job: "Shows how fast you are going.",
    seen: ["gauges", "cluster"],
  }),
  "rev-counter": part({
    id: "rev-counter",
    name: "Rev counter",
    node: "revs",
    pin: "pivot",
    // Above the dial's middle, clear of the small gauge below it.
    offset: [0, 0.02, 0.002],
    taps: ["revs"],
    job: "Shows how fast the engine is turning, in thousands a minute.",
    seen: ["gauges", "cluster"],
  }),
  "temperature-gauge": part({
    id: "temperature-gauge",
    name: "Temperature gauge",
    node: "revs",
    pin: "pivot",
    offset: [0.002, -0.021, 0.002],
    taps: [],
    job: "Shows how hot the engine is. A needle climbing towards H means it is overheating.",
    seen: ["gauges", "cluster"],
  }),
  "fuel-gauge": part({
    id: "fuel-gauge",
    name: "Fuel gauge",
    node: "needle",
    pin: "pivot",
    offset: [0.002, -0.021, 0.002],
    taps: [],
    job: "Shows how much fuel is left in the tank.",
    seen: ["gauges", "cluster"],
  }),
  "brake-light": part({
    id: "brake-light",
    name: "Brake warning light",
    node: "screen",
    pin: "box",
    offset: [0, -0.003, 0.004],
    taps: [],
    job: "The brake fluid is low or a part of the brakes is failing.",
    seen: ["gauges", "cluster"],
    // In the cluster shot it sits on the instruments' pin.
    crowds: ["instruments"],
    works: "warn-brake",
  }),
} as const satisfies Record<string, CabinPart>;

export type CabinPartId = keyof typeof CABIN_PARTS;

export function isCabinPart(id: string): id is CabinPartId {
  return Object.hasOwn(CABIN_PARTS, id);
}

/** A space-separated list of part ids, the unknown ones left out. */
export function cabinPartsOf(list: string): CabinPart[] {
  return list
    .split(/\s+/)
    .filter(isCabinPart)
    .map((id) => CABIN_PARTS[id]);
}

/** The ids in a list that name no part, for `lessons:check`. */
export function unknownCabinParts(list: string): string[] {
  return list.split(/\s+/).filter((id) => id && !isCabinPart(id));
}

/**
 * The closest shot that shows every one of these parts at once, or null
 * when none does (a find's pins must all be in one picture).
 */
export function shotForAll(parts: readonly CabinPart[]): CabinShotName | null {
  const first = parts[0];
  if (!first) return null;
  return (
    first.seen.find((shot) => parts.every((p) => p.seen.includes(shot))) ?? null
  );
}

/**
 * Two parts of these whose pins cannot both be tapped on a small phone:
 * standing in one place, or listed as crowding each other (`crowds`,
 * measured at iPhone SE size).
 */
export function sharedPins(
  parts: readonly CabinPart[],
): [CabinPart, CabinPart][] {
  const out: [CabinPart, CabinPart][] = [];
  parts.forEach((a, i) => {
    for (const b of parts.slice(i + 1)) {
      const samePlace =
        a.node === b.node &&
        a.pin === b.pin &&
        String(a.offset ?? []) === String(b.offset ?? []);
      if (samePlace || a.crowds?.includes(b.id) || b.crowds?.includes(a.id)) {
        out.push([a, b]);
      }
    }
  });
  return out;
}

/**
 * The part a tapped node belongs to, among these: the narrowest when two
 * answer to it (a needle is the speedometer before it is the instruments).
 */
export function partForNode(
  node: string,
  among: readonly CabinPart[],
): CabinPart | null {
  let best: CabinPart | null = null;
  for (const p of among) {
    if (!p.taps.includes(node)) continue;
    if (!best || p.taps.length < best.taps.length) best = p;
  }
  return best;
}
