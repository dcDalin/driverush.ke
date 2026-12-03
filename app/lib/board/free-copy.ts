/**
 * What the site may say about price, in one place, so no page promises more
 * than the build gives. Where accounts are on (passes on sale), the first
 * units and a taste of every later one are free and the rest need a pass;
 * a build without accounts has every level free. Nobody needs an account
 * to start, in either case.
 */
import { FREE_UNITS } from "./paywall";
import { paywallOn } from "./use-paywall";

/** "Free", or "First 2 units free" where passes are on sale. */
export function freeLabel(on = paywallOn()): string {
  return on ? `First ${FREE_UNITS} units free` : "Free";
}

/** The same with the account promise: "Free. No account needed to start." */
export function freeLine(on = paywallOn()): string {
  return `${freeLabel(on)}. No account needed to start.`;
}
