/**
 * Forms for the live deal (owner, 2026-12-18; docs/live/economics.md). The
 * ranges are the database's hard limits (school_deals, live_settings); the
 * su's own range is checked by the database and its sentence shown.
 */
import { z } from "zod";

import { IdSchema } from "./fields";

/** The hard limits of a live percentage (the su's range sits inside). */
export const LIVE_PERCENT_HARD_MIN = 1;
export const LIVE_PERCENT_HARD_MAX = 20;
/** A deal plus its live percentage, at most (the su may set it lower). */
export const TOTAL_PERCENT_HARD_MAX = 60;

const whole = (what: string, min: number, max: number, unit = "") =>
  z.coerce
    .number({ message: `Type ${what}.` })
    .int("A whole number.")
    .min(min, `At least ${min}${unit}.`)
    .max(max, `At most ${max}${unit}.`);

export const LivePercentSchema = whole(
  "the live percentage",
  LIVE_PERCENT_HARD_MIN,
  LIVE_PERCENT_HARD_MAX,
  "%",
);

/** The owner switches live classes on or off (their dashboard). */
export const SetLiveSchema = z.object({
  intent: z.literal("set-live"),
  on: z.enum(["on", "off"]),
});
export type SetLiveSchemaTypes = z.infer<typeof SetLiveSchema>;

/** Staff switch a school's live classes on at a percentage, or change it. */
export const AdminLiveOnSchema = z.object({
  intent: z.literal("set-school-live"),
  schoolId: IdSchema,
  livePercent: LivePercentSchema,
  note: z.string().trim().max(500, "At most 500 characters.").default(""),
});
export type AdminLiveOnSchemaTypes = z.infer<typeof AdminLiveOnSchema>;

/** Staff switch a school's live classes off. */
export const AdminLiveOffSchema = z.object({
  intent: z.literal("school-live-off"),
  schoolId: IdSchema,
});

/** The su's settings (the database checks them together again). */
export const LiveSettingsSchema = z
  .object({
    intent: z.literal("set-live-settings"),
    livePercentDefault: LivePercentSchema,
    livePercentMin: LivePercentSchema,
    livePercentMax: LivePercentSchema,
    totalPercentMax: whole("the ceiling", 20, TOTAL_PERCENT_HARD_MAX, "%"),
    spendShare: z.coerce
      .number({ message: "Type the share as a percentage." })
      .min(5, "At least 5%.")
      .max(100, "At most 100%."),
    learnerHourKes: z.coerce
      .number({ message: "Type the cost in shillings." })
      .gt(0, "More than KES 0.")
      .max(100, "At most KES 100."),
    maxLearners: whole("the largest class", 2, 500),
    minWeeklyClassHours: z.coerce
      .number({ message: "Type the hours." })
      .min(0, "0 or more.")
      .max(10, "At most 10."),
    firstMonthWeeks: whole("the weeks", 0, 12),
    recordingDays: whole("the days", 1, 365),
  })
  .refine((v) => v.livePercentMin <= v.livePercentMax, {
    path: ["livePercentMax"],
    message: "At least the lowest.",
  })
  .refine(
    (v) =>
      v.livePercentDefault >= v.livePercentMin &&
      v.livePercentDefault <= v.livePercentMax,
    {
      path: ["livePercentDefault"],
      message: "Between the lowest and highest.",
    },
  );
export type LiveSettingsSchemaTypes = z.infer<typeof LiveSettingsSchema>;
