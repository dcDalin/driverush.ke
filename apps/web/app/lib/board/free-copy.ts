/**
 * What the site may say about price, in one place, so no page promises more
 * than it gives: the first units and a taste of every later one are free,
 * the rest need a pass. Nobody needs to pay to start.
 */
import { FREE_UNITS } from "./paywall";

/** "First 2 units free". */
export function freeLabel(): string {
  return `First ${FREE_UNITS} units free`;
}

/** The same with the account promise: "… A free account to start." */
export function freeLine(): string {
  return `${freeLabel()}. A free account to start.`;
}
