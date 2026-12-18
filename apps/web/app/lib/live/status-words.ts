/**
 * Where a school's live classes stand, in words (owner, 2026-12-18;
 * docs/live/economics.md). The database says it (`school_live_status`,
 * `admin_live_schools`); these turn its codes into what the console and the
 * school's dashboard show: on, waiting for the owner, paused (and why), off,
 * and why it cannot be switched on. Pure, so it is unit tested.
 *
 * The generated types call every column non-null; the database returns
 * null for "none" (and for the money columns an admin may not read), so
 * the inputs here say so.
 */

/** Why live classes cannot be switched on now (`private.live_blocked`). */
export type LiveBlockCode =
  | "school_in_setup"
  | "school_inactive"
  | "payments_not_ready"
  | "deal_not_accepted"
  | "live_over_ceiling";

/** Why live classes that are on are not running (`school_live_status.paused`). */
export type LivePauseCode =
  "deal_not_accepted" | "payments_not_ready" | "school_inactive";

/** Where they stand, one word for a badge. */
export type LiveStanding = "on" | "waiting" | "paused" | "off";

export const LIVE_STANDING_LABEL: Record<LiveStanding, string> = {
  on: "Live classes on",
  waiting: "Waiting for the owner",
  paused: "Paused",
  off: "Off",
};

/** The badge colour for each (the house Badge's variants). */
export const LIVE_STANDING_BADGE = {
  on: "green",
  waiting: "amber",
  paused: "amber",
  off: "outline",
} as const satisfies Record<LiveStanding, string>;

export type LiveStandingInput = {
  live_on: boolean | null;
  live_percent: number | null;
  pending_acceptance: boolean | null;
};

/**
 * On (running now), waiting (a live deal in force the owner has not
 * accepted), paused (accepted but not running: no bank, not active) or off
 * (no live percentage on the deal in force).
 */
export function liveStanding(s: LiveStandingInput): LiveStanding {
  if (s.live_on) return "on";
  if (s.live_percent == null) return "off";
  if (s.pending_acceptance) return "waiting";
  return "paused";
}

const isBlock = (code: string): code is LiveBlockCode =>
  [
    "school_in_setup",
    "school_inactive",
    "payments_not_ready",
    "deal_not_accepted",
    "live_over_ceiling",
  ].includes(code);

/** The numbers a ceiling sentence needs. */
export type CeilingNumbers = {
  dealPercent: number | null;
  livePercent: number | null;
  totalPercentMax: number | null;
};

/**
 * Why it cannot be switched on, said to DriveRush staff or to the school's
 * owner. An unknown code still reads as a sentence.
 */
export function liveBlockSaid(
  code: string | null | undefined,
  who: "staff" | "owner",
  ceiling?: CeilingNumbers,
): string | null {
  if (!code) return null;
  if (!isBlock(code)) return "Live classes cannot be switched on right now.";
  const staff = who === "staff";
  switch (code) {
    case "school_in_setup":
      return staff
        ? "The school is still being set up. Hand it over to its owner first."
        : "Your school is still being set up by DriveRush.";
    case "school_inactive":
      return staff
        ? "The school is not active (suspended or archived)."
        : "Your school is not active. Talk to DriveRush.";
    case "payments_not_ready":
      return staff
        ? "The school takes no payments yet: approve its bank so its Paystack subaccount is live first."
        : "DriveRush has not approved your bank yet. Send it on the Passes page.";
    case "deal_not_accepted":
      return staff
        ? "The owner has not accepted the deal in force yet."
        : "Accept your agreement with DriveRush first (Passes > Read the agreement).";
    case "live_over_ceiling": {
      const n = ceiling;
      if (
        n?.dealPercent != null &&
        n.livePercent != null &&
        n.totalPercentMax != null
      ) {
        return `The deal (${n.dealPercent}%) and live classes (${n.livePercent}%) come to ${n.dealPercent + n.livePercent}%, over the ${n.totalPercentMax}% ceiling. ${staff ? "Lower one of them first." : "Talk to DriveRush."}`;
      }
      return staff
        ? "The deal and live classes together would pass the ceiling. Lower one of them first."
        : "Your deal and live classes together would pass DriveRush's ceiling. Talk to DriveRush.";
    }
  }
}

/** Why live classes that are on are not running now. */
export function livePauseSaid(
  code: string | null | undefined,
  who: "staff" | "owner",
): string | null {
  if (!code) return null;
  const staff = who === "staff";
  switch (code as LivePauseCode) {
    case "deal_not_accepted":
      return staff
        ? "Waiting for the owner to accept the deal with live classes."
        : "Accept your agreement with DriveRush to start them.";
    case "payments_not_ready":
      return staff
        ? "The school's bank is not live at Paystack, so it takes no payments."
        : "Your bank is not live with DriveRush, so your school takes no payments.";
    case "school_inactive":
      return staff ? "The school is not active." : "Your school is not active.";
    default:
      return "Live classes are not running right now.";
  }
}

/** The reason "Switch on" is off on the console, in staff's words, or null. */
export function liveSwitchBlock(s: {
  blocked: string | null;
  deal_percent: number | null;
  live_percent: number | null;
  default_live_percent: number | null;
  total_percent_max: number | null;
}): string | null {
  return liveBlockSaid(s.blocked, "staff", {
    dealPercent: s.deal_percent,
    livePercent: s.live_percent ?? s.default_live_percent,
    totalPercentMax: s.total_percent_max,
  });
}
