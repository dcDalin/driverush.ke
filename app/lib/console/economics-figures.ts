/**
 * Unit economics' figures worked out once for the page (owner, 2026-12-10):
 * each customer category's metrics for the window, the window before and
 * each of the last 12 months, and the words the page writes them with.
 */
import type {
  EconMonth,
  EconWindow,
  Segment,
  UnitEconomics,
} from "~/database/console/unit-economics";
import { kenyaDates } from "~/lib/kenya-dates";

import {
  learnerMetrics,
  schoolMetrics,
  type SegmentMetrics,
} from "./unit-economics";

const DAY = kenyaDates({ day: "numeric", month: "short", timeZone: "UTC" });
const DAY_YEAR = kenyaDates({
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "UTC",
});
export const day = (iso: string) => new Date(`${iso.slice(0, 10)}T00:00:00Z`);
export const sayDay = (iso: string) => DAY_YEAR.format(day(iso));
export const sayRange = (from: string, to: string) =>
  from.slice(0, 4) === to.slice(0, 4)
    ? `${DAY.format(day(from))} to ${DAY_YEAR.format(day(to))}`
    : `${DAY_YEAR.format(day(from))} to ${DAY_YEAR.format(day(to))}`;

export const SEGMENT_SAID: Record<
  Segment,
  { title: string; one: string; who: string }
> = {
  learners: {
    title: "Learners (direct)",
    one: "learner",
    who: "Learners who buy DriveRush's own pass themselves. The account is the learner.",
  },
  schools: {
    title: "Driving schools",
    one: "school",
    who: "The school is the account: DriveRush's cut of every pass its learners pay, plus the fee from learners who joined it by its code.",
  },
};

export type Figures = {
  u: UnitEconomics;
  cap: number;
  now: Record<Segment, SegmentMetrics>;
  before: Record<Segment, SegmentMetrics>;
  months: { month: string; w: EconMonth; m: Record<Segment, SegmentMetrics> }[];
};

export function figuresOf(u: UnitEconomics, cap: number): Figures {
  const both = (w: EconWindow) => ({
    learners: learnerMetrics({ w, capMonths: cap, targets: u.targets }),
    schools: schoolMetrics({ w, capMonths: cap, targets: u.targets }),
  });
  return {
    u,
    cap,
    now: both(u.now),
    before: both(u.before),
    months: u.months.map((w) => ({ month: w.month, w, m: both(w) })),
  };
}
