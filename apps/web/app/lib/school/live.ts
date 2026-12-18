/**
 * A school's live classes in the dashboard's words (owner, 2026-12-18;
 * docs/live/economics.md): where they stand, why they cannot be switched
 * on, why they are paused, and what they cost the school at its price.
 * The database decides all of it (`school_live_status`); this only says
 * it. Shared by the Live classes page and its switch modal.
 */
import type { SchoolLiveStatus } from "~/database/live/deal";
import { daySaidAt } from "~/lib/payments/bank-rules";
import { cutOf, LIVE_LOCK_DAYS } from "~/lib/payments/deal";

/**
 * `school_live_status`'s row as it comes: the generated type says every
 * column is there, but the money is null to an admin and the reasons and
 * dates are null when nothing applies.
 */
export type LiveStatus = {
  [K in keyof SchoolLiveStatus]: K extends "live_on" | "pending_acceptance"
    ? boolean
    : SchoolLiveStatus[K] | null;
};

/**
 * on       running: the school's students can join
 * waiting  DriveRush switched them on and the owner has not accepted yet
 * paused   on in the deal, not running (no bank live, the school paused)
 * off      no live classes in the deal
 */
export type LiveState = "on" | "waiting" | "paused" | "off";

export function liveStateOf(
  s: Pick<LiveStatus, "live_on" | "pending_acceptance" | "paused">,
): LiveState {
  if (s.live_on) return "on";
  if (s.pending_acceptance) return "waiting";
  if (s.paused) return "paused";
  return "off";
}

export const LIVE_STATE_LABEL: Record<LiveState, string> = {
  on: "On",
  waiting: "Waiting for your yes",
  paused: "Paused",
  off: "Off",
};

/** A reason with what to do about it, and where (a page of the school). */
export type LiveReason = {
  title: string;
  body: string;
  action?: { label: string; page: string };
};

/**
 * Why live classes cannot be switched on (`blocked`, `owner_blocked`), for
 * the owner, or for an admin, who cannot fix it and is told who can.
 */
export function blockSaid(block: string, isOwner: boolean): LiveReason {
  switch (block) {
    case "school_in_setup":
      return {
        title: "Your school is still being set up",
        body: "Live classes can start once DriveRush hands the school to its owner.",
      };
    case "school_inactive":
      return {
        title: "Your school is paused",
        body: "Live classes can start once DriveRush opens the school again.",
      };
    case "payments_not_ready":
      return {
        title: "Your bank comes first",
        body: isOwner
          ? "Live classes are paid for out of each pass, so your learners must be able to pay through you: send your bank, and once DriveRush approves it you can switch them on."
          : "Live classes are paid for out of each pass, so your learners must be able to pay through you first. Your school's owner sends the bank.",
        action: isOwner
          ? { label: "Add your bank", page: "passes" }
          : undefined,
      };
    case "deal_not_accepted":
      return {
        title: "Accept your agreement first",
        body: isOwner
          ? "Live classes change your deal with DriveRush, so the deal in force needs your yes before it can change."
          : "Live classes change your school's deal with DriveRush, so its owner accepts the deal in force first.",
        action: isOwner
          ? { label: "Read and accept", page: "agreement" }
          : undefined,
      };
    case "live_over_ceiling":
      return {
        title: "Your deal leaves no room for live classes",
        body: "DriveRush already keeps as much of each pass as a deal with live classes may. Ask DriveRush about a deal that has them.",
      };
    default:
      return {
        title: "Live classes cannot be switched on now",
        body: "Ask DriveRush what is needed.",
      };
  }
}

/** Why live classes in the deal are not running now (`paused`). */
export function pausedSaid(paused: string, isOwner: boolean): LiveReason {
  switch (paused) {
    case "payments_not_ready":
      return {
        title: "Paused: no bank is live",
        body: isOwner
          ? "Your learners cannot pay through you, so no class time is earned. Live classes start again once DriveRush approves a bank."
          : "Your learners cannot pay through you, so no class time is earned. They start again once DriveRush approves your school's bank.",
        action: isOwner ? { label: "Your bank", page: "passes" } : undefined,
      };
    case "deal_not_accepted":
      return {
        title: "Paused: your agreement waits for a yes",
        body: isOwner
          ? "Accept the deal in force and live classes run again."
          : "Your school's owner accepts the deal in force, then live classes run again.",
        action: isOwner
          ? { label: "Read and accept", page: "agreement" }
          : undefined,
      };
    default:
      return {
        title: "Paused: your school is paused",
        body: "Live classes run again once DriveRush opens the school again.",
      };
  }
}

/**
 * What live classes come to at the school's price, per pass (the owner's
 * and staff's view: null without the money columns or a price). The deal's
 * cut and the live part are each rounded down, as the checkout fixes them
 * (`private.deal_cut_kes`, `private.live_cut_kes`). With live classes off,
 * the live part is at the percentage the owner would switch on at.
 */
export function liveMoney(
  s: Pick<
    LiveStatus,
    "price_kes" | "deal_percent" | "live_percent" | "default_live_percent"
  >,
): {
  priceKes: number;
  dealPercent: number;
  livePercent: number;
  dealCutKes: number;
  liveCutKes: number;
  /** The school's part with live classes, before Paystack's fee. */
  schoolKesWith: number;
  /** The school's part without them. */
  schoolKesWithout: number;
} | null {
  const livePercent = s.live_percent ?? s.default_live_percent;
  if (s.price_kes == null || s.deal_percent == null || livePercent == null) {
    return null;
  }
  const dealCutKes = cutOf(s.price_kes, s.deal_percent);
  const liveCutKes = cutOf(s.price_kes, livePercent);
  return {
    priceKes: s.price_kes,
    dealPercent: s.deal_percent,
    livePercent,
    dealCutKes,
    liveCutKes,
    schoolKesWith: Math.max(0, s.price_kes - dealCutKes - liveCutKes),
    schoolKesWithout: Math.max(0, s.price_kes - dealCutKes),
  };
}

/** Learner-hours, whole: "322 learner-hours", "1 learner-hour". */
export function learnerHoursSaid(hours: number): string {
  const n = Math.max(0, Math.floor(hours));
  return `${n.toLocaleString("en-KE")} ${n === 1 ? "learner-hour" : "learner-hours"}`;
}

/**
 * Until when the owner may not switch live classes off (owner, 2026-12-19:
 * once on, they stay on 7 days; `private.live_locked_until`), or null when
 * they may. A switch-on by DriveRush still waiting for the owner's yes
 * holds nothing: declining it is always allowed.
 */
export function liveLockedUntil(
  s: Pick<
    LiveStatus,
    "live_on" | "pending_acceptance" | "paused" | "locked_until"
  >,
  now: Date = new Date(),
): string | null {
  if (liveStateOf(s) === "waiting" || !s.locked_until) return null;
  return new Date(s.locked_until).getTime() > now.getTime()
    ? s.locked_until
    : null;
}

/** "Live classes stay on until 26 December 2026. You can switch them off from then." */
export function lockSaid(lockedUntil: string): string {
  return `Live classes stay on until ${daySaidAt(lockedUntil)}. You can switch them off from then.`;
}

/** For the switch-on modal: from when they could be switched off again. */
export function lockAheadSaid(now: Date = new Date()): string {
  const until = new Date(now.getTime() + LIVE_LOCK_DAYS * 24 * 60 * 60 * 1000);
  return `Once on, they stay on for ${LIVE_LOCK_DAYS} days: you can switch them off from ${daySaidAt(until.toISOString())}.`;
}
