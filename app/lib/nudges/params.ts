/**
 * The parameters a nudge's link carries for analytics (`?nudge=<kind>`, and
 * `ch=<email|push>` the email adds). Kept apart from `go.ts` so the root's
 * hook does not pull the board course into every page.
 */
export const NUDGE_PARAMS = ["nudge", "ch"] as const;
