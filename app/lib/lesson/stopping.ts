/**
 * The stopping-distance model behind the lab in lesson 6.2. It teaches the
 * shape the handbook states (unit 10, p. 44): stopping = thinking + braking,
 * both grow with speed, braking grows faster, and a wet road or worn tyres
 * make braking longer. The numbers are an illustration, labelled so in the
 * lab, until the handbook's own figures are read off the printed page:
 *
 * - thinking: 0.75 s of reaction (6 m at 30 km/h, as the handbook's diagram);
 * - braking: v^2 / 2a, with 7 m/s^2 on a dry road and 4.5 on a wet one;
 * - worn tyres: braking 30% longer.
 */
export type Surface = "dry" | "wet";
export type Tyres = "good" | "worn";
/** The state of the driver: what stretches the thinking part. */
export type DriverState = "alert" | "drinks" | "tired" | "phone";

export const REACTION_SECONDS = 0.75;

/**
 * Seconds from the hazard showing to the foot on the brake, by the
 * driver's state. An illustration (labelled so in the lab), in the shape
 * the handbook gives (alcohol "slows your responses", p. 16; fatigue,
 * p. 17) and the research agrees on: a few drinks or a tired driver react
 * clearly later, and a glance at a phone adds the two seconds the eyes are
 * off the road before reacting starts. Braking itself is the same.
 */
export const REACTION_BY_DRIVER: Record<DriverState, number> = {
  alert: REACTION_SECONDS,
  drinks: 1.1,
  tired: 1.5,
  phone: REACTION_SECONDS + 2,
};

export const DRIVER_LABEL: Record<DriverState, string> = {
  alert: "Alert",
  drinks: "A few drinks",
  tired: "Tired",
  phone: "Phone glance",
};
const DECELERATION: Record<Surface, number> = { dry: 7, wet: 4.5 };
const WORN_TYRES = 1.3;

const metresPerSecond = (kmh: number) => kmh / 3.6;

export function thinkingDistance(
  kmh: number,
  reaction = REACTION_SECONDS,
): number {
  return metresPerSecond(kmh) * reaction;
}

export function brakingDistance(
  kmh: number,
  surface: Surface = "dry",
  tyres: Tyres = "good",
): number {
  const v = metresPerSecond(kmh);
  return (
    ((v * v) / (2 * DECELERATION[surface])) *
    (tyres === "worn" ? WORN_TYRES : 1)
  );
}

export type Stop = { thinking: number; braking: number; total: number };

export function stoppingDistance(
  kmh: number,
  surface: Surface = "dry",
  tyres: Tyres = "good",
  driver: DriverState = "alert",
): Stop {
  const thinking = thinkingDistance(kmh, REACTION_BY_DRIVER[driver]);
  const braking = brakingDistance(kmh, surface, tyres);
  return { thinking, braking, total: thinking + braking };
}

/** The fastest of `speeds` that stops short of `hazard` metres, if any. */
export function fastestSafe(
  speeds: readonly number[],
  hazard: number,
  surface: Surface,
  tyres: Tyres = "good",
): number | null {
  const safe = speeds.filter(
    (s) => stoppingDistance(s, surface, tyres).total < hazard,
  );
  return safe.length > 0 ? Math.max(...safe) : null;
}
