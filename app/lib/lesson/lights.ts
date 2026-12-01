/**
 * Traffic lights, as lesson 1.2 teaches them (handbook unit 9, p. 42): the
 * four signals in the order they show and what each asks of a driver. For
 * amber the handbook prints one thing: "AMBER means STOP at the line". It
 * gives no exception, so the lesson teaches none.
 *
 * The amber scene turns the light amber at two distances, both with room to
 * stop, judged with the same stopping model as lesson 6.2 (`stopping.ts`,
 * an illustration): one far off, and one close enough to tempt.
 */
import { stoppingDistance } from "./stopping";

export type Lamp = "red" | "amber" | "green";
export const LAMP_ORDER: readonly Lamp[] = ["red", "amber", "green"];

export type Signal = "red" | "red-amber" | "green" | "amber";

/** The order the signals show, round and round. */
export const SIGNAL_ORDER: readonly Signal[] = [
  "red",
  "red-amber",
  "green",
  "amber",
];

export const SIGNAL_LAMPS: Record<Signal, readonly Lamp[]> = {
  red: ["red"],
  "red-amber": ["red", "amber"],
  green: ["green"],
  amber: ["amber"],
};

export const SIGNALS: Record<
  Signal,
  { name: string; means: string; driver: string }
> = {
  red: {
    name: "Red",
    means: "Stop.",
    driver: "Wait behind the stop line.",
  },
  "red-amber": {
    name: "Red and amber",
    means: "Still stop.",
    driver: "Get ready, but do not move until green shows.",
  },
  green: {
    name: "Green",
    means: "Go, if the road is clear.",
    driver: "Look first: someone may still be crossing.",
  },
  amber: {
    name: "Amber",
    means: "Stop at the line.",
    driver: "It ends the green. It is not a signal to hurry.",
  },
};

/** `"red amber"` (a lesson's attribute) as lamps, in the head's order. */
export function parseLamps(value: string | undefined): Lamp[] {
  const named = new Set((value ?? "").split(/\s+/).filter(Boolean));
  return LAMP_ORDER.filter((lamp) => named.has(lamp));
}

/** The signal these lamps make, or null: lights never show any other. */
export function signalOf(lamps: readonly Lamp[]): Signal | null {
  const lit = LAMP_ORDER.filter((lamp) => lamps.includes(lamp)).join("-");
  return lit in SIGNAL_LAMPS ? (lit as Signal) : null;
}

export function sameLamps(a: readonly Lamp[], b: readonly Lamp[]): boolean {
  return (
    a.length === b.length &&
    LAMP_ORDER.every((l) => a.includes(l) === b.includes(l))
  );
}

/** The signal after this one. */
export function nextSignal(signal: Signal): Signal {
  const at = SIGNAL_ORDER.indexOf(signal);
  return SIGNAL_ORDER[(at + 1) % SIGNAL_ORDER.length] ?? "red";
}

// ---- amber ------------------------------------------------------------

/** The speed of the car in the amber scene. */
export const APPROACH_KMH = 50;

/**
 * Where the car is when the light turns amber, in metres from the line:
 * far off, and close (it feels late, but there is still room to stop).
 */
export const AMBER_AT = { far: 60, close: 30 } as const;
export type AmberDistance = keyof typeof AMBER_AT;

export type AmberCall = "brake" | "go";

/** The road the car needs to stop from the scene's speed, in metres. */
export function metresToStop(kmh: number = APPROACH_KMH): number {
  return stoppingDistance(kmh).total;
}

/** Can the car stop before the line from here? */
export function canStopAtLine(
  metresFromLine: number,
  kmh: number = APPROACH_KMH,
): boolean {
  return metresToStop(kmh) <= metresFromLine;
}

/**
 * What amber asks: stop at the line (handbook, p. 42). The scene only ever
 * turns amber where that can be done (`lights.test.ts` holds it to that).
 */
export const AMBER_CALL: AmberCall = "brake";
