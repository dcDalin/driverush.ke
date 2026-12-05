/**
 * Where the learner's pass stands, at a glance (owner, 2026-12-05): the
 * course map's pass card says how many days are left and turns amber, then
 * red, as the end comes near, so nobody is surprised by a locked level.
 *
 * Read from the chosen track's entitlement (`useEntitlement()`, already
 * lapsed on the phone once the end has passed). Pure, so the card and its
 * tests agree.
 */
import type { Entitlement } from "~/database/types";

import { PASS_DAYS } from "./compare-rows";

/** Days left at which the card turns amber. */
export const PASS_WARN_DAYS = 14;
/** Days left at which the card turns red and asks to renew. */
export const PASS_URGENT_DAYS = 7;

const DAY_MS = 86_400_000;

export type PassTone = "good" | "warn" | "urgent";

export type PassStatus =
  | { kind: "none" }
  | {
      kind: "running";
      tone: PassTone;
      /** Whole days left, rounded up: 1 on the last day. */
      daysLeft: number;
      /** Under a day to go. */
      lastDay: boolean;
      endsAt: string;
      /** The school whose pass it is; null for the learner's own. */
      school: string | null;
      /** Days left as a share of a pass's 60 days, 0 to 1 (a longer pass is full). */
      share: number;
    }
  | {
      kind: "ended";
      endsAt: string;
      school: string | null;
      /** The ended track opens read-only (a school's). */
      viewOnly: boolean;
      /** Another of the learner's passes runs: switching to it opens the course. */
      otherRunning: boolean;
    };

export function passTone(daysLeft: number): PassTone {
  if (daysLeft <= PASS_URGENT_DAYS) return "urgent";
  if (daysLeft <= PASS_WARN_DAYS) return "warn";
  return "good";
}

export function passStatus(
  entitlement: Pick<
    Entitlement,
    | "full_access"
    | "pass_ends_at"
    | "school_name"
    | "writable"
    | "other_running"
  >,
  now = Date.now(),
): PassStatus {
  const ends = entitlement.pass_ends_at
    ? Date.parse(entitlement.pass_ends_at)
    : NaN;
  if (!entitlement.pass_ends_at || Number.isNaN(ends)) return { kind: "none" };
  const school = entitlement.school_name ?? null;
  if (entitlement.full_access && ends > now) {
    const daysLeft = Math.max(1, Math.ceil((ends - now) / DAY_MS));
    return {
      kind: "running",
      tone: passTone(daysLeft),
      daysLeft,
      lastDay: ends - now < DAY_MS,
      endsAt: entitlement.pass_ends_at,
      school,
      share: Math.min(1, daysLeft / PASS_DAYS),
    };
  }
  return {
    kind: "ended",
    endsAt: entitlement.pass_ends_at,
    school,
    viewOnly: !entitlement.writable,
    otherRunning: entitlement.other_running,
  };
}

/** "12 days left", "1 day left", "Last day". */
export function daysLeftLine(status: Extract<PassStatus, { kind: "running" }>) {
  if (status.lastDay) return "Last day";
  return `${status.daysLeft} ${status.daysLeft === 1 ? "day" : "days"} left`;
}
