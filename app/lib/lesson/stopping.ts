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

export const REACTION_SECONDS = 0.75;
const DECELERATION: Record<Surface, number> = { dry: 7, wet: 4.5 };
const WORN_TYRES = 1.3;

const metresPerSecond = (kmh: number) => kmh / 3.6;

export function thinkingDistance(kmh: number): number {
  return metresPerSecond(kmh) * REACTION_SECONDS;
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
): Stop {
  const thinking = thinkingDistance(kmh);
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
