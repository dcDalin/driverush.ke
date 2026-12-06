/**
 * The console's Growth page in words (owner, 2026-12-03): the funnel's
 * steps with what each means and its share of the step before, offer
 * surfaces and buyer channels by name. Pure, so tests walk it.
 */
import type {
  BuyerChannel,
  Funnel,
  OfferSurfaceName,
} from "~/database/console/growth";

/** `n` of `of` as a whole percent; null when there is nothing to divide by. */
export function percent(n: number, of: number): number | null {
  return of > 0 ? Math.round((n / of) * 100) : null;
}

/** "42%", or a dash for nothing to divide by. */
export function sayPercent(n: number, of: number): string {
  const p = percent(n, of);
  return p === null ? "–" : `${p}%`;
}

export type FunnelStep = {
  key: keyof Omit<Funnel, "median_days_to_pay">;
  label: string;
  meaning: string;
  count: number;
  /** Of the step before; null for the first. */
  ofPrevious: number | null;
};

const STEPS: { key: FunnelStep["key"]; label: string; meaning: string }[] = [
  {
    key: "signups",
    label: "New learners",
    meaning: "made an account in the period",
  },
  {
    key: "started",
    label: "Started learning",
    meaning: "opened a level, a lesson or the signs",
  },
  {
    key: "offered",
    label: "Saw an offer",
    meaning: "met a locked level or an offer card",
  },
  {
    key: "checkout",
    label: "Started paying",
    meaning: "opened Paystack's checkout",
  },
  { key: "paid", label: "Paid", meaning: "bought a pass" },
];

/** The funnel's steps in order, each with its share of the step before. */
export function funnelSteps(f: Funnel): FunnelStep[] {
  return STEPS.map((step, i) => {
    const before = i === 0 ? null : f[STEPS[i - 1]!.key];
    return {
      ...step,
      count: f[step.key],
      ofPrevious: before === null ? null : percent(f[step.key], before),
    };
  });
}

export const SURFACE_LABELS: Record<
  OfferSurfaceName,
  { label: string; meaning: string }
> = {
  board_wall: { label: "Board wall", meaning: "a locked board level" },
  lesson_wall: { label: "Lesson wall", meaning: "a locked theory lesson" },
  signs_limit: { label: "Signs limit", meaning: "the signs' daily limit" },
  level_done: {
    label: "Free board done",
    meaning: "after the free levels",
  },
  chapter_done: {
    label: "Free theory done",
    meaning: "after the free chapters",
  },
  streak: { label: "Streak", meaning: "after 3 days in a row" },
  invite: { label: "Invite a friend", meaning: "the invite card instead" },
};

export const CHANNEL_LABELS: Record<
  BuyerChannel,
  { label: string; meaning: string }
> = {
  school_invite: {
    label: "A school's invite",
    meaning: "a school added them by email",
  },
  school_bulk: {
    label: "A school's class",
    meaning: "added with a class at once",
  },
  school_code: {
    label: "A school's code",
    meaning: "paid a school with its code, uninvited",
  },
  friend: { label: "A friend", meaning: "came through a friend's invite link" },
  ads_meta: {
    label: "A Meta ad",
    meaning: "first came from a Facebook or Instagram ad",
  },
  ads_tiktok: { label: "A TikTok ad", meaning: "first came from a TikTok ad" },
  campaign: {
    label: "A tagged link",
    meaning: "first came from a link with a campaign tag",
  },
  direct: { label: "Direct", meaning: "found DriveRush on their own" },
};
